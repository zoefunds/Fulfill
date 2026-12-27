import { open, lstat, readFile, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";
import { validateEvidenceUrls } from "./case-input.mjs";
import { openWorkerStore } from "./worker-store.mjs";
import { validateWorkerPolicy, workerFingerprint } from "./worker-config.mjs";

async function secureJson(path) {
  const info = await lstat(path);
  if (
    !info.isFile() ||
    info.uid !== process.getuid() ||
    (info.mode & 0o077) !== 0 ||
    info.size > 10_000_000
  )
    throw Error("Configuration must be an owner-only bounded file");
  return JSON.parse(await readFile(path, "utf8"));
}
async function syncDirectory(directory) {
  const d = await open(directory, "r");
  try {
    await d.sync();
  } finally {
    await d.close();
  }
}
async function writeAtomic(path, value) {
  const dir = dirname(path),
    info = await lstat(dir);
  if (
    !info.isDirectory() ||
    info.uid !== process.getuid() ||
    (info.mode & 0o077) !== 0
  )
    throw Error("Configuration directory must be owner-only");
  const temp = `${path}.${randomBytes(8).toString("hex")}.tmp`,
    file = await open(temp, "wx", 0o600);
  try {
    await file.writeFile(JSON.stringify(value) + "\n");
    await file.sync();
  } finally {
    await file.close();
  }
  await rename(temp, path);
  await syncDirectory(dir);
}
function assertSafeTasks(state) {
  if (
    Object.values(state.tasks).some(
      (task) => !["queued", "no_payment", "settled"].includes(task?.phase),
    )
  )
    throw Error(
      "A case is in progress or uncertain; reconcile it before changing hosts",
    );
}
function validateContext(policy, contract, oracle, budget) {
  validateWorkerPolicy(policy, contract);
  if (
    !StrKey.isValidEd25519PublicKey(oracle) ||
    !Number.isSafeInteger(budget) ||
    budget < 1 ||
    budget > 20
  )
    throw Error("Invalid worker identity or budget");
  if (
    !policy.allowedHosts.length ||
    policy.allowedHosts.length > 20 ||
    new Set(policy.allowedHosts).size !== policy.allowedHosts.length
  )
    throw Error("Invalid evidence hosts");
  for (const host of policy.allowedHosts) {
    if (
      typeof host !== "string" ||
      host.endsWith(".internal") ||
      host.endsWith(".localhost")
    )
      throw Error("Invalid evidence host");
    validateEvidenceUrls([`https://${host}/`], [host]);
  }
}

/** Update only hosts while the worker is stopped; interrupted updates fail closed. */
export async function updateWorkerHosts(
  { directory, policyFile, contract, oracle, budget },
  change,
  hooks = {},
) {
  const oldPolicy = await secureJson(policyFile);
  validateContext(oldPolicy, contract, oracle, budget);
  if (
    !change ||
    !["add", "remove"].includes(change.action) ||
    typeof change.host !== "string"
  )
    throw Error("Specify one host to add or remove");
  const exists = oldPolicy.allowedHosts.includes(change.host);
  if (
    (change.action === "add" && exists) ||
    (change.action === "remove" && !exists)
  )
    return { changed: false, hosts: oldPolicy.allowedHosts };
  const hosts =
    change.action === "add"
      ? [...oldPolicy.allowedHosts, change.host]
      : oldPolicy.allowedHosts.filter((host) => host !== change.host);
  const newPolicy = { ...oldPolicy, allowedHosts: hosts };
  validateContext(newPolicy, contract, oracle, budget);
  const oldFingerprint = workerFingerprint(oldPolicy, contract, oracle, budget),
    newFingerprint = workerFingerprint(newPolicy, contract, oracle, budget);
  const store = await openWorkerStore(directory, NaN, oldFingerprint);
  const journalPath = `${directory}/policy-update.json`;
  try {
    assertSafeTasks(store.state);
    if (
      JSON.stringify(await secureJson(policyFile)) !== JSON.stringify(oldPolicy)
    )
      throw Error("The policy changed while acquiring the worker lock");
    const journal = {
      version: 1,
      contract,
      oracle,
      budget,
      oldPolicy,
      newPolicy,
      oldFingerprint,
      newFingerprint,
    };
    const file = await open(journalPath, "wx", 0o600);
    try {
      await file.writeFile(JSON.stringify(journal) + "\n");
      await file.sync();
    } finally {
      await file.close();
    }
    await syncDirectory(directory);
    await hooks.afterJournal?.();
    if (
      JSON.stringify(await secureJson(policyFile)) !== JSON.stringify(oldPolicy)
    )
      throw Error("The policy changed during the update");
    await writeAtomic(policyFile, newPolicy);
    await hooks.afterPolicy?.();
    store.state.policyFingerprint = newFingerprint;
    await store.save(store.state);
    await hooks.afterState?.();
    await unlink(journalPath);
    await syncDirectory(directory);
    return { changed: true, hosts };
  } finally {
    await store.close();
  }
}

/** Roll forward a recorded update only when policy and queue match the journal. */
export async function recoverWorkerHosts({
  directory,
  policyFile,
  contract,
  oracle,
  budget,
}) {
  const journalPath = `${directory}/policy-update.json`;
  const journal = await secureJson(journalPath);
  if (
    journal.version !== 1 ||
    journal.contract !== contract ||
    journal.oracle !== oracle ||
    journal.budget !== budget
  )
    throw Error("Policy update journal does not match this worker");
  validateContext(journal.oldPolicy, contract, oracle, budget);
  validateContext(journal.newPolicy, contract, oracle, budget);
  const { allowedHosts: oldHosts, ...oldOther } = journal.oldPolicy;
  const { allowedHosts: newHosts, ...newOther } = journal.newPolicy;
  if (
    JSON.stringify(oldOther) !== JSON.stringify(newOther) ||
    !Array.isArray(oldHosts) ||
    !Array.isArray(newHosts) ||
    journal.oldFingerprint !==
      workerFingerprint(journal.oldPolicy, contract, oracle, budget) ||
    journal.newFingerprint !==
      workerFingerprint(journal.newPolicy, contract, oracle, budget)
  )
    throw Error("Invalid policy update journal");
  const state = await secureJson(`${directory}/state.json`);
  if (
    ![journal.oldFingerprint, journal.newFingerprint].includes(
      state.policyFingerprint,
    )
  )
    throw Error("Queue does not match the policy update journal");
  const store = await openWorkerStore(directory, NaN, state.policyFingerprint, {
    allowPendingPolicyUpdate: true,
  });
  try {
    assertSafeTasks(store.state);
    const current = await secureJson(policyFile);
    if (
      ![
        JSON.stringify(journal.oldPolicy),
        JSON.stringify(journal.newPolicy),
      ].includes(JSON.stringify(current))
    )
      throw Error("Current policy differs from the recorded update");
    await writeAtomic(policyFile, journal.newPolicy);
    store.state.policyFingerprint = journal.newFingerprint;
    await store.save(store.state);
    await unlink(journalPath);
    await syncDirectory(directory);
    return { recovered: true, hosts: journal.newPolicy.allowedHosts };
  } finally {
    await store.close();
  }
}

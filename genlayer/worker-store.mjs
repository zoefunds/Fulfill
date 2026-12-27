import { mkdir, lstat, open, readFile, rename, unlink } from "node:fs/promises";
import { randomBytes } from "node:crypto";

/** Exclusive owner-only state; a stale lock deliberately requires operator review. */
export async function openWorkerStore(
  directory,
  startLedger,
  policyFingerprint,
  { allowPendingPolicyUpdate = false } = {},
) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const info = await lstat(directory);
  if (
    !info.isDirectory() ||
    info.uid !== process.getuid() ||
    (info.mode & 0o077) !== 0
  )
    throw Error("Worker directory must be owner-only");
  const lockPath = `${directory}/worker.lock`,
    statePath = `${directory}/state.json`;
  const lock = await open(lockPath, "wx", 0o600);
  try {
    await lock.writeFile(`${process.pid}\n`);
    await lock.sync();
    if (!allowPendingPolicyUpdate) {
      try {
        await lstat(`${directory}/policy-update.json`);
        throw Error(
          "A policy update needs reconciliation before the worker can start",
        );
      } catch (error) {
        if (error?.code !== "ENOENT") throw error;
      }
    }
    let state;
    try {
      const details = await lstat(statePath);
      if (
        !details.isFile() ||
        details.uid !== process.getuid() ||
        (details.mode & 0o077) !== 0 ||
        details.size > 10_000_000
      )
        throw Error("Worker state must be an owner-only bounded file");
      state = JSON.parse(await readFile(statePath, "utf8"));
      if (
        !state ||
        state.version !== 1 ||
        state.policyFingerprint !== policyFingerprint ||
        !state.tasks ||
        typeof state.tasks !== "object" ||
        Array.isArray(state.tasks) ||
        !state.position ||
        typeof state.position !== "object"
      )
        throw Error(
          "Worker state or policy has changed; reconcile before restarting",
        );
    } catch (e) {
      if (e?.code !== "ENOENT") throw e;
      if (!Number.isSafeInteger(startLedger) || startLedger < 1)
        throw Error("A valid initial ledger is required");
      state = {
        version: 1,
        policyFingerprint,
        position: { startLedger },
        tasks: {},
        budget: null,
      };
    }
    async function save(next) {
      const text = JSON.stringify(next) + "\n";
      if (Buffer.byteLength(text) > 10_000_000)
        throw Error("Worker state is full; operator review required");
      const temp = `${directory}/state.${randomBytes(8).toString("hex")}.tmp`;
      const file = await open(temp, "wx", 0o600);
      try {
        await file.writeFile(text);
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temp, statePath);
      const parent = await open(directory, "r");
      try {
        await parent.sync();
      } finally {
        await parent.close();
      }
    }
    async function close() {
      await lock.close();
      await unlink(lockPath);
    }
    return { state, save, close };
  } catch (e) {
    await lock.close();
    await unlink(lockPath);
    throw e;
  }
}

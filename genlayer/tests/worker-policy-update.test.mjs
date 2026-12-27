import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  access,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openWorkerStore } from "../worker-store.mjs";
import { workerFingerprint } from "../worker-config.mjs";
import {
  updateWorkerHosts,
  recoverWorkerHosts,
} from "../worker-policy-update.mjs";
const contract = "CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6",
  oracle = "GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG",
  budget = 2;
const policy = {
  allowedHosts: ["example.org"],
  allowedContracts: [{ address: contract, wasmHash: "ab".repeat(32) }],
};
async function fixture(phase = "no_payment") {
  const root = await mkdtemp(join(tmpdir(), "fulfill-policy-")),
    directory = join(root, "worker"),
    policyFile = join(root, "policy.json");
  await mkdir(directory, { mode: 0o700 });
  await writeFile(policyFile, JSON.stringify(policy), { mode: 0o600 });
  const fingerprint = workerFingerprint(policy, contract, oracle, budget),
    store = await openWorkerStore(directory, 123, fingerprint);
  store.state.tasks.example = { phase, claim: { id: "public" } };
  store.state.budget = { day: "2030-01-01", used: 1 };
  await store.save(store.state);
  await store.close();
  return { root, directory, policyFile, contract, oracle, budget };
}
async function read(path) {
  return JSON.parse(await readFile(path, "utf8"));
}
test("changes only hosts while preserving the durable cursor, budget and tasks", async () => {
  const c = await fixture();
  try {
    const old = await read(join(c.directory, "state.json"));
    const result = await updateWorkerHosts(c, {
      action: "add",
      host: "carrier.example",
    });
    const next = await read(join(c.directory, "state.json")),
      p = await read(c.policyFile);
    assert.deepEqual(result.hosts, ["example.org", "carrier.example"]);
    assert.deepEqual(next.position, old.position);
    assert.deepEqual(next.budget, old.budget);
    assert.deepEqual(next.tasks, old.tasks);
    assert.equal(
      next.policyFingerprint,
      workerFingerprint(p, contract, oracle, budget),
    );
    const store = await openWorkerStore(
      c.directory,
      NaN,
      next.policyFingerprint,
    );
    await store.close();
  } finally {
    await rm(c.root, { recursive: true, force: true });
  }
});
test("refuses in-flight cases, invalid hosts and an active worker lock", async () => {
  const c = await fixture("assessing");
  try {
    await assert.rejects(
      updateWorkerHosts(c, { action: "add", host: "carrier.example" }),
      /in progress/,
    );
    await assert.rejects(
      updateWorkerHosts(c, { action: "add", host: "127.0.0.1" }),
      /host|URL/,
    );
    const state = await read(join(c.directory, "state.json")),
      lock = await openWorkerStore(c.directory, NaN, state.policyFingerprint);
    try {
      await assert.rejects(
        updateWorkerHosts(c, { action: "add", host: "carrier.example" }),
      );
    } finally {
      await lock.close();
    }
  } finally {
    await rm(c.root, { recursive: true, force: true });
  }
});
for (const stage of ["afterJournal", "afterPolicy", "afterState"])
  test(`interruption ${stage} requires recovery and preserves tasks`, async () => {
    const c = await fixture();
    try {
      const old = await read(join(c.directory, "state.json"));
      await assert.rejects(
        updateWorkerHosts(
          c,
          { action: "add", host: "carrier.example" },
          {
            [stage]: async () => {
              throw Error("injected interruption");
            },
          },
        ),
      );
      await access(join(c.directory, "policy-update.json"));
      const pendingState = await read(join(c.directory, "state.json"));
      await assert.rejects(
        openWorkerStore(c.directory, NaN, pendingState.policyFingerprint),
        /reconciliation/,
      );
      const r = await recoverWorkerHosts(c);
      assert.equal(r.recovered, true);
      const state = await read(join(c.directory, "state.json")),
        p = await read(c.policyFile);
      assert.deepEqual(state.tasks, old.tasks);
      assert.deepEqual(state.position, old.position);
      assert.deepEqual(state.budget, old.budget);
      assert.equal(
        state.policyFingerprint,
        workerFingerprint(p, contract, oracle, budget),
      );
      await assert.rejects(access(join(c.directory, "policy-update.json")));
      const store = await openWorkerStore(
        c.directory,
        NaN,
        state.policyFingerprint,
      );
      await store.close();
    } finally {
      await rm(c.root, { recursive: true, force: true });
    }
  });

test("recovery refuses a policy changed outside the recorded update", async () => {
  const c = await fixture();
  try {
    await assert.rejects(
      updateWorkerHosts(
        c,
        { action: "add", host: "carrier.example" },
        {
          afterPolicy: async () => {
            throw Error("interrupted");
          },
        },
      ),
    );
    const unrelated = { ...policy, allowedHosts: ["other.example"] };
    await writeFile(c.policyFile, JSON.stringify(unrelated), { mode: 0o600 });
    await assert.rejects(
      recoverWorkerHosts(c),
      /differs from the recorded update/,
    );
    assert.deepEqual(await read(c.policyFile), unrelated);
    await access(join(c.directory, "policy-update.json"));
  } finally {
    await rm(c.root, { recursive: true, force: true });
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openWorkerStore } from "../worker-store.mjs";
test("state is durable, owner-only, policy-bound and protected by a single lock", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fulfill-worker-"));
  try {
    const store = await openWorkerStore(dir, 123, "policy-a");
    store.state.tasks.a = { phase: "deploying" };
    await store.save(store.state);
    await assert.rejects(openWorkerStore(dir, 123, "policy-a"));
    assert.equal((await stat(join(dir, "state.json"))).mode & 0o077, 0);
    assert.equal(
      JSON.parse(await readFile(join(dir, "state.json"), "utf8")).tasks.a.phase,
      "deploying",
    );
    await store.close();
    await assert.rejects(openWorkerStore(dir, 123, "policy-b"), /policy/);
    const resumed = await openWorkerStore(dir, 123, "policy-a");
    assert.equal(resumed.state.tasks.a.phase, "deploying");
    await resumed.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

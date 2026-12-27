import test from "node:test";
import assert from "node:assert/strict";
import { workerTick } from "../worker-tick.mjs";
import { EventRpcUnavailable } from "../worker-events.mjs";
const claim = { stellarContract: "C", orderId: "a", deliveryId: "b" };
test("persists discovered claims and cursor before case preparation", async () => {
  const state = { position: { startLedger: 1 }, tasks: {} },
    writes = [];
  const d = {
    scan: async () => ({
      cursor: "next",
      lastLedger: 20,
      claims: [claim, claim],
    }),
    save: async (s) => writes.push(structuredClone(s)),
    prepare: async () => ({ expected: {} }),
  };
  await workerTick(state, d);
  assert.equal(writes[0].position.cursor, "next");
  assert.equal(Object.keys(writes[0].tasks).length, 1);
  assert.equal(writes[0].tasks["C:a:b"].phase, "queued");
  assert.equal(state.tasks["C:a:b"].phase, "prepared");
});
test("does not advance the cursor when the queue limit would be exceeded", async () => {
  const tasks = {};
  for (let i = 0; i < 1000; i++) tasks[String(i)] = { phase: "settled" };
  const state = { position: { cursor: "old" }, tasks };
  let saves = 0;
  await assert.rejects(
    workerTick(state, {
      scan: async () => ({ cursor: "new", lastLedger: 20, claims: [claim] }),
      save: async () => {
        saves++;
      },
    }),
    /task limit/,
  );
  assert.equal(state.position.cursor, "old");
  assert.equal(saves, 0);
});

test("a failed event read leaves the queue untouched and can be retried", async () => {
  const state = { position: { cursor: "old", lastLedger: 10 }, tasks: {} };
  let calls = 0,
    saves = 0;
  const d = {
    scan: async () => {
      if (++calls === 1) throw new EventRpcUnavailable();
      return { cursor: "new", lastLedger: 20, claims: [claim] };
    },
    save: async () => {
      saves++;
    },
    prepare: async () => ({ expected: {} }),
  };
  await assert.rejects(workerTick(state, d), EventRpcUnavailable);
  assert.deepEqual(state, {
    position: { cursor: "old", lastLedger: 10 },
    tasks: {},
  });
  assert.equal(saves, 0);
  await workerTick(state, d);
  assert.equal(state.position.cursor, "new");
  assert.equal(state.tasks["C:a:b"].phase, "prepared");
});

test("a blocked claim does not starve another claim with a one-task batch", async () => {
  const waiting = { stellarContract: "C", orderId: "waiting", deliveryId: "a" };
  const ready = { stellarContract: "C", orderId: "ready", deliveryId: "b" };
  const state = { position: { cursor: "old" }, tasks: {} };
  const attempts = [];
  const deps = {
    maxTasks: 1,
    scan: async () => ({ cursor: "next", lastLedger: 20, claims: [waiting, ready] }),
    save: async () => {},
    prepare: async (item) => {
      attempts.push(item.orderId);
      if (item.orderId === "waiting") throw Error("Review window still open");
      return { expected: {} };
    },
  };
  const first = await workerTick(state, deps);
  assert.equal(first.length, 1);
  assert.equal(state.tasks["C:waiting:a"].phase, "queued");
  await workerTick(state, deps);
  assert.deepEqual(attempts, ["waiting", "ready"]);
  assert.equal(state.tasks["C:ready:b"].phase, "prepared");
});

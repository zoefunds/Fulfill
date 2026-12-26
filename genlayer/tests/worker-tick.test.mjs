import test from "node:test";
import assert from "node:assert/strict";
import { workerTick } from "../worker-tick.mjs";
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

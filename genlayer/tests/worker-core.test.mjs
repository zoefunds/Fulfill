import test from "node:test";
import assert from "node:assert/strict";
import { advanceTask } from "../worker-core.mjs";

const deployHash = "0x" + "11".repeat(32),
  assessmentHash = "0x" + "22".repeat(32),
  caseAddress = "0x" + "33".repeat(20);
function setup() {
  const state = {
      tasks: { case: { phase: "queued", claim: { id: "one" } } },
      budget: { day: "2030-01-01", used: 0 },
    },
    saves = [];
  const d = {
    save: async (s) => saves.push(structuredClone(s)),
    prepare: async () => ({ expected: { orderId: "one" } }),
    deploy: async (_i, before) => {
      await before();
      return deployHash;
    },
    deployment: async () => caseAddress,
    assess: async (_i, before) => {
      await before();
      return assessmentHash;
    },
    observe: async () => ({ assessmentHash }),
    relay: async () => ({
      network: "stellar-testnet",
      transactionHash: "aa".repeat(32),
    }),
    utcDay: () => "2030-01-01",
    maxDailyDeployments: 2,
  };
  return { state, d, saves };
}
test("checkpoints each irreversible submission before it starts", async () => {
  const { state, d, saves } = setup();
  for (let i = 0; i < 6; i++) await advanceTask(state, "case", d);
  assert.equal(state.tasks.case.phase, "settled");
  assert.deepEqual(
    saves.map((x) => x.tasks.case.phase),
    [
      "prepared",
      "deploying",
      "deployment_submitted",
      "deployed",
      "assessing",
      "assessment_submitted",
      "ready_to_relay",
      "relaying",
      "settled",
    ],
  );
  assert.equal(state.budget.used, 1);
});
test("does not relay a non-supporting verdict", async () => {
  const { state, d } = setup();
  let relayed = false;
  d.relay = async () => {
    relayed = true;
  };
  d.observe = async () => {
    throw Error("Verdict does not support settlement");
  };
  for (let i = 0; i < 5; i++) await advanceTask(state, "case", d);
  assert.equal(state.tasks.case.phase, "no_payment");
  assert.equal(relayed, false);
});
test("uncertain submissions stop until reconciled, including after a crash", async () => {
  for (const phase of ["deploying", "assessing", "relaying"]) {
    const { state, d } = setup();
    state.tasks.case.phase = phase;
    await assert.rejects(
      advanceTask(state, "case", d),
      /manual reconciliation/,
    );
  }
  const { state, d } = setup();
  state.tasks.case.phase = "prepared";
  d.deploy = async (_i, before) => {
    await before();
    throw Error("connection lost");
  };
  await assert.rejects(advanceTask(state, "case", d));
  assert.equal(state.tasks.case.phase, "deploying");
  await assert.rejects(advanceTask(state, "case", d), /manual reconciliation/);
});
test("enforces the daily budget before submitting and preserves safe retries", async () => {
  const { state, d } = setup();
  state.tasks.case.phase = "prepared";
  state.tasks.case.input = {};
  state.budget.used = 2;
  let submitted = false;
  d.deploy = async (_i, before) => {
    await before();
    submitted = true;
    return deployHash;
  };
  await assert.rejects(advanceTask(state, "case", d), /budget exhausted/);
  assert.equal(submitted, false);
  assert.equal(state.tasks.case.phase, "prepared");
});
test("keeps a nonfinal assessment pending and never relays it", async () => {
  const { state, d } = setup();
  state.tasks.case = {
    phase: "assessment_submitted",
    input: { expected: {} },
    caseAddress,
    deploymentHash: deployHash,
    assessmentHash,
  };
  d.observe = async () => {
    throw Error("Unverified call finality or execution");
  };
  await assert.rejects(advanceTask(state, "case", d), /finality/);
  assert.equal(state.tasks.case.phase, "assessment_submitted");
});

test('unlimited capacity preserves checkpoints and never retries an uncertain deployment', async () => {
 const {state,d,saves}=setup();
 state.tasks.case.phase='prepared'; state.budget.used=2; d.maxDailyDeployments=0;
 let calls=0;
 d.deploy=async (_input,before)=>{calls++;await before();throw Error('lost response');};
 await assert.rejects(advanceTask(state,'case',d),/lost response/);
 assert.equal(state.budget.used,3);
 assert.equal(saves.at(-1).tasks.case.phase,'deploying');
 await assert.rejects(advanceTask(state,'case',d),/reconciliation/);
 assert.equal(calls,1);
});

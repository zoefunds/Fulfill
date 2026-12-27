import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { runDurableTick, recoverAbandonedInvocation } from '../cloudflare/durable-runner.mjs';

const clone = (v) => v === undefined ? undefined : structuredClone(v);
function store(initial) {
  const data = new Map(Object.entries(initial));
  const api = { get: async k => clone(data.get(k)), put: async (k,v) => data.set(k,clone(v)), delete: async k => data.delete(k) };
  return { ...api, transaction: async fn => fn(api), data };
}
const claim = { stellarContract:'C', orderId:'o', deliveryId:'d' };
const state = () => ({ version:1, position:{startLedger:10}, tasks:{}, budget:null });
const deps = { scan: async () => ({ cursor:'cursor', lastLedger:10, claims:[claim] }), prepare: async () => ({ expected:{} }), utcDay:()=> '2026-12-27', maxDailyDeployments:2 };
test('checkpoints discovered claim and a single transition, then clears in-flight marker', async () => {
  const s=store({state:state()});
  assert.deepEqual(await runDurableTick(s,deps), []);
  const saved=await s.get('state');
  assert.equal(saved.position.cursor,'cursor');
  assert.equal(saved.tasks['C:o:d'].phase,'prepared');
  assert.equal(await s.get('inflight'),undefined);
});
test('refuses to run on a pre-existing in-flight marker', async () => {
  const s=store({state:state(),inflight:{startedAt:1}}); let scans=0;
  await assert.rejects(runDurableTick(s,{...deps,scan:async()=>{scans++;}}),/reconciliation/);
  assert.equal(scans,0); assert.ok(await s.get('inflight'));
});
test('a paused worker does not scan or submit', async () => {
  const s=store({state:state(),paused:true}); let scans=0;
  await assert.rejects(runDurableTick(s,{...deps,scan:async()=>{scans++;}}),/paused/);
  assert.equal(scans,0);
});
test('failed scan does not advance the durable cursor', async () => {
  const s=store({state:state()});
  await assert.rejects(runDurableTick(s,{...deps,scan:async()=>{throw Error('offline')}}),/offline/);
  assert.deepEqual((await s.get('state')).position,{startLedger:10});
  assert.equal(await s.get('inflight'),undefined);
});

test('recovers only an old marker with no uncertain transaction phase', async () => {
  const s=store({state:state(),inflight:{startedAt:1000}});
  await assert.rejects(recoverAbandonedInvocation(s,1001),/not safely recoverable/);
  const pending=state(); pending.tasks['C:o:d']={phase:'relaying'}; await s.put('state',pending);
  await assert.rejects(recoverAbandonedInvocation(s,1300000),/not safely recoverable/);
  await s.put('state',state()); assert.deepEqual(await recoverAbandonedInvocation(s,1300000),{paused:true,recovered:true});
  assert.equal(await s.get('inflight'),undefined); assert.equal(await s.get('paused'),true);
});

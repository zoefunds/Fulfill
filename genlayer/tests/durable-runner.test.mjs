import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { runDurableTick, recoverAbandonedInvocation, migratePolicyFingerprint } from '../cloudflare/durable-runner.mjs';

const clone = (v) => v === undefined ? undefined : structuredClone(v);
function store(initial) {
  const data = new Map(Object.entries(initial));
  const api = { get: async k => clone(data.get(k)), put: async (k,v) => data.set(k,clone(v)), delete: async k => data.delete(k), list: async ({prefix}) => new Map([...data].filter(([k]) => k.startsWith(prefix)).map(([k,v]) => [k,clone(v)])) };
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

test('rejects a changed policy before scanning or making an external call', async () => {
  const s=store({state:{...state(),policyFingerprint:'old'}}); let scans=0;
  await assert.rejects(runDurableTick(s,{...deps,policyFingerprint:'new',scan:async()=>{scans++;}}),/policy requires reconciliation/);
  assert.equal(scans,0); assert.equal(await s.get('inflight'),undefined);
});
test('policy migration preserves queue and budget and refuses ambiguous work', async () => {
  const original={...state(),policyFingerprint:'old',budget:{day:'2026-12-27',used:2},tasks:{a:{phase:'no_payment'}}};
  const s=store({state:original,paused:false,'verdict:1':{status:'confirmed'}});
  await assert.rejects(migratePolicyFingerprint(s,'old','new'),/paused/);
  await s.put('paused',true);
  await s.put('verdict:2',{status:'reserved'});
  await assert.rejects(migratePolicyFingerprint(s,'old','new'),/reservations/);
  await s.delete('verdict:2');
  await s.put('inflight',{startedAt:1});
  await assert.rejects(migratePolicyFingerprint(s,'old','new'),/reconciled/);
  await s.delete('inflight');
  await s.put('state',{...original,tasks:{a:{phase:'relaying'}}});
  await assert.rejects(migratePolicyFingerprint(s,'old','new'),/reconciled/);
  await s.put('state',original);
  assert.deepEqual(await migratePolicyFingerprint(s,'old','new'),{migrated:true,paused:true});
  assert.deepEqual(await s.get('state'),{...original,policyFingerprint:'new'});
  assert.equal((await s.get('verdict:1')).status,'confirmed');
  await assert.rejects(migratePolicyFingerprint(s,'old','new'),/reconciled/);
});

test('recovers only an old marker with no uncertain transaction phase', async () => {
  const s=store({state:state(),inflight:{startedAt:1000}});
  await assert.rejects(recoverAbandonedInvocation(s,1001),/not safely recoverable/);
  const pending=state(); pending.tasks['C:o:d']={phase:'relaying'}; await s.put('state',pending);
  await assert.rejects(recoverAbandonedInvocation(s,1300000),/not safely recoverable/);
  await s.put('state',state()); assert.deepEqual(await recoverAbandonedInvocation(s,1300000),{paused:true,recovered:true});
  assert.equal(await s.get('inflight'),undefined); assert.equal(await s.get('paused'),true);
});

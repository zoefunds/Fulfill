import test from 'node:test';
import assert from 'node:assert/strict';
import { relayCandidate } from '../relay-core.mjs';

function fixture() {
  const input={expected:{oracle:'GTEST',stellarContract:'CTEST'},supplierLinks:['https://example.org/a'],buyerLinks:['https://example.net/b']};
  const candidate={assessmentHash:'0x'+'ab'.repeat(32),orderId:'cd'.repeat(32),stellarWasmHash:'11'.repeat(32)};
  const calls=[];
  const deps={policy:async()=>({allowedHosts:['example.org','example.net'],allowedContracts:[{address:'CTEST',wasmHash:'11'.repeat(32)}]}),observe:async()=>{calls.push('observe');return candidate;},oracleAddress:async()=>input.expected.oracle,reserve:async()=>{calls.push('reserve');},submit:async()=>{calls.push('submit');return {ok:true};}};
  return {input,candidate,calls,deps};
}
test('checks both networks twice before submitting an eligible candidate',async()=>{const x=fixture();assert.deepEqual(await relayCandidate(x.input,x.deps),{ok:true});assert.deepEqual(x.calls,['observe','reserve','observe','submit']);});
test('never submits when the verdict, oracle, policy or final recheck fails',async()=>{
  for(const mutate of [
    x=>x.deps.observe=async()=>{throw Error('not finalized or not supported');},
    x=>x.deps.oracleAddress=async()=> 'other',
    x=>x.deps.policy=async()=>({allowedHosts:['example.org','example.net'],allowedContracts:[{address:'CTEST',wasmHash:'22'.repeat(32)}]}),
    x=>x.deps.policy=async()=>({allowedHosts:['example.org','example.net'],allowedContracts:[]}),
    x=>x.deps.policy=async()=>({allowedHosts:['example.org'],allowedContracts:[{address:'CTEST',wasmHash:'11'.repeat(32)}]}),
    x=>{let n=0;x.deps.observe=async()=>{if(++n===2)throw Error('order changed');return x.candidate;};},
    x=>x.deps.reserve=async()=>{throw Error('already reserved');},
  ]){const x=fixture();mutate(x);await assert.rejects(relayCandidate(x.input,x.deps));assert.equal(x.calls.includes('submit'),false);}
});

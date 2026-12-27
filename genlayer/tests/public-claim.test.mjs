import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { publicClaim, publicWorkerStatus } from '../cloudflare/public-claim.mjs';
const order='01'.repeat(32), delivery='02'.repeat(32), contract='CONTRACT';
test('exposes only public claim progress and transaction references',()=>{
 const state={tasks:{[`${contract}:${order}:${delivery}`]:{phase:'assessment_submitted',caseAddress:'0x'+'ab'.repeat(20),assessmentHash:'0x'+'cd'.repeat(32),input:{secret:'not public'}}}};
 assert.deepEqual(publicClaim(state,contract,order,delivery),{found:true,phase:'assessment_submitted',caseAddress:'0x'+'ab'.repeat(20),assessmentHash:'0x'+'cd'.repeat(32)});
 assert.deepEqual(publicClaim(state,contract,order,'03'.repeat(32)),{found:false});
 assert.throws(()=>publicClaim(state,contract,'bad',delivery));
});
test('reports freshness without exposing operator errors',()=>{
 assert.deepEqual(publicWorkerStatus(false,{at:1000,error:'private details'},2000),{paused:false,lastCheckAt:1000,stale:false,needsAttention:true});
 assert.deepEqual(publicWorkerStatus(true,{at:1000},181001),{paused:true,lastCheckAt:1000,stale:true,needsAttention:false});
 assert.deepEqual(publicWorkerStatus(false,{at:3000},2000),{paused:false,lastCheckAt:null,stale:true,needsAttention:false});
});

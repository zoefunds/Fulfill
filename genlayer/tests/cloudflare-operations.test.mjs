import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Account, Networks, scValToNative } from '@stellar/stellar-sdk';
import { CONTRACT, ORACLE, submitStellar } from '../cloudflare/operations.mjs';
const candidate = { stellarContract:CONTRACT, orderId:'01'.repeat(32), deliveryId:'02'.repeat(32), assessmentHash:'0x'+'03'.repeat(32), sequence:'4', quantity:'5' };
const key = { publicKey:()=>ORACLE };
function server() {
  const calls=[]; let transaction;
  const hash=Buffer.alloc(32,7);
  return { calls, getNetwork:async()=>({passphrase:Networks.TESTNET}), getAccount:async()=>new Account(ORACLE,'0'),
    prepareTransaction:async tx=>{ transaction=tx; calls.push('prepare'); return { sign:k=>{assert.equal(k,key);calls.push('sign')},hash:()=>hash }; },
    sendTransaction:async()=>{calls.push('send');return {hash:hash.toString('hex'),status:'PENDING'}},
    getTransaction:async()=>({status:'SUCCESS'}), get tx(){return transaction} };
}
test('constructs the testnet oracle transaction with exact case inputs', async()=>{
 const s=server(); const result=await submitStellar(candidate,key,s);
 assert.deepEqual(s.calls,['prepare','sign','send']); assert.equal(result.transactionHash,'07'.repeat(32));
 const operation=s.tx.operations[0]; const args=operation.func.invokeContract.args.map(scValToNative);
 assert.equal(operation.func.invokeContract.functionName.toString(),'accept_oracle_delivery');
 assert.equal(Buffer.from(args[0]).toString('hex'),candidate.orderId);
 assert.equal(Buffer.from(args[1]).toString('hex'),candidate.deliveryId);
 assert.equal(args[2],4n); assert.equal(args[3],5n); assert.equal(Buffer.from(args[4]).toString('hex'),candidate.assessmentHash.slice(2));
});
test('rejects an unapproved contract, network or signer before submission',async()=>{
 const s=server(); await assert.rejects(submitStellar({...candidate,stellarContract:'other'},key,s));
 await assert.rejects(submitStellar(candidate,{publicKey:()=> 'other'},s));
 s.getNetwork=async()=>({passphrase:Networks.PUBLIC}); await assert.rejects(submitStellar(candidate,key,s));
 assert.deepEqual(s.calls,[]);
});

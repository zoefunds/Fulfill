import test from 'node:test';
import assert from 'node:assert/strict';
import {readClaim} from '../read-claim.mjs';
import {evidenceDigest} from '../evidence-manifest.mjs';

test('derives both parties evidence from the closed on-chain claim', async () => {
  const supplierLinks=['https://example.org/'], buyerLinks=['https://example.net/'];
  const input={stellarContract:'CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL',oracle:'GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF',orderId:'aa'.repeat(32),deliveryId:'bb'.repeat(32),reviewEnds:'900',allowedHosts:['example.org','example.net']};
  const claim={sequence:'0',quantity:'1',reviewEnds:'900',supplierEvidence:evidenceDigest(supplierLinks),buyerEvidence:evidenceDigest(buyerLinks),supplierManifest:JSON.stringify({version:1,links:supplierLinks}),buyerManifest:JSON.stringify({version:1,links:buyerLinks})};
  const observed={network:'testnet',contract:input.stellarContract,oracle:input.oracle,status:'Open',nextSequence:'0',expiry:'1000',ledgerTime:'950',remainingQuantity:'1',minReviewSeconds:'60',claim};
  const result=await readClaim(input, async()=>observed);
  assert.deepEqual(result.supplierLinks,supplierLinks);
  assert.deepEqual(result.buyerLinks,buyerLinks);
  await assert.rejects(readClaim({...input,allowedHosts:['example.org']},async()=>observed));
  await assert.rejects(readClaim(input,async()=>({...observed,claim:{...claim,buyerManifest:null}})));
});

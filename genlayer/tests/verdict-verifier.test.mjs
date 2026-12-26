import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { caseReference, inspectVerdict } from '../verdict-verifier.mjs';
import { evidenceDigest } from '../evidence-manifest.mjs';

function fixture() {
  const code = 'pinned test code';
  const supplierLinks = ['https://example.org/evidence'];
  const buyerLinks = ['https://example.org/counter'];
  const expected = {
    caseAddress: '0x' + 'ab'.repeat(20), deployHash: '0x' + '12'.repeat(32), assessmentHash: '0x' + '34'.repeat(32),
    stellarContract: 'CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL',
    oracle: 'GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF',
    orderId: '56'.repeat(32), deliveryId: '78'.repeat(32), sequence: '1', quantity: '7', expiry: '1000', reviewEnds: '900', minReviewSeconds:'60', supplierEvidence: evidenceDigest(supplierLinks), buyerEvidence: evidenceDigest(buyerLinks),
  };
  const tx = hash => ({ hash, statusName: 'FINALIZED', txExecutionResultName: 'FINISHED_WITH_RETURN', lifecycle: {state: 'finalized', outcome: 'accepted'}, recipient: expected.caseAddress, num_of_initial_validators: 5, leader_only: false, consensus_data: {leader_receipt: [{execution_result: 'SUCCESS', result: {status: 'return'}}]} });
  return {
    networkId: 61997, expected, supplierLinks, buyerLinks,
    stellar: {network: 'testnet', contract: expected.stellarContract, wasmHash:'11'.repeat(32), minReviewSeconds:'60', oracle: expected.oracle, status: 'Open', nextSequence: '1', expiry: '1000', ledgerTime: '999', remainingQuantity: '7', claim: {sequence: '1', quantity: '7', reviewEnds: '900', minReviewSeconds:'60', supplierEvidence: expected.supplierEvidence, buyerEvidence: expected.buyerEvidence, supplierManifest:JSON.stringify({version:1,links:supplierLinks}), buyerManifest:JSON.stringify({version:1,links:buyerLinks})}},
    deployment: tx(expected.deployHash), assessment: tx(expected.assessmentHash),
    deployInput: {type: 'deploy', leaderOnly: false, code, constructorArgs: new Map([['args', [caseReference(expected, supplierLinks, buyerLinks), expected.deliveryId, 7n, JSON.stringify([...supplierLinks,...buyerLinks])]]])},
    assessInput: {type: 'call', leaderOnly: false, callData: new Map([['', 'assess']])},
    finalizedAssessment: JSON.stringify({verdict: 'SUPPORTED', sources: ['fetched','fetched']}),
    pinnedCodeSha256: createHash('sha256').update(code).digest('hex'),
  };
}

test('returns only the bound settlement intent for a verified candidate', () => {
  const input = fixture();
  assert.equal(inspectVerdict(input).orderId, input.expected.orderId);
});

test('rejects provisional, failed or leader-only transactions', () => {
  for (const mutate of [
    x => { x.assessment.statusName = 'ACCEPTED'; },
    x => { x.assessment.lifecycle.outcome = 'undetermined'; },
    x => { x.assessment.txExecutionResultName = 'FINISHED_WITH_ERROR'; },
    x => { x.assessment.consensus_data.leader_receipt[0].execution_result = 'ERROR'; },
    x => { x.assessInput.leaderOnly = true; },
    x => { delete x.assessment.num_of_initial_validators; },
    x => { x.networkId = 61999; },
  ]) { const x = fixture(); mutate(x); assert.throws(() => inspectVerdict(x)); }
});

test('rejects mismatched code, case, method, sources and order state', () => {
  for (const mutate of [
    x => { x.deployInput.code = 'different code'; },
    x => { x.deployment.recipient = '0x' + 'cd'.repeat(20); },
    x => { x.deployInput.constructorArgs.get('args')[1] = '00'.repeat(32); },
    x => { x.assessInput.callData.set('', 'other'); },
    x => { x.finalizedAssessment = JSON.stringify({verdict: 'SUPPORTED', sources: ['unavailable']}); },
    x => { x.finalizedAssessment = JSON.stringify({verdict: 'INDETERMINATE', sources: ['fetched']}); },
    x => { x.stellar.nextSequence = '2'; },
    x => { x.stellar.ledgerTime = '1000'; },
    x => { x.stellar.remainingQuantity = '6'; },
    x => { x.stellar.oracle = 'G' + 'A'.repeat(55); },
    x => { x.buyerLinks = []; },
    x => { x.stellar.claim.buyerEvidence = null; },
    x => { x.stellar.claim.supplierManifest = undefined; },
    x => { x.stellar.claim.buyerManifest = JSON.stringify({version:1,links:[]}); },
    x => { x.stellar.claim.supplierManifest += ' '; },
    x => { x.stellar.ledgerTime = '899'; },
  ]) { const x = fixture(); mutate(x); assert.throws(() => inspectVerdict(x)); }
});

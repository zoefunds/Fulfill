import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareCase } from '../case-input.mjs';
import { evidenceDigest } from '../evidence-manifest.mjs';

function fixture() {
  const supplierLinks=['https://example.org/evidence'], buyerLinks=[];
  const expected = { stellarContract:'CDXWW2AMH7PTPTWZLRF6DPZQ3IU5SB7I725O3LZUTNJYXJOYHDTJA7VH', oracle:'GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG', orderId:'aa'.repeat(32), deliveryId:'bb'.repeat(32), sequence:'1', quantity:'1', expiry:'1000', reviewEnds:'900', minReviewSeconds:'60', supplierEvidence:evidenceDigest(supplierLinks), buyerEvidence:null };
  return { expected, supplierLinks, buyerLinks, allowed:['example.org'], stellar:{ network:'testnet', contract:expected.stellarContract, minReviewSeconds:'60', oracle:expected.oracle, status:'Open', nextSequence:'1', expiry:'1000', ledgerTime:'999', remainingQuantity:'1', claim:{ sequence:'1', quantity:'1', reviewEnds:'900', minReviewSeconds:'60', supplierEvidence:expected.supplierEvidence, buyerEvidence:null, supplierManifest:JSON.stringify({version:1,links:supplierLinks}), buyerManifest:null } } };
}
const run = x => prepareCase(x.expected,x.supplierLinks,x.buyerLinks,x.allowed,x.stellar);

test('binds a public evidence case to a current opted-in order', () => {
  const x=fixture(), args=run(x);
  assert.equal(args[1],x.expected.deliveryId);
  assert.equal(args[2],1n);
  assert.deepEqual(JSON.parse(args[3]),x.supplierLinks);
  assert.equal(JSON.parse(args[0]).order,x.expected.orderId);
});

test('rejects stale order state and invalid quantities', () => {
  for (const mutate of [x=>x.stellar.nextSequence='2', x=>x.stellar.ledgerTime='1000', x=>x.stellar.remainingQuantity='0', x=>x.stellar.oracle='other', x=>x.expected.quantity='0']) {
    const x=fixture(); mutate(x); assert.throws(()=>run(x));
  }
});

test('rejects unapproved, duplicate, private-literal and secret-bearing URLs', () => {
  for (const mutate of [
    x=>x.supplierLinks=['http://example.org/evidence'],
    x=>x.supplierLinks=['https://evil.example/evidence'],
    x=>x.supplierLinks=['https://example.org/evidence?token=secret'],
    x=>x.supplierLinks=['https://user@example.org/evidence'],
    x=>x.supplierLinks=['https://example.org/evidence','https://example.org/evidence'],
    x=>{x.supplierLinks=['https://127.0.0.1/'];x.allowed=['127.0.0.1'];},
    x=>{x.supplierLinks=['https://machine.local/'];x.allowed=['machine.local'];},
  ]) { const x=fixture(); mutate(x); x.expected.supplierEvidence=evidenceDigest(x.supplierLinks); x.stellar.claim.supplierEvidence=x.expected.supplierEvidence; x.stellar.claim.supplierManifest=JSON.stringify({version:1,links:x.supplierLinks}); assert.throws(()=>run(x)); }
});

test('includes supplier and buyer commitments with explicit evidence roles', () => {
  const x=fixture();
  x.buyerLinks=['https://example.net/counter'];
  x.expected.buyerEvidence=evidenceDigest(x.buyerLinks);
  x.stellar.claim.buyerEvidence=x.expected.buyerEvidence;
  x.stellar.claim.buyerManifest=JSON.stringify({version:1,links:x.buyerLinks});
  x.allowed.push('example.net');
  const args=run(x), ref=JSON.parse(args[0]);
  assert.deepEqual(JSON.parse(args[3]), [...x.supplierLinks, ...x.buyerLinks]);
  assert.deepEqual(ref.supplier,[0]);
  assert.deepEqual(ref.buyer,[1]);
  assert.ok(args[0].length <= 256);
  x.buyerLinks=[];
  assert.throws(()=>run(x), /commitments/);
});

test('records both roles when parties cite the same evidence link', () => {
  const x=fixture();
  x.buyerLinks=[...x.supplierLinks];
  x.expected.buyerEvidence=evidenceDigest(x.buyerLinks);
  x.stellar.claim.buyerEvidence=x.expected.buyerEvidence;
  x.stellar.claim.buyerManifest=JSON.stringify({version:1,links:x.buyerLinks});
  const args=run(x), ref=JSON.parse(args[0]);
  assert.deepEqual(JSON.parse(args[3]), x.supplierLinks);
  assert.deepEqual(ref.supplier,[0]);
  assert.deepEqual(ref.buyer,[0]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareCase } from '../case-input.mjs';

function fixture() {
  const expected = { stellarContract:'CDXWW2AMH7PTPTWZLRF6DPZQ3IU5SB7I725O3LZUTNJYXJOYHDTJA7VH', oracle:'GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG', orderId:'aa'.repeat(32), deliveryId:'bb'.repeat(32), sequence:'1', quantity:'1', expiry:'1000' };
  return { expected, links:['https://example.org/evidence'], allowed:['example.org'], stellar:{ network:'testnet', contract:expected.stellarContract, oracle:expected.oracle, status:'Open', nextSequence:'1', expiry:'1000', ledgerTime:'999', remainingQuantity:'1' } };
}
const run = x => prepareCase(x.expected,x.links,x.allowed,x.stellar);

test('binds a public evidence case to a current opted-in order', () => {
  const x=fixture(), args=run(x);
  assert.equal(args[1],x.expected.deliveryId);
  assert.equal(args[2],1n);
  assert.deepEqual(JSON.parse(args[3]),x.links);
  assert.equal(JSON.parse(args[0]).order,x.expected.orderId);
});

test('rejects stale order state and invalid quantities', () => {
  for (const mutate of [x=>x.stellar.nextSequence='2', x=>x.stellar.ledgerTime='1000', x=>x.stellar.remainingQuantity='0', x=>x.stellar.oracle='other', x=>x.expected.quantity='0']) {
    const x=fixture(); mutate(x); assert.throws(()=>run(x));
  }
});

test('rejects unapproved, duplicate, private-literal and secret-bearing URLs', () => {
  for (const mutate of [
    x=>x.links=['http://example.org/evidence'],
    x=>x.links=['https://evil.example/evidence'],
    x=>x.links=['https://example.org/evidence?token=secret'],
    x=>x.links=['https://user@example.org/evidence'],
    x=>x.links=['https://example.org/evidence','https://example.org/evidence'],
    x=>{x.links=['https://127.0.0.1/'];x.allowed=['127.0.0.1'];},
    x=>{x.links=['https://machine.local/'];x.allowed=['machine.local'];},
  ]) { const x=fixture(); mutate(x); assert.throws(()=>run(x)); }
});

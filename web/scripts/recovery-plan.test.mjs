import { test } from 'vitest';
import assert from 'node:assert/strict';
import { scValToNative, xdr } from '@stellar/stellar-sdk';
import { recoveryKeys, restoreArgs } from './recovery-plan.mjs';
const id = 'ab'.repeat(32);
const source = 'GC7IOCBH2YQJFDEZDA3NINSWOXDXCC3KXMT7BGYI45TVX62FTLK67KP7';
test('current recovery keys encode stable order, batch and u64 history keys', () => {
  const rows = recoveryKeys('current', id, '0', '4');
  assert.equal(rows.length, 4);
  assert.deepEqual(scValToNative(rows[3].key.contractData.key), ['BatchRevision', Buffer.from(id, 'hex'), 0, 4n]);
});
test('restore CLI receives a ScVal key rather than a complete LedgerKey', () => {
  const { contract, key } = recoveryKeys('legacy', id, 'cd'.repeat(32))[2];
  const args = restoreArgs(contract, key, source);
  const encoded = args[args.indexOf('--key-xdr') + 1];
  assert.equal(xdr.ScVal.fromXDR(encoded, 'base64').toXDR('base64'), key.contractData.key.toXDR('base64'));
  assert.notEqual(encoded, key.toXDR('base64'));
  assert.ok(args.includes('--build-only'));
  assert.ok(args.includes('Test SDF Network ; September 2015'));
});
test('rejects invalid indices, revisions, deployment selectors and private fee-payer inputs', () => {
  for (const args of [['current', id, '100'], ['current', id, '0', '18446744073709551616'], ['current', id, '-1'], ['legacy', id, '0'], ['mainnet', id]]) assert.throws(() => recoveryKeys(...args));
  const { contract, key } = recoveryKeys('current', id)[0];
  assert.throws(() => restoreArgs(contract, key, 'not-a-public-address'));
});

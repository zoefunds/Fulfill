import test from 'node:test';
import assert from 'node:assert/strict';
import { observeVerdict, PINNED_CODE_SHA256 } from '../observe-verdict.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('rejects malformed identifiers before making any network request', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw Error('unexpected request'); };
  try {
    await assert.rejects(observeVerdict({caseAddress: 'bad', deployHash: 'bad', assessmentHash: 'bad'}), /Invalid public GenLayer identifiers/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = original; }
});


test('pins the exact intelligent contract source reviewed for observation', () => {
  const source = readFileSync(new URL('../delivery_evidence.py', import.meta.url));
  assert.equal(createHash('sha256').update(source).digest('hex'), PINNED_CODE_SHA256);
});

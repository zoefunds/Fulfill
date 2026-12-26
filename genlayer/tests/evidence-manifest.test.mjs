import test from 'node:test';
import assert from 'node:assert/strict';
import { evidenceDigest, manifestsFromClaim } from '../evidence-manifest.mjs';

test('recovers and checks both public on-chain manifests', () => {
  const supplierLinks=['https://example.org/'], buyerLinks=['https://example.net/'];
  const claim={supplierManifest:JSON.stringify({version:1,links:supplierLinks}),buyerManifest:JSON.stringify({version:1,links:buyerLinks}),supplierEvidence:evidenceDigest(supplierLinks),buyerEvidence:evidenceDigest(buyerLinks)};
  assert.deepEqual(manifestsFromClaim(claim),{supplierLinks,buyerLinks});
  for (const patch of [{supplierManifest:claim.supplierManifest+' '},{buyerManifest:null},{buyerEvidence:null},{supplierEvidence:'00'.repeat(32)},{supplierManifest:'{}'}]) assert.throws(()=>manifestsFromClaim({...claim,...patch}));
  assert.deepEqual(manifestsFromClaim({...claim,buyerManifest:null,buyerEvidence:null}),{supplierLinks,buyerLinks:[]});
});

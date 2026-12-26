/** Read the closed testnet claim and prepare public input for deploy-case.mjs. */
import { pathToFileURL } from 'node:url';
import { stellarSnapshot } from './observe-verdict.mjs';
import { manifestsFromClaim } from './evidence-manifest.mjs';
import { prepareCase } from './case-input.mjs';

export async function readClaim(input, snapshot = stellarSnapshot) {
  const {stellarContract, oracle, orderId, deliveryId, reviewEnds, allowedHosts} = input ?? {};
  const observed = await snapshot({stellarContract, oracle, orderId, deliveryId, reviewEnds});
  if (observed.oracle !== oracle || observed.claim.reviewEnds !== reviewEnds) throw Error('Claim or oracle differs from the requested case');
  const {supplierLinks, buyerLinks} = manifestsFromClaim(observed.claim);
  const expected = {stellarContract, oracle, orderId, deliveryId, sequence:observed.claim.sequence, quantity:observed.claim.quantity, expiry:observed.expiry, reviewEnds, minReviewSeconds:observed.minReviewSeconds, supplierEvidence:observed.claim.supplierEvidence, buyerEvidence:observed.claim.buyerEvidence};
  prepareCase(expected, supplierLinks, buyerLinks, allowedHosts, observed);
  return {expected, supplierLinks, buyerLinks, allowedHosts};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let text='';
    for await (const chunk of process.stdin) { text += chunk; if (text.length > 8192) throw Error('Input too large'); }
    console.log(JSON.stringify(await readClaim(JSON.parse(text))));
  } catch (error) {
    console.error(`Claim read rejected: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exitCode=1;
  }
}

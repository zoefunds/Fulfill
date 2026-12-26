import { mergeEvidence } from './evidence-manifest.mjs';
import { validateEvidenceUrls } from './case-input.mjs';

/** Testnet-only relay orchestration. Dependencies must fetch authoritative state. */
export async function relayCandidate(input, dependencies) {
  const { expected, supplierLinks, buyerLinks } = input;
  const policy = await dependencies.policy();
  if (!Array.isArray(policy.allowedContracts)) throw Error('Stellar contract is not approved by relayer policy');
  const approved = policy.allowedContracts.find(item => item && item.address === expected.stellarContract && typeof item.wasmHash === 'string' && /^[a-f0-9]{64}$/.test(item.wasmHash));
  if (!approved) throw Error('Stellar contract is not approved by relayer policy');
  validateEvidenceUrls(mergeEvidence(supplierLinks, buyerLinks), policy.allowedHosts);
  const first = await dependencies.observe(input);
  if (first.stellarWasmHash !== approved.wasmHash) throw Error('Stellar contract code differs from relayer policy');
  if (await dependencies.oracleAddress() !== expected.oracle) throw Error('Local relayer is not the order oracle');
  await dependencies.reserve(first);
  // Re-read both networks after reserving to reduce stale-state races. The
  // contract still enforces sequence, review deadline and accounting on chain.
  const second = await dependencies.observe(input);
  if (JSON.stringify(first) !== JSON.stringify(second)) throw Error('Settlement intent changed during verification');
  return dependencies.submit(second);
}

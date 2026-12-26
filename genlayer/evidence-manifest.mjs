import { createHash } from 'node:crypto';

/** Canonical manifest: UTF-8 JSON with fixed key order and no whitespace. */
export function evidenceDigest(links) {
  if (!Array.isArray(links) || links.some(link => typeof link !== 'string')) throw Error('Invalid evidence manifest');
  return createHash('sha256').update(JSON.stringify({version: 1, links}), 'utf8').digest('hex');
}

/** Keep every distinct link from both parties in a deterministic order. */
export function mergeEvidence(supplierLinks, buyerLinks) {
  if (!Array.isArray(supplierLinks) || !Array.isArray(buyerLinks) || supplierLinks.length < 1 || (buyerLinks.length > 0 && buyerLinks.some(x => typeof x !== 'string')) || supplierLinks.some(x => typeof x !== 'string')) throw Error('Invalid evidence manifests');
  if (new Set(supplierLinks).size !== supplierLinks.length || new Set(buyerLinks).size !== buyerLinks.length) throw Error('Duplicate link within evidence manifest');
  const links = [...new Set([...supplierLinks, ...buyerLinks])];
  if (links.length > 6) throw Error('Too many distinct evidence links for this Studio prototype');
  return links;
}

/** Recover exact public manifests from a fresh on-chain claim. */
export function manifestsFromClaim(claim) {
  const parse = (text, required) => {
    if (text == null && !required) return [];
    if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > 4096) throw Error('Invalid on-chain evidence manifest');
    let value;
    try { value = JSON.parse(text); } catch { throw Error('Invalid on-chain evidence manifest'); }
    if (!value || value.version !== 1 || !Array.isArray(value.links) || value.links.length === 0 || value.links.some(link => typeof link !== 'string') || JSON.stringify({version: 1, links: value.links}) !== text) throw Error('Invalid on-chain evidence manifest');
    return value.links;
  };
  if (!claim || typeof claim !== 'object') throw Error('Invalid on-chain claim');
  const supplierLinks = parse(claim.supplierManifest, true);
  const buyerLinks = parse(claim.buyerManifest, false);
  mergeEvidence(supplierLinks, buyerLinks);
  if (evidenceDigest(supplierLinks) !== claim.supplierEvidence || (claim.buyerEvidence === null ? buyerLinks.length !== 0 : buyerLinks.length === 0 || evidenceDigest(buyerLinks) !== claim.buyerEvidence)) throw Error('On-chain evidence commitment mismatch');
  return {supplierLinks, buyerLinks};
}

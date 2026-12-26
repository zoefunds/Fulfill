import { caseReference, checkEvidenceCommitments } from './verdict-verifier.mjs';
import { isIP } from 'node:net';

/** Validate explicitly approved public evidence before a Studio-dev submission. */
export function prepareCase(expected, supplierLinks, buyerLinks, allowedHosts, stellar) {
  const reference = caseReference(expected, supplierLinks, buyerLinks);
  if (!/^[a-f0-9]{64}$/.test(expected.deliveryId ?? '') || !/^[1-9][0-9]*$/.test(expected.quantity ?? '') || BigInt(expected.quantity) > 18446744073709551615n) throw Error('Invalid delivery ID or quantity');
  const links = checkEvidenceCommitments(expected, stellar, supplierLinks, buyerLinks);
  validateEvidenceUrls(links, allowedHosts);
  if (!stellar || stellar.network !== 'testnet' || stellar.contract !== expected.stellarContract || stellar.oracle !== expected.oracle || stellar.status !== 'Open' || stellar.nextSequence !== expected.sequence || stellar.expiry !== expected.expiry || !/^(0|[1-9][0-9]*)$/.test(stellar.ledgerTime) || BigInt(stellar.ledgerTime) >= BigInt(expected.expiry) || !/^(0|[1-9][0-9]*)$/.test(stellar.remainingQuantity) || BigInt(expected.quantity) > BigInt(stellar.remainingQuantity)) throw Error('Stellar order changed or is not eligible');
  return [reference, expected.deliveryId, BigInt(expected.quantity), JSON.stringify(links)];
}

/** The list is operator-controlled; URL checks do not prove redirect or DNS safety. */
export function validateEvidenceUrls(links, allowedHosts) {
  if (!Array.isArray(allowedHosts) || allowedHosts.length === 0) throw Error('Provide one to six links and explicitly allowed hosts');
  const allowed = new Set(allowedHosts.map(host => {
    if (typeof host !== 'string' || !/^[a-z0-9.-]+$/.test(host) || !host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..') || host.endsWith('.local') || isIP(host) !== 0) throw Error('Invalid evidence host');
    return host;
  }));
  for (const link of links) {
    let url;
    try { url = new URL(link); } catch { throw Error('Invalid evidence URL'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash || !allowed.has(url.hostname) || url.href !== link || link.length > 2048) throw Error('Evidence URL is not an approved public HTTPS URL');
  }
  if (new Set(links).size !== links.length) throw Error('Duplicate evidence URLs');
  return links;
}

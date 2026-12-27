import { Address, Networks, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';

// Read-only, testnet-only verification. Does not sign, submit, restore or renew TTL.
const contract = process.env.VITE_SETTLEMENT_V2_CONTRACT_ID || 'CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT';
const id = process.argv[2];
if (!/^[a-fA-F0-9]{64}$/.test(id || '')) throw Error('Usage: node web/scripts/verify-order.mjs <64-character order ID>');
const server = new rpc.Server('https://soroban-testnet.stellar.org');
if ((await server.getNetwork()).passphrase !== Networks.TESTNET) throw Error('Unexpected network');
const oid = xdr.ScVal.scvBytes(Buffer.from(id, 'hex'));
function key(name, ...parts) {
  return xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: Address.fromString(contract).toScAddress(),
    key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(name), oid, ...parts]),
    durability: xdr.ContractDataDurability.persistent,
  }));
}
async function read(keys) {
  const result = await server.getLedgerEntries(...keys);
  const entries = new Map(result.entries.map(e => [e.key.toXDR('base64'), e]));
  return keys.map(k => {
    const entry = entries.get(k.toXDR('base64'));
    if (!entry) throw Error('Entry absent from live ledger: it may be archived, missing, or belong to another deployment. Do not recreate or repay the order. Key XDR: ' + k.toXDR('base64'));
    return { value: scValToNative(entry.val.contractData.val), liveUntilLedgerSeq: entry.liveUntilLedgerSeq, observedLedger: result.latestLedger, keyXdr: k.toXDR('base64') };
  });
}
const [first] = await read([key('Order')]);
const order = first.value;
if (!Number.isInteger(order.batches) || order.batches < 0 || order.batches > 100) throw Error('Invalid batch count');
const deliveries = [];
for (let start = 0; start < order.batches; start += 20) {
  const keys = Array.from({ length: Math.min(20, order.batches - start) }, (_, n) => key('Batch', xdr.ScVal.scvU32(start + n)));
  deliveries.push(...await read(keys));
}
const [last] = await read([key('Order')]);
if (last.value.revision !== order.revision) throw Error('Order changed during verification. Run the read again.');
function check(condition, message) { if (!condition) throw Error(message); }
let sent = 0n, released = 0n, refunded = 0n, held = order.unshipped * order.terms.unit_price;
const ids = new Set();
for (const entry of deliveries) {
  const b = entry.value;
  check(b.sent === b.paid + b.pending + b.disputed + b.refunded + b.resolved, 'Delivery quantity mismatch');
  check(b.damaged + b.missing + b.awaiting === b.pending + b.disputed, 'Unresolved category mismatch');
  check(b.replacement_pending <= b.damaged + b.missing, 'Replacement exceeds unresolved goods');
  check(b.supplier_award + b.buyer_award === b.resolved * order.terms.unit_price, 'Resolution award mismatch');
  const deliveryId = Buffer.from(b.delivery_id).toString('hex');
  check(!ids.has(deliveryId), 'Duplicate delivery ID');
  ids.add(deliveryId);
  entry.value = { ...b, delivery_id: deliveryId };
  sent += b.sent;
  released += b.paid * order.terms.unit_price + b.supplier_award;
  refunded += b.refunded * order.terms.unit_price + b.buyer_award;
  held += (b.pending + b.disputed) * order.terms.unit_price;
}
const unshippedRefunded = order.terms.quantity - sent - order.unshipped;
check(unshippedRefunded >= 0n, 'Allocated quantity exceeds order');
refunded += unshippedRefunded * order.terms.unit_price;
check(order.deposited === order.terms.quantity * order.terms.unit_price, 'Deposit mismatch');
check(released === order.released && refunded === order.refunded, 'Order and delivery totals disagree');
check(order.deposited === released + refunded + held, 'Order accounting mismatch');
console.log(JSON.stringify({
  network: 'Stellar testnet', contract, orderId: id.toLowerCase(), verified: true,
  scope: 'One live order and its current deliveries. Does not verify aggregate token solvency, historical revisions, archived records or physical delivery.',
  amounts: { deposited: order.deposited, released, refunded, held },
  order: first, deliveries,
}, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2));

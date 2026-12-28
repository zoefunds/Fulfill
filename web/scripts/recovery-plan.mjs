import { Address, Networks, StrKey, rpc, xdr } from '@stellar/stellar-sdk';
import { pathToFileURL } from 'node:url';

export const deployments = {
  current: 'CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT',
  legacy: 'CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL',
};
const rpcUrl = 'https://soroban-testnet.stellar.org';
export function recoveryKeys(version, id, index, revision) {
  if (!deployments[version] || !/^[a-f0-9]{64}$/i.test(id || '')) throw Error('Expected current|legacy and a 64-character order ID');
  const contract = deployments[version];
  const oid = xdr.ScVal.scvBytes(Buffer.from(id, 'hex'));
  const keys = [{ name: 'instance', value: xdr.ScVal.scvLedgerKeyContractInstance() }, { name: 'order', value: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Order'), oid]) }];
  if (index !== undefined) {
    if (version === 'legacy') {
      if (!/^[a-f0-9]{64}$/i.test(index) || revision !== undefined) throw Error('Legacy recovery takes a delivery ID, not an index or revision');
      keys.push({ name: 'delivery', value: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Delivery'), oid, xdr.ScVal.scvBytes(Buffer.from(index, 'hex'))]) });
    } else {
      if (!/^(0|[1-9][0-9]?)$/.test(index)) throw Error('Batch index must be 0 through 99');
      const batch = xdr.ScVal.scvU32(Number(index));
      keys.push({ name: 'batch', value: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Batch'), oid, batch]) });
      if (revision !== undefined) {
        if (!/^[1-9][0-9]*$/.test(revision) || BigInt(revision) > 18446744073709551615n) throw Error('Revision must be a positive u64');
        keys.push({ name: 'history', value: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('BatchRevision'), oid, batch, xdr.ScVal.scvU64(BigInt(revision))]) });
      }
    }
  } else if (revision !== undefined) throw Error('History requires a batch index');
  return keys.map(({ name, value }) => ({ name, contract, key: xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({ contract: Address.fromString(contract).toScAddress(), key: value, durability: xdr.ContractDataDurability.persistent })) }));
}
export function restoreArgs(contract, key, source) {
  if (!StrKey.isValidEd25519PublicKey(source)) throw Error('Use a public testnet fee-payer address, never a secret');
  return ['contract', 'restore', '--id', contract, '--key-xdr', key.contractData.key.toXDR('base64'), '--durability', 'persistent', '--source', source, '--rpc-url', rpcUrl, '--network-passphrase', Networks.TESTNET, '--build-only'];
}
async function main() {
  const [version, id, source, index, revision, extra] = process.argv.slice(2);
  if (extra || !source) throw Error('Usage: node web/scripts/recovery-plan.mjs current|legacy ORDER_ID PUBLIC_FEE_PAYER [BATCH_INDEX_OR_LEGACY_DELIVERY_ID] [HISTORY_REVISION]');
  const keys = recoveryKeys(version, id, index, revision);
  // Validate before making any request. This tool never signs or submits.
  keys.forEach(({ contract, key }) => restoreArgs(contract, key, source));
  const server = new rpc.Server(rpcUrl);
  if ((await server.getNetwork()).passphrase !== Networks.TESTNET) throw Error('Wrong network');
  const response = await server.getLedgerEntries(...keys.map(row => row.key));
  const entries = new Map(response.entries.map(entry => [entry.key.toXDR('base64'), entry]));
  const records = keys.map(({ name, contract, key }) => {
    const entry = entries.get(key.toXDR('base64'));
    return { name, contract, status: entry ? 'live' : 'absent: missing versus archived is unknown', liveUntilLedgerSeq: entry?.liveUntilLedgerSeq, ledgerKeyXdr: key.toXDR('base64'), storageKeyXdr: key.contractData.key.toXDR('base64'), buildOnly: { executable: 'stellar', args: restoreArgs(contract, key, source) } };
  });
  const instance = entries.get(keys[0].key.toXDR('base64'));
  const wasmHash = instance?.val.toJSON()?.contract_data?.val?.contract_instance?.executable?.wasm;
  let code;
  if (typeof wasmHash === 'string' && /^[a-f0-9]{64}$/i.test(wasmHash)) {
    const hash = wasmHash;
    const codeKey = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(hash, 'hex') }));
    const found = await server.getLedgerEntries(codeKey);
    code = { wasmHash: hash, status: found.entries.length ? 'live' : 'absent: missing versus archived is unknown', liveUntilLedgerSeq: found.entries[0]?.liveUntilLedgerSeq, buildOnly: { executable: 'stellar', args: ['contract', 'restore', '--wasm-hash', hash, '--source', source, '--rpc-url', rpcUrl, '--network-passphrase', Networks.TESTNET, '--build-only'] } };
  }
  console.log(JSON.stringify({ network: 'Stellar testnet', observedLedger: response.latestLedger, readOnly: true, warning: 'This is a recovery plan, not proof of archival or restoration. Commands build unsigned transactions only. Verify code/instance, each required order/batch/history entry, then re-read accounting. Never recreate or repay a missing order.', records, code: code || 'Instance unavailable: establish the deployed Wasm hash from release records before code recovery.' }, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

/** Read-only testnet observer. Never submits a Stellar transaction. */
import { pathToFileURL } from 'node:url';
import { createClient, decodeInputData } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';
import { Account, Address, Contract, Networks, StrKey, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { inspectVerdict } from './verdict-verifier.mjs';

const GENLAYER_RPC = 'https://studio-dev.genlayer.com/api';
const STELLAR_RPC = 'https://soroban-testnet.stellar.org';
// Updated only when the assessed contract source is deliberately reviewed.
export const PINNED_CODE_SHA256 = '59fd3cb58983bea611340c3d107c4dccb63b4a1442a53001c99187386fe59ef7';

export function decodeTransaction(tx) {
  if (typeof tx.tx_data !== 'string' || !/^(0x)?[0-9a-f]+$/i.test(tx.tx_data)) throw Error('GenLayer transaction has no valid encoded input');
  const decoded = decodeInputData(`0x${tx.tx_data.replace(/^0x/, '')}`, tx.recipient);
  if (!decoded) throw Error('Could not decode GenLayer transaction input');
  return decoded;
}

export async function genlayerChainId() {
  const response = await fetch(GENLAYER_RPC, {
    method: 'POST', headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({jsonrpc: '2.0', method: 'eth_chainId', params: [], id: 1}),
  });
  if (!response.ok) throw Error('GenLayer RPC unavailable');
  const data = await response.json();
  if (data.id !== 1 || data.result !== '0xf22d') throw Error('Unexpected GenLayer chain');
  return 61997;
}

export function requireFreshSimulation(simulation, minimumLedger) {
  if (!Number.isSafeInteger(minimumLedger) || minimumLedger < 1 || !simulation || rpc.Api.isSimulationError(simulation) || !simulation.result || !Number.isSafeInteger(simulation.latestLedger) || simulation.latestLedger < minimumLedger) throw Error('Stellar simulation failed or returned a stale ledger');
  return simulation.result.retval;
}

export async function stellarSnapshot(expected) {
  if (!StrKey.isValidContract(expected.stellarContract) || !StrKey.isValidEd25519PublicKey(expected.oracle) || !/^[a-f0-9]{64}$/.test(expected.orderId) || !/^[a-f0-9]{64}$/.test(expected.deliveryId) || !/^(0|[1-9][0-9]*)$/.test(expected.reviewEnds ?? '')) throw Error('Invalid Stellar contract, oracle or order ID');
  const server = new rpc.Server(STELLAR_RPC);
  const network = await server.getNetwork();
  if (network.passphrase !== Networks.TESTNET) throw Error('Unexpected Stellar network');
  const source = await server.getAccount(expected.oracle);
  // Read the ledger time first. Once this ledger is past the deadline, later
  // claim reads cannot miss a still-valid counterevidence update.
  const ledger = await server.getLatestLedger();
  if (!/^(0|[1-9][0-9]*)$/.test(String(ledger.closeTime)) || BigInt(ledger.closeTime) < BigInt(expected.reviewEnds)) throw Error('Claim is still under review');
  const read = async (method, ...extra) => {
    const tx = new TransactionBuilder(new Account(source.accountId(), source.sequenceNumber()), {fee: '100', networkPassphrase: Networks.TESTNET})
      .addOperation(new Contract(expected.stellarContract).call(method, nativeToScVal(Buffer.from(expected.orderId, 'hex')), ...extra))
      .setTimeout(30).build();
    const simulation = await server.simulateTransaction(tx);
    return scValToNative(requireFreshSimulation(simulation, ledger.sequence));
  };
  const instanceKey = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({contract: Address.fromString(expected.stellarContract).toScAddress(), key: xdr.ScVal.scvLedgerKeyContractInstance(), durability: xdr.ContractDataDurability.persistent}));
  const [order, policy, claim, entries] = await Promise.all([read('get_order'), read('get_oracle_policy'), read('get_claim', nativeToScVal(Buffer.from(expected.deliveryId, 'hex'))), server.getLedgerEntries(instanceKey)]);
  const oracle = policy?.oracle;
  if (!order || !Array.isArray(order.status) || typeof oracle !== 'string' || !policy || !claim) throw Error('Stellar order, oracle policy or claim was unavailable');
  const instance = entries.entries.find(entry => entry.key.toXDR('base64') === instanceKey.toXDR('base64'));
  const wasmHash = instance?.val.toJSON()?.contract_data?.val?.contract_instance?.executable?.wasm;
  if (!Number.isSafeInteger(entries.latestLedger) || entries.latestLedger < ledger.sequence || !instance || instance.liveUntilLedgerSeq == null || instance.liveUntilLedgerSeq < entries.latestLedger || typeof wasmHash !== 'string' || !/^[a-f0-9]{64}$/.test(wasmHash)) throw Error('Stellar contract code is unavailable or stale');
  const total = BigInt(order.quantity_total), accepted = BigInt(order.quantity_accepted);
  if (accepted > total) throw Error('Invalid order quantity');
  const toHex = value => value instanceof Uint8Array && value.length === 32 ? Buffer.from(value).toString('hex') : null;
  const supplierEvidence = toHex(claim.supplier_evidence);
  const buyerEvidence = claim.buyer_evidence == null ? null : toHex(claim.buyer_evidence);
  if (!supplierEvidence || (claim.buyer_evidence != null && !buyerEvidence)) throw Error('Invalid on-chain evidence commitments');
  return {network: 'testnet', contract: expected.stellarContract, wasmHash, oracle, minReviewSeconds: String(policy.min_review_seconds), status: order.status[0], nextSequence: String(order.next_sequence), expiry: String(order.expiry), ledgerTime: String(ledger.closeTime), remainingQuantity: String(total - accepted), claim: { sequence: String(claim.sequence), quantity: String(claim.quantity), reviewEnds: String(claim.review_ends), supplierEvidence, buyerEvidence, supplierManifest: claim.supplier_manifest, buyerManifest: claim.buyer_manifest ?? null }};
}

export async function observeVerdict(input) {
  const { expected, supplierLinks, buyerLinks } = input ?? {};
  if (!expected || typeof expected !== 'object' || !/^0x[a-f0-9]{64}$/.test(expected.deployHash ?? '') || !/^0x[a-f0-9]{64}$/.test(expected.assessmentHash ?? '') || !/^0x[a-fA-F0-9]{40}$/.test(expected.caseAddress ?? '')) throw Error('Invalid public GenLayer identifiers');
  if (studioDevnet.id !== 61997) throw Error('Unexpected SDK chain definition');
  const client = createClient({chain: studioDevnet, endpoint: GENLAYER_RPC});
  const [networkId, stellar, deployment, assessment] = await Promise.all([
    genlayerChainId(), stellarSnapshot(expected), client.getTransaction({hash: expected.deployHash}), client.getTransaction({hash: expected.assessmentHash}),
  ]);
  const deployInput = decodeTransaction(deployment), assessInput = decodeTransaction(assessment);
  const finalizedAssessment = await client.readContract({address: expected.caseAddress, functionName: 'get_assessment', args: [], stateStatus: 'finalized'});
  return inspectVerdict({networkId, expected, stellar, supplierLinks, buyerLinks, deployment, deployInput, assessment, assessInput, finalizedAssessment, pinnedCodeSha256: PINNED_CODE_SHA256});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let input = '';
    for await (const chunk of process.stdin) { input += chunk; if (input.length > 8192) throw Error('Input too large'); }
    const result = await observeVerdict(JSON.parse(input));
    console.log(JSON.stringify({result: 'candidate-only', ...result}, null, 2));
  } catch (error) {
    console.error(`Verdict observation rejected: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exitCode = 1;
  }
}

/** Read-only testnet observer. Never submits a Stellar transaction. */
import { pathToFileURL } from 'node:url';
import { createClient, decodeInputData } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';
import { Account, Contract, Networks, StrKey, TransactionBuilder, nativeToScVal, rpc, scValToNative } from '@stellar/stellar-sdk';
import { inspectVerdict } from './verdict-verifier.mjs';

const GENLAYER_RPC = 'https://studio-dev.genlayer.com/api';
const STELLAR_RPC = 'https://soroban-testnet.stellar.org';
// Updated only when the assessed contract source is deliberately reviewed.
export const PINNED_CODE_SHA256 = '6ada52d228bbe4f380d403f373685ec997a189ed977a1db56c0e576cc0c52328';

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

export async function stellarSnapshot(expected) {
  if (!StrKey.isValidContract(expected.stellarContract) || !StrKey.isValidEd25519PublicKey(expected.oracle) || !/^[a-f0-9]{64}$/.test(expected.orderId)) throw Error('Invalid Stellar contract, oracle or order ID');
  const server = new rpc.Server(STELLAR_RPC);
  const network = await server.getNetwork();
  if (network.passphrase !== Networks.TESTNET) throw Error('Unexpected Stellar network');
  const source = await server.getAccount(expected.oracle);
  const read = async method => {
    const tx = new TransactionBuilder(new Account(source.accountId(), source.sequenceNumber()), {fee: '100', networkPassphrase: Networks.TESTNET})
      .addOperation(new Contract(expected.stellarContract).call(method, nativeToScVal(Buffer.from(expected.orderId, 'hex'))))
      .setTimeout(30).build();
    const simulation = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(simulation) || !simulation.result) throw Error(`Stellar ${method} simulation failed`);
    return scValToNative(simulation.result.retval);
  };
  const [order, oracle, ledger] = await Promise.all([read('get_order'), read('get_oracle'), server.getLatestLedger()]);
  if (!order || !Array.isArray(order.status) || typeof oracle !== 'string') throw Error('Stellar order or oracle was unavailable');
  const total = BigInt(order.quantity_total), accepted = BigInt(order.quantity_accepted);
  if (accepted > total) throw Error('Invalid order quantity');
  return {network: 'testnet', contract: expected.stellarContract, oracle, status: order.status[0], nextSequence: String(order.next_sequence), expiry: String(order.expiry), ledgerTime: String(ledger.closeTime), remainingQuantity: String(total - accepted)};
}

export async function observeVerdict(expected) {
  if (!expected || typeof expected !== 'object' || !/^0x[a-f0-9]{64}$/.test(expected.deployHash ?? '') || !/^0x[a-f0-9]{64}$/.test(expected.assessmentHash ?? '') || !/^0x[a-fA-F0-9]{40}$/.test(expected.caseAddress ?? '')) throw Error('Invalid public GenLayer identifiers');
  if (studioDevnet.id !== 61997) throw Error('Unexpected SDK chain definition');
  const client = createClient({chain: studioDevnet, endpoint: GENLAYER_RPC});
  const [networkId, stellar, deployment, assessment] = await Promise.all([
    genlayerChainId(), stellarSnapshot(expected), client.getTransaction({hash: expected.deployHash}), client.getTransaction({hash: expected.assessmentHash}),
  ]);
  const deployInput = decodeTransaction(deployment), assessInput = decodeTransaction(assessment);
  const finalizedAssessment = await client.readContract({address: expected.caseAddress, functionName: 'get_assessment', args: [], stateStatus: 'finalized'});
  return inspectVerdict({networkId, expected, stellar, deployment, deployInput, assessment, assessInput, finalizedAssessment, pinnedCodeSha256: PINNED_CODE_SHA256});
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

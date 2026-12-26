/** Experimental operator-run Stellar testnet relay. Never targets mainnet. */
import { execFile } from 'node:child_process';
import { mkdir, open, readFile, lstat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { Networks, rpc } from '@stellar/stellar-sdk';
import { observeVerdict } from './observe-verdict.mjs';
import { relayCandidate } from './relay-core.mjs';

const execute = promisify(execFile);
const configDirectory = `${homedir()}/.local/share/fulfill-testnet`;
const policyPath = `${homedir()}/.config/fulfill/relayer-policy.json`;
const journalDirectory = `${homedir()}/.config/fulfill/relayer-journal`;
const cli = process.env.STELLAR_BIN || 'stellar';

export async function policy() {
  const info = await lstat(policyPath);
  if (!info.isFile() || info.uid !== process.getuid() || (info.mode & 0o077) !== 0) throw Error('Relayer policy must be an owner-only file');
  const data = JSON.parse(await readFile(policyPath, 'utf8'));
  if (!data || !Array.isArray(data.allowedHosts) || !Array.isArray(data.allowedContracts)) throw Error('Invalid relayer policy');
  return data;
}
export async function oracleAddress() {
  const {stdout} = await execute(cli, ['keys', 'address', 'fulfill-oracle', '--config-dir', configDirectory], {timeout: 15000, maxBuffer: 100000});
  return stdout.trim();
}
export async function reserve(candidate) {
  await mkdir(journalDirectory, {recursive: true, mode: 0o700});
  const directory = await lstat(journalDirectory);
  if (!directory.isDirectory() || directory.uid !== process.getuid() || (directory.mode & 0o077) !== 0) throw Error('Relayer journal must be owner-only');
  const path = `${journalDirectory}/${candidate.assessmentHash.slice(2)}.json`;
  const file = await open(path, 'wx', 0o600);
  try { await file.writeFile(JSON.stringify({status:'reserved', ...candidate})+'\n'); }
  finally { await file.close(); }
}
export async function submit(candidate) {
  const args = ['contract', 'invoke', '--id', candidate.stellarContract, '--source', 'fulfill-oracle',
    '--rpc-url', 'https://soroban-testnet.stellar.org', '--network-passphrase', 'Test SDF Network ; September 2015',
    '--config-dir', configDirectory, '--', 'accept_oracle_delivery', '--id', candidate.orderId,
    '--delivery_id', candidate.deliveryId, '--sequence', candidate.sequence, '--quantity', candidate.quantity,
    '--verdict_id', candidate.assessmentHash.slice(2)];
  const result = await execute(cli, args, {timeout: 45000, maxBuffer: 1000000});
  const match = `${result.stderr}\n${result.stdout}`.match(/Signing transaction:\s*([a-f0-9]{64})/i);
  if (!match) throw Error('Submitted transaction hash unavailable; inspect the journal and chain');
  const transactionHash = match[1].toLowerCase();
  const server = new rpc.Server('https://soroban-testnet.stellar.org');
  if ((await server.getNetwork()).passphrase !== Networks.TESTNET) throw Error('Wrong Stellar network');
  const transaction = await server.getTransaction(transactionHash);
  if (transaction.status !== 'SUCCESS') throw Error('Submitted transaction is not confirmed');
  const receipt = {network:'stellar-testnet', transactionHash, verdictId:candidate.assessmentHash};
  await writeFile(`${journalDirectory}/${candidate.assessmentHash.slice(2)}.json`, JSON.stringify({status:'confirmed', ...candidate, transactionHash:receipt.transactionHash})+'\n', {mode:0o600});
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
try {
  let text = '';
  for await (const chunk of process.stdin) {text += chunk; if (text.length > 20000) throw Error('Input too large');}
  const result = await relayCandidate(JSON.parse(text), {policy, observe:observeVerdict, oracleAddress, reserve, submit});
  console.log(JSON.stringify(result));
} catch (error) {
  // No secrets, evidence contents or provider details are printed. A reserved
  // journal may represent an uncertain submission and must never be retried blindly.
  const safe = new Set(['Verdict does not support settlement', 'Unverified call finality or execution', 'Unverified deploy finality or execution', "Evidence does not match the parties' commitments", 'Claim is unavailable, changed or still under review', 'Local relayer is not the order oracle', 'Settlement intent changed during verification', 'Stellar contract is not approved by relayer policy']);
  const reason = error instanceof Error && safe.has(error.message) ? `${error.message}. ` : '';
  console.error(`${reason}Relay rejected or could not be confirmed. Check the public case, order and local journal before retrying.`);
  process.exitCode = 1;
}

}

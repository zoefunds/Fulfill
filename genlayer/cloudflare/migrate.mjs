/** One-time handoff of reconciled local testnet state to the hosted worker. */
import { homedir } from 'node:os';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { workerFingerprint } from '../worker-config.mjs';
import { POLICY, CONTRACT, ORACLE, BUDGET } from './operations.mjs';
const base = process.env.FULFILL_RELAYER_URL;
const root = `${homedir()}/.config/fulfill`;
async function secureJson(path) {
  const info=await lstat(path);
  if (!info.isFile() || info.uid !== process.getuid() || (info.mode & 0o077) !== 0 || info.size > 1_000_000) throw Error('A migration file is not owner-only or is too large');
  return JSON.parse(await readFile(path,'utf8'));
}
try {
  if (!base || !/^https:\/\/[a-z0-9.-]+\.workers\.dev$/.test(base)) throw Error('Set FULFILL_RELAYER_URL to the HTTPS workers.dev origin');
  try { await lstat(`${root}/worker/worker.lock`); throw Error('Local worker lock exists'); }
  catch (e) { if (e?.code !== 'ENOENT') throw e; }
  const tokenInfo=await lstat(`${root}/cloudflare-admin-token`);
  if (!tokenInfo.isFile() || tokenInfo.uid !== process.getuid() || (tokenInfo.mode & 0o077) !== 0) throw Error('Admin token must be owner-only');
  const token=(await readFile(`${root}/cloudflare-admin-token`,'utf8')).trim();
  if (token.length < 32) throw Error('Invalid admin token');
  const state=await secureJson(`${root}/worker/state.json`);
  if (state.policyFingerprint !== workerFingerprint(POLICY,CONTRACT,ORACLE,BUDGET) || Object.values(state.tasks).some(t=>!['queued','settled','no_payment'].includes(t.phase))) throw Error('Reconcile local worker state before migration');
  const names=(await readdir(`${root}/relayer-journal`)).filter(name=>name.endsWith('.json'));
  const journal=[];
  for (const name of names) {
    const entry=await secureJson(`${root}/relayer-journal/${name}`);
    if (!/^0x[a-f0-9]{64}$/.test(entry.assessmentHash ?? '') || !['confirmed','reserved'].includes(entry.status)) throw Error('Invalid journal entry');
    journal.push(entry);
  }
  const headers={Authorization:`Bearer ${token}`,'User-Agent':'Mozilla/5.0 FulfillTestnetOperator/1.0','Content-Type':'application/json'};
  const check=await fetch(`${base}/status`,{headers,signal:AbortSignal.timeout(20000)});
  if (!check.ok || (await check.json()).initialized) throw Error('Hosted worker status is unavailable or already initialized');
  const response=await fetch(`${base}/initialize`,{method:'POST',headers,body:JSON.stringify({state,journal}),signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error(`Migration returned HTTP ${response.status}`);
  console.log(JSON.stringify({initialized:true, tasks:Object.keys(state.tasks).length, journalEntries:journal.length, position:state.position, budget:state.budget}));
} catch (e) {
  console.error(`Migration stopped: ${e instanceof Error ? e.message : 'unknown error'}. Check hosted status before any retry or local restart.`);
  process.exitCode=1;
}

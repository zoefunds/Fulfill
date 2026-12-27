/** Authenticated operator controls. The token never appears in command arguments. */
import { homedir } from 'node:os';
import { lstat, readFile } from 'node:fs/promises';
const base=process.env.FULFILL_RELAYER_URL;
const paths={status:['GET','/status'],health:['GET','/health'],pause:['POST','/pause'],resume:['POST','/resume'],'recover-abandoned':['POST','/recover-abandoned'],'migrate-policy':['POST','/migrate-policy']};
try {
  const action=process.argv[2];
  if (!base || !/^https:\/\/[a-z0-9.-]+\.workers\.dev$/.test(base) || !paths[action] || process.argv.length !== 3) throw Error('Set FULFILL_RELAYER_URL and choose status, health, pause, resume or recover-abandoned');
  const path=`${homedir()}/.config/fulfill/cloudflare-admin-token`, info=await lstat(path);
  if (!info.isFile() || info.uid !== process.getuid() || (info.mode & 0o077) !== 0) throw Error('Admin token must be owner-only');
  const token=(await readFile(path,'utf8')).trim();
  if (token.length < 32) throw Error('Invalid admin token');
  const [method,route]=paths[action];
  const response=await fetch(base+route,{method,headers:{Authorization:`Bearer ${token}`,'User-Agent':'Mozilla/5.0 FulfillTestnetOperator/1.0'},signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw Error(`Worker returned HTTP ${response.status}`);
  console.log(await response.text());
} catch (e) {
  console.error(`Worker control failed: ${e instanceof Error ? e.message : 'unknown error'}. Check status before changing any relayer.`);
  process.exitCode=1;
}

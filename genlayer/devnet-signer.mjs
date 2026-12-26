import { readFile, lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { createAccount, createClient } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';

/** Keep the test key out of CLI arguments, environment variables and output. */
export async function signerClient() {
  const path = `${homedir()}/.config/fulfill/genlayer-devnet.key`;
  const info = await lstat(path);
  if (!info.isFile() || info.uid !== process.getuid() || (info.mode & 0o077) !== 0) throw Error('Devnet key file must be owner-only');
  const secret = (await readFile(path, 'utf8')).trim().replace(/^0x/, '');
  if (!/^[a-fA-F0-9]{64}$/.test(secret)) throw Error('Invalid devnet key file');
  return createClient({chain: studioDevnet, endpoint: 'https://studio-dev.genlayer.com/api', account: createAccount(`0x${secret}`)});
}

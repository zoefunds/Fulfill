import { DurableObject } from 'cloudflare:workers';
import { Buffer } from 'buffer';
import source from '../delivery_evidence.py';
import { runDurableTick, recoverAbandonedInvocation, migratePolicyFingerprint } from './durable-runner.mjs';
import { createOperations, prepareStellar, probeGenLayer, POLICY, CONTRACT, ORACLE, BUDGET } from './operations.mjs';
import { workerFingerprint } from '../worker-config.mjs';
import { Keypair, Networks, rpc } from '@stellar/stellar-sdk';
import { publicClaim, publicWorkerStatus } from './public-claim.mjs';

globalThis.Buffer ??= Buffer;
const intervalMs = 60_000;
const policyFingerprint = workerFingerprint(POLICY,CONTRACT,ORACLE,BUDGET);
const previousFingerprint = workerFingerprint({...POLICY,allowedHosts:POLICY.allowedHosts.filter(host=>host !== 'fulfill-topaz.vercel.app')},CONTRACT,ORACLE,BUDGET);
async function authorized(request, token) {
  if (!token || token.length < 32) return false;
  const candidate = request.headers.get('Authorization') ?? '';
  const [a,b] = await Promise.all([crypto.subtle.digest('SHA-256',new TextEncoder().encode(candidate)),crypto.subtle.digest('SHA-256',new TextEncoder().encode(`Bearer ${token}`))]);
  const left=new Uint8Array(a), right=new Uint8Array(b); let diff=0;
  for(let i=0;i<left.length;i++) diff |= left[i] ^ right[i];
  return diff === 0;
}
export default {
  async fetch(request, env) {
    if (request.method === 'GET' && new URL(request.url).pathname === '/claim') return env.RELAYER.get(env.RELAYER.idFromName('fulfill-testnet-singleton')).fetch(request);
    if (!await authorized(request,env.ADMIN_TOKEN)) return new Response('Not found',{status:404});
    return env.RELAYER.get(env.RELAYER.idFromName('fulfill-testnet-singleton')).fetch(request);
  }
};
export class FulfillRelayer extends DurableObject {
  async fetch(request) {
    const url=new URL(request.url), path=url.pathname;
    if (request.method === 'GET' && path === '/claim') {
      try {
        const result=publicClaim(await this.ctx.storage.get('state'),CONTRACT,url.searchParams.get('order'),url.searchParams.get('delivery'));
        result.worker=publicWorkerStatus(await this.ctx.storage.get('paused'),await this.ctx.storage.get('lastTick'));
        return Response.json(result,{headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'}});
      } catch { return new Response('Invalid claim identifiers',{status:400,headers:{'Access-Control-Allow-Origin':'*'}}); }
    }
    if (!await authorized(request,this.env.ADMIN_TOKEN)) return new Response('Not found',{status:404});
    if (request.method === 'GET' && path === '/status') {
      const s=await this.ctx.storage.get('state');
      const inflight=!!(await this.ctx.storage.get('inflight'));
      const counts={}; for (const task of Object.values(s?.tasks ?? {})) counts[task.phase]=(counts[task.phase] ?? 0)+1;
      return Response.json({initialized:!!s,inflight,paused:!!(await this.ctx.storage.get('paused')),position:s?.position ?? null,budget:s?.budget ?? null,counts,alarm:await this.ctx.storage.getAlarm(),lastTick:await this.ctx.storage.get('lastTick') ?? null});
    }
    if (request.method === 'GET' && path === '/health') {
      try {
        const server = new rpc.Server('https://soroban-testnet.stellar.org');
        const [network, health] = await Promise.all([server.getNetwork(), server.getHealth()]);
        if (network.passphrase !== Networks.TESTNET) throw Error('Wrong network');
        return Response.json({ network:'stellar-testnet', latestLedger:health.latestLedger, oldestLedger:health.oldestLedger });
      } catch { return new Response('Testnet health check unavailable',{status:503}); }
    }
    if (request.method === 'GET' && path === '/genlayer-health') {
      try { return Response.json(await probeGenLayer(this.env)); }
      catch { return new Response('GenLayer testnet health check unavailable',{status:503}); }
    }
    if (request.method === 'POST' && path === '/simulate') {
      try {
        const body=await request.text();
        if (body.length > 4096) return new Response('Request too large',{status:413});
        const prepared=await prepareStellar(JSON.parse(body),Keypair.fromSecret(this.env.STELLAR_SECRET_KEY));
        return Response.json({simulated:true,submitted:false,transactionHash:Buffer.from(prepared.hash()).toString('hex')});
      } catch { return new Response('Testnet simulation unavailable or rejected',{status:400}); }
    }
    if (request.method === 'POST' && path === '/resume') {
      const canResume=await this.ctx.storage.transaction(async tx=>{
        const s=await tx.get('state');
        if (!s || s.policyFingerprint !== policyFingerprint || await tx.get('inflight') || Object.values(s.tasks).some(t=>['deploying','assessing','relaying'].includes(t.phase))) return false;
        await tx.put('paused',false); return true;
      });
      if (!canResume) return new Response('Reconciliation required before resuming',{status:409});
      await this.ctx.storage.setAlarm(Date.now()+1000);
      return Response.json({scheduled:true});
    }
    if (request.method === 'POST' && path === '/recover-abandoned') {
      try { const result=await recoverAbandonedInvocation(this.ctx.storage); await this.ctx.storage.deleteAlarm(); return Response.json(result); }
      catch { return new Response('Invocation is not safely recoverable; inspect state and both networks',{status:409}); }
    }
    if (request.method === 'POST' && path === '/migrate-policy') {
      try { return Response.json(await migratePolicyFingerprint(this.ctx.storage,previousFingerprint,policyFingerprint)); }
      catch { return new Response('Policy migration requires a paused, reconciled worker',{status:409}); }
    }
    if (request.method === 'POST' && path === '/pause') {
      const paused=await this.ctx.storage.transaction(async tx=>{
        if (!await tx.get('state') || await tx.get('inflight')) return false;
        await tx.put('paused',true); return true;
      });
      if (!paused) return new Response('Worker is active or uninitialized; retry after checking status',{status:409});
      await this.ctx.storage.deleteAlarm();
      return Response.json({paused:true});
    }
    if (request.method === 'POST' && path === '/initialize') {
      if ((Number(request.headers.get('Content-Length')) || 0) > 1_000_000) return new Response('Request too large',{status:413});
      const body=await request.text();
      if (new TextEncoder().encode(body).byteLength > 1_000_000) return new Response('Request too large',{status:413});
      let data; try { data=JSON.parse(body); } catch { return new Response('Invalid JSON',{status:400}); }
      const state=data?.state, journal=data?.journal;
      if (!state || state.version !== 1 || state.policyFingerprint !== workerFingerprint(POLICY,CONTRACT,ORACLE,BUDGET) || !state.position || !state.tasks || typeof state.tasks !== 'object' || Array.isArray(state.tasks) || Object.values(state.tasks).some(t=>!['queued','no_payment','settled'].includes(t?.phase)) || !Array.isArray(journal) || journal.some(j=>!/^0x[a-f0-9]{64}$/.test(j?.assessmentHash ?? '') || !['reserved','confirmed'].includes(j?.status))) return new Response('Migration requires a matching reconciled snapshot',{status:400});
      try { createOperations({env:this.env,storage:this.ctx.storage,source}); } catch { return new Response('Testnet configuration invalid',{status:400}); }
      try {
        await this.ctx.storage.transaction(async tx=>{
          if (await tx.get('state') || await tx.get('inflight')) throw Error('Already initialized');
          await tx.put('state',state);
          for (const entry of journal) await tx.put(`verdict:${entry.assessmentHash}`,entry);
        });
        await this.ctx.storage.setAlarm(Date.now()+1000);
        return Response.json({initialized:true});
      } catch { return new Response('Already initialized or migration failed',{status:409}); }
    }
    return new Response('Not found',{status:404});
  }
  async alarm() {
    if (await this.ctx.storage.get('paused')) return;
    try {
      const ops=createOperations({env:this.env,storage:this.ctx.storage,source});
      const failures=await runDurableTick(this.ctx.storage,{...ops,policyFingerprint});
      await this.ctx.storage.put('lastTick',{at:Date.now(),failed:failures.length});
      console.log(JSON.stringify({event:'tick',failed:failures.length}));
    } catch (error) {
      // Do not log evidence, credentials or untrusted exception strings.
      console.error('Testnet worker tick stopped or requires reconciliation.');
      await this.ctx.storage.put('lastTick',{at:Date.now(),error:'Worker tick failed; operator inspection required.'});
      if (String(error?.message).includes('requires reconciliation') || String(error?.message).includes('Worker is paused')) return;
    }
    if (!await this.ctx.storage.get('paused')) await this.ctx.storage.setAlarm(Date.now()+intervalMs);
  }
}

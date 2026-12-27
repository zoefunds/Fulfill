/** Cloudflare adapter for the experimental testnet worker. No mainnet support. */
import { createHash } from 'node:crypto';
import { Buffer } from 'buffer';
import { Account, Contract, Keypair, Networks, TransactionBuilder, nativeToScVal, rpc } from '@stellar/stellar-sdk';
import { createAccount, createClient } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';
import { prepareCase } from '../case-input.mjs';
import { checkCaseDeployment } from '../case-deployment.mjs';
import { genlayerChainId, stellarSnapshot, decodeTransaction, observeVerdict, PINNED_CODE_SHA256 } from '../observe-verdict.mjs';
import { readClaim } from '../read-claim.mjs';
import { relayCandidate } from '../relay-core.mjs';
import { scanClaimEvents } from '../worker-events.mjs';
import { validateWorkerPolicy } from '../worker-config.mjs';

export const CONTRACT = 'CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6';
export const ORACLE = 'GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG';
export const BUDGET = 2;
// BUDGET remains the persisted migration identity; runtime capacity is separate.
export function deploymentLimit(env) {
  const value = env.MAX_DAILY_DEPLOYMENTS;
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value) || !Number.isSafeInteger(Number(value))) throw Error('Invalid MAX_DAILY_DEPLOYMENTS');
  return Number(value);
}
export const POLICY = Object.freeze({
  allowedHosts: ['example.org','example.net','raw.githubusercontent.com','fulfill-topaz.vercel.app'],
  allowedContracts: [
    {address:'CDF7YKPP7SZDSEVJGJVHSMCBMZDUV4LMGEG7O3JIGJHRGRLGZ262CE2U',wasmHash:'f64e15560ee33a4e1a43e9af8390c731837a0998b05dfdb037a9010b5a9a3922'},
    {address:CONTRACT,wasmHash:'2593266d03d3750c9bfabff78388590a692e8e51256ef032a4277050beef1193'},
  ],
});
const rpcUrl = 'https://soroban-testnet.stellar.org';
const studioUrl = 'https://studio-dev.genlayer.com/api';
export async function probeGenLayer(env) {
  if (!/^(0x)?[a-fA-F0-9]{64}$/.test(env.GENLAYER_PRIVATE_KEY ?? '')) throw Error('Invalid testnet key');
  const account = createAccount(`0x${env.GENLAYER_PRIVATE_KEY.replace(/^0x/,'')}`);
  const signature = await account.signMessage({message:'Fulfill testnet connectivity check'});
  if (!/^0x[a-f0-9]{130}$/i.test(signature) || await genlayerChainId() !== 61997) throw Error('GenLayer test failed');
  const c=createClient({chain:studioDevnet,endpoint:studioUrl});
  const tx=await c.getTransaction({hash:'0xf6dcb3828df85aa3e010229a08907a18b1b19339269a702bc8b6ce2a07b1fce7'});
  const assessment=await c.readContract({address:'0xA14617B9D5B469878eC9c992784E145d6DD8F6Dd',functionName:'get_assessment',args:[],stateStatus:'finalized'});
  return {chain:61997,status:tx.statusName,assessment:JSON.parse(assessment)};
}
const hex32 = value => {
  if (!/^[a-f0-9]{64}$/.test(value ?? '')) throw Error('Invalid identifier');
  return nativeToScVal(Buffer.from(value,'hex'));
};

/** Construct and submit only the exact sandbox oracle invocation on testnet. */
export async function prepareStellar(candidate, keypair, server = new rpc.Server(rpcUrl)) {
  if (candidate.stellarContract !== CONTRACT || keypair.publicKey() !== ORACLE || !/^0x[a-f0-9]{64}$/.test(candidate.assessmentHash ?? '') || !/^(0|[1-9][0-9]*)$/.test(candidate.sequence ?? '') || !/^[1-9][0-9]*$/.test(candidate.quantity ?? '')) throw Error('Invalid settlement intent');
  const network = await server.getNetwork();
  if (network.passphrase !== Networks.TESTNET) throw Error('Wrong Stellar network');
  const account = await server.getAccount(ORACLE);
  const tx = new TransactionBuilder(new Account(account.accountId(), account.sequenceNumber()), {fee:'100', networkPassphrase:Networks.TESTNET})
    .addOperation(new Contract(CONTRACT).call('accept_oracle_delivery', hex32(candidate.orderId), hex32(candidate.deliveryId), nativeToScVal(BigInt(candidate.sequence), {type:'u64'}), nativeToScVal(BigInt(candidate.quantity), {type:'u64'}), hex32(candidate.assessmentHash.slice(2))))
    .setTimeout(120).build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(keypair);
  return prepared;
}
export async function submitStellar(candidate, keypair, server = new rpc.Server(rpcUrl)) {
  const prepared = await prepareStellar(candidate, keypair, server);
  const hash = Buffer.from(prepared.hash()).toString('hex');
  const sent = await server.sendTransaction(prepared);
  if (sent.hash !== hash || !['PENDING','DUPLICATE'].includes(sent.status)) throw Error('Stellar submission outcome requires reconciliation');
  for (let attempt=0; attempt<15; attempt++) {
    const result = await server.getTransaction(hash);
    if (result.status === 'SUCCESS') return {network:'stellar-testnet',transactionHash:hash,verdictId:candidate.assessmentHash};
    if (result.status === 'FAILED') throw Error('Stellar transaction failed; reconcile reservation');
    await new Promise(resolve => setTimeout(resolve,2000));
  }
  throw Error('Stellar confirmation unavailable; reconcile reservation');
}

/** Provide the shared worker state machine with Cloudflare-compatible operations. */
export function createOperations({ env, storage, source }) {
  const key = Keypair.fromSecret(env.STELLAR_SECRET_KEY);
  if (key.publicKey() !== ORACLE || !/^(0x)?[a-fA-F0-9]{64}$/.test(env.GENLAYER_PRIVATE_KEY ?? '')) throw Error('Incorrect testnet credentials');
  if (studioDevnet.id !== 61997 || createHash('sha256').update(source).digest('hex') !== PINNED_CODE_SHA256) throw Error('Unexpected contract source or network');
  const privateKey = `0x${env.GENLAYER_PRIVATE_KEY.replace(/^0x/,'')}`;
  const studio = createClient({chain:studioDevnet,endpoint:studioUrl});
  const signer = () => createClient({chain:studioDevnet,endpoint:studioUrl,account:createAccount(privateKey)});
  const server = new rpc.Server(rpcUrl);
  const approved = validateWorkerPolicy(POLICY, CONTRACT);
  const snapshot = async expected => {
    const s = await stellarSnapshot(expected);
    if (s.contract !== CONTRACT || s.oracle !== ORACLE || s.wasmHash !== approved.wasmHash) throw Error('Unexpected sandbox state');
    return s;
  };
  const argumentsFor = (input, current) => prepareCase(input.expected,input.supplierLinks,input.buyerLinks,input.allowedHosts,current);
  return {
    maxDailyDeployments:deploymentLimit(env),
    utcDay:()=>new Date().toISOString().slice(0,10),
    scan: position => scanClaimEvents(server,position,[CONTRACT],ORACLE),
    prepare: async claim => readClaim({...claim,allowedHosts:POLICY.allowedHosts},async()=>snapshot(claim)),
    deploy: async (input,before) => {
      if (await genlayerChainId() !== 61997) throw Error('Wrong GenLayer chain');
      const args=argumentsFor(input,await snapshot(input.expected));
      const c=signer(); const fees=await c.estimateTransactionFees({leaderTimeunitsAllocation:300n,validatorTimeunitsAllocation:300n});
      await before(); return c.deployContract({code:source,args,fees:{distribution:fees.distribution,feeValue:fees.feeValue}});
    },
    deployment: async (input,hash) => {
      const tx=await studio.getTransaction({hash}); if (tx.statusName !== 'FINALIZED') return null;
      const args=argumentsFor(input,await snapshot(input.expected));
      checkCaseDeployment({deployment:tx,decoded:decodeTransaction(tx),deploymentHash:hash,caseAddress:tx.recipient,args,pinnedCodeSha256:PINNED_CODE_SHA256});
      return tx.recipient;
    },
    assess: async (input,before) => {
      if (await genlayerChainId() !== 61997) throw Error('Wrong GenLayer chain');
      const args=argumentsFor(input,await snapshot(input.expected));
      const c=signer(); const tx=await c.getTransaction({hash:input.deploymentHash});
      checkCaseDeployment({deployment:tx,decoded:decodeTransaction(tx),deploymentHash:input.deploymentHash,caseAddress:input.caseAddress,args,pinnedCodeSha256:PINNED_CODE_SHA256});
      if (await c.readContract({address:input.caseAddress,functionName:'get_assessment',args:[],stateStatus:'finalized'}) !== '') throw Error('Case already assessed');
      const fees=await c.estimateTransactionFees({leaderTimeunitsAllocation:300n,validatorTimeunitsAllocation:300n});
      await before(); return c.writeContract({address:input.caseAddress,functionName:'assess',args:[],fees:{distribution:fees.distribution,feeValue:fees.feeValue}});
    },
    observe: observeVerdict,
    relay: input => relayCandidate(input,{
      policy:async()=>POLICY, observe:observeVerdict, oracleAddress:async()=>key.publicKey(),
      reserve:async candidate => storage.transaction(async t => {
        const k=`verdict:${candidate.assessmentHash}`;
        if (await t.get(k)) throw Error('Verdict already reserved');
        await t.put(k,{status:'reserved',candidate});
      }),
      submit:async candidate => {
        const receipt=await submitStellar(candidate,key,server);
        await storage.put(`verdict:${candidate.assessmentHash}`,{status:'confirmed',candidate,transactionHash:receipt.transactionHash});
        return receipt;
      },
    }),
  };
}

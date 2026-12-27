/** Local experimental Stellar-testnet / Studio-dev worker. Not a hosted service. */
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { rpc, Networks, StrKey } from "@stellar/stellar-sdk";
import { createClient } from "genlayer-js";
import { studioDevnet } from "genlayer-js/chains";
import { policy, oracleAddress, reserve, submit } from "./relay-case.mjs";
import { relayCandidate } from "./relay-core.mjs";
import { readClaim } from "./read-claim.mjs";
import { prepareCase } from "./case-input.mjs";
import { deployCase } from "./deploy-case.mjs";
import { assessCase } from "./assess-case.mjs";
import {
  observeVerdict,
  stellarSnapshot,
  decodeTransaction,
  PINNED_CODE_SHA256,
} from "./observe-verdict.mjs";
import { checkCaseDeployment } from "./case-deployment.mjs";
import { EventRpcUnavailable, scanClaimEvents } from "./worker-events.mjs";
import { openWorkerStore } from "./worker-store.mjs";
import { workerTick } from "./worker-tick.mjs";

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const studio = createClient({
  chain: studioDevnet,
  endpoint: "https://studio-dev.genlayer.com/api",
});
const directory = `${homedir()}/.config/fulfill/worker`;
const contract = process.env.FULFILL_WORKER_CONTRACT;
const startLedger = Number(process.env.FULFILL_WORKER_START_LEDGER);
const maxDailyDeployments = Number(process.env.FULFILL_WORKER_DAILY_LIMIT);
const pollMs = Number(process.env.FULFILL_WORKER_POLL_MS || "15000");
const once = process.argv.includes("--once");

function validatePolicy(p, selectedContract) {
  if (
    !StrKey.isValidContract(selectedContract ?? "") ||
    !Array.isArray(p.allowedContracts) ||
    !Array.isArray(p.allowedHosts)
  )
    throw Error("Invalid worker contract or policy");
  const approved = p.allowedContracts.find(
    (x) =>
      x?.address === selectedContract &&
      /^[a-f0-9]{64}$/.test(x.wasmHash ?? ""),
  );
  if (!approved) throw Error("Worker contract is not in the approved policy");
  return approved;
}
function fingerprint(p, selectedContract, oracle, budget) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        selectedContract,
        oracle,
        budget,
        allowedContracts: p.allowedContracts,
        allowedHosts: p.allowedHosts,
      }),
    )
    .digest("hex");
}
async function main() {
  if (
    !Number.isSafeInteger(maxDailyDeployments) ||
    maxDailyDeployments < 1 ||
    maxDailyDeployments > 20 ||
    !Number.isSafeInteger(pollMs) ||
    pollMs < 10000 ||
    pollMs > 60000
  )
    throw Error(
      "Set a daily deployment limit from 1 to 20 and a poll interval from 10000 to 60000 ms",
    );
  const [initialPolicy, oracle, network, health] = await Promise.all([
    policy(),
    oracleAddress(),
    server.getNetwork(),
    server.getHealth(),
  ]);
  const approved = validatePolicy(initialPolicy, contract);
  if (
    !StrKey.isValidEd25519PublicKey(oracle) ||
    network.passphrase !== Networks.TESTNET ||
    studioDevnet.id !== 61997
  )
    throw Error("Unexpected oracle or network");
  const identity = fingerprint(
    initialPolicy,
    contract,
    oracle,
    maxDailyDeployments,
  );
  const store = await openWorkerStore(directory, startLedger, identity);
  if (
    store.state.position.startLedger !== undefined &&
    (store.state.position.startLedger < health.oldestLedger ||
      store.state.position.startLedger > health.latestLedger)
  ) {
    await store.close();
    throw Error("Start ledger is outside available RPC history");
  }
  let stopping = false;
  const stop = () => {
    stopping = true;
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  const approvedSnapshot = async (expected) => {
    const snap = await stellarSnapshot(expected);
    if (
      snap.contract !== contract ||
      snap.oracle !== oracle ||
      snap.wasmHash !== approved.wasmHash
    )
      throw Error("Observed sandbox contract, code or oracle is not approved");
    return snap;
  };
  const d = {
    save: store.save,
    maxDailyDeployments,
    utcDay: () => new Date().toISOString().slice(0, 10),
    scan: (position) => scanClaimEvents(server, position, [contract], oracle),
    prepare: async (claim) => {
      const snap = await approvedSnapshot(claim);
      return readClaim(
        { ...claim, allowedHosts: initialPolicy.allowedHosts },
        async () => snap,
      );
    },
    deploy: async (input, before) => {
      await approvedSnapshot(input.expected);
      return deployCase(input, before);
    },
    deployment: async (input, deploymentHash) => {
      const tx = await studio.getTransaction({ hash: deploymentHash });
      if (tx.statusName !== "FINALIZED") return null;
      const snap = await approvedSnapshot(input.expected);
      const args = prepareCase(
        input.expected,
        input.supplierLinks,
        input.buyerLinks,
        input.allowedHosts,
        snap,
      );
      checkCaseDeployment({
        deployment: tx,
        decoded: decodeTransaction(tx),
        deploymentHash,
        caseAddress: tx.recipient,
        args,
        pinnedCodeSha256: PINNED_CODE_SHA256,
      });
      return tx.recipient;
    },
    assess: assessCase,
    observe: observeVerdict,
    relay: (input) =>
      relayCandidate(input, {
        policy,
        observe: observeVerdict,
        oracleAddress,
        reserve,
        submit,
      }),
  };
  let lastReport = "";
  let lastReportAt = 0;
  try {
    do {
      const currentPolicy = await policy();
      if (
        fingerprint(
          currentPolicy,
          contract,
          await oracleAddress(),
          maxDailyDeployments,
        ) !== identity
      )
        throw Error("Worker policy or identity changed; stop and reconcile");
      let failures;
      try {
        failures = await workerTick(store.state, d);
      } catch (error) {
        if (!(error instanceof EventRpcUnavailable) || once) throw error;
        const report =
          "Stellar event RPC unavailable; no cursor or case state changed. Retrying.";
        if (lastReport !== report || Date.now() - lastReportAt >= 300000) {
          console.error(report);
          lastReport = report;
          lastReportAt = Date.now();
        }
        if (!stopping)
          await new Promise((resolve) => setTimeout(resolve, pollMs));
        continue;
      }
      const counts = {};
      for (const task of Object.values(store.state.tasks))
        counts[task.phase] = (counts[task.phase] || 0) + 1;
      const report = JSON.stringify({
        network: "testnet",
        counts,
        failures: failures.map((x) => ({
          phase: x.phase,
          case: x.key.slice(-12),
          reason: [
            "Claim is still under review",
            "Daily testnet deployment budget exhausted",
            "Submission outcome is unknown; manual reconciliation required",
            "Unverified call finality or execution",
            "Unverified deploy finality or execution",
          ].includes(x.reason)
            ? x.reason
            : "Check case, network and operator policy",
        })),
      });
      if (lastReport !== report || Date.now() - lastReportAt >= 300000) {
        console.log(report);
        lastReport = report;
        lastReportAt = Date.now();
      }
      if (!once && !stopping)
        await new Promise((resolve) => setTimeout(resolve, pollMs));
    } while (!once && !stopping);
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    await store.close();
  }
}
main().catch(() => {
  console.error(
    "Worker stopped. Check testnet connectivity, owner-only state, configured contract, policy, budget and any uncertain submission before restarting.",
  );
  process.exitCode = 1;
});

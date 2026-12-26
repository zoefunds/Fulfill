/** Submit an assessment only after validating a finalized testnet case. */
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { studioDevnet } from "genlayer-js/chains";
import {
  genlayerChainId,
  stellarSnapshot,
  decodeTransaction,
  PINNED_CODE_SHA256,
} from "./observe-verdict.mjs";
import { prepareCase } from "./case-input.mjs";
import { checkCaseDeployment } from "./case-deployment.mjs";
import { signerClient } from "./devnet-signer.mjs";

/** onSubmitting is called immediately before the irreversible SDK call. */
export async function assessCase(
  {
    expected,
    supplierLinks,
    buyerLinks,
    allowedHosts,
    deploymentHash,
    caseAddress,
  },
  onSubmitting = () => {},
) {
  if (
    !/^0x[a-f0-9]{64}$/.test(deploymentHash ?? "") ||
    !/^0x[a-fA-F0-9]{40}$/.test(caseAddress ?? "")
  )
    throw Error("Invalid deployment identifiers");
  const [chain, stellar, source] = await Promise.all([
    genlayerChainId(),
    stellarSnapshot(expected),
    readFile(new URL("./delivery_evidence.py", import.meta.url), "utf8"),
  ]);
  if (
    chain !== 61997 ||
    studioDevnet.id !== 61997 ||
    createHash("sha256").update(source).digest("hex") !== PINNED_CODE_SHA256
  )
    throw Error("Unexpected network or contract source");
  const args = prepareCase(
    expected,
    supplierLinks,
    buyerLinks,
    allowedHosts,
    stellar,
  );
  const client = await signerClient();
  const deployment = await client.getTransaction({ hash: deploymentHash });
  checkCaseDeployment({
    deployment,
    decoded: decodeTransaction(deployment),
    deploymentHash,
    caseAddress,
    args,
    pinnedCodeSha256: PINNED_CODE_SHA256,
  });
  const state = await client.readContract({
    address: caseAddress,
    functionName: "get_assessment",
    args: [],
    stateStatus: "finalized",
  });
  if (state !== "") throw Error("Case has already been assessed");
  const estimate = await client.estimateTransactionFees({
    leaderTimeunitsAllocation: 300n,
    validatorTimeunitsAllocation: 300n,
  });
  await onSubmitting();
  return client.writeContract({
    address: caseAddress,
    functionName: "assess",
    args: [],
    fees: { distribution: estimate.distribution, feeValue: estimate.feeValue },
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  let submissionStarted = false;
  try {
    let input = "";
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 20000) throw Error("Input too large");
    }
    const hash = await assessCase(JSON.parse(input), () => {
      submissionStarted = true;
    });
    console.log(
      JSON.stringify({
        network: "studio-dev",
        assessmentHash: hash,
        note: "Submitted, not necessarily finalized. No Stellar transaction was sent.",
      }),
    );
  } catch {
    console.error(
      submissionStarted
        ? "Assessment submission could not be confirmed. Check case history before retrying; a transaction may have been submitted."
        : "Assessment was not submitted: the case, transaction status, network or key checks did not pass.",
    );
    process.exitCode = 1;
  }
}

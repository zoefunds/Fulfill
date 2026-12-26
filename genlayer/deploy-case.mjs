/** Submit one explicitly requested testnet case. No Stellar payout is made. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { studioDevnet } from "genlayer-js/chains";
import {
  genlayerChainId,
  stellarSnapshot,
  PINNED_CODE_SHA256,
} from "./observe-verdict.mjs";
import { prepareCase } from "./case-input.mjs";
import { signerClient } from "./devnet-signer.mjs";

export async function deployCase(
  { expected, supplierLinks, buyerLinks, allowedHosts },
  onSubmitting = () => {},
) {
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
  const estimate = await client.estimateTransactionFees({
    leaderTimeunitsAllocation: 300n,
    validatorTimeunitsAllocation: 300n,
  });
  await onSubmitting();
  return client.deployContract({
    code: source,
    args,
    fees: { distribution: estimate.distribution, feeValue: estimate.feeValue },
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    let input = "";
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 20000) throw Error("Input too large");
    }
    const hash = await deployCase(JSON.parse(input));
    console.log(
      JSON.stringify({
        network: "studio-dev",
        deploymentHash: hash,
        note: "Submitted, not necessarily finalized. Verify the transaction before assessment.",
      }),
    );
  } catch {
    console.error(
      "Case deployment failed. Check the public inputs, network and local key permissions before retrying; the transaction may have been submitted.",
    );
    process.exitCode = 1;
  }
}

/**
 * Read-only validation of a candidate GenLayer verdict.
 * This function does not submit transactions, authenticate evidence submitters,
 * or establish that the supplied RPC observations are trustworthy.
 */
import { createHash } from "node:crypto";

const fail = (reason) => { throw new Error(reason); };
const eqAddress = (left, right) => typeof left === "string" && typeof right === "string" && left.toLowerCase() === right.toLowerCase();
const hex32 = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const txHash = value => typeof value === "string" && /^0x[a-f0-9]{64}$/.test(value);
const u64 = value => typeof value === "string" && /^(0|[1-9][0-9]*)$/.test(value) && BigInt(value) <= 18446744073709551615n;

export function caseReference({ stellarContract, orderId, sequence, expiry }) {
  if (!/^C[A-Z2-7]{55}$/.test(stellarContract) || !hex32(orderId) || !u64(sequence) || !u64(expiry)) fail("Invalid Stellar case binding");
  return JSON.stringify({ network: "stellar-testnet", contract: stellarContract, order: orderId, sequence, expiry });
}

export function finalizedSuccess(transaction, decoded, type, expectedHash) {
  if (!transaction || transaction.hash?.toLowerCase() !== expectedHash || transaction.statusName !== "FINALIZED" ||
      transaction.lifecycle?.state !== "finalized" || transaction.lifecycle?.outcome !== "accepted" ||
      transaction.txExecutionResultName !== "FINISHED_WITH_RETURN" ||
      transaction.consensus_data?.leader_receipt?.[0]?.execution_result !== "SUCCESS" ||
      transaction.consensus_data?.leader_receipt?.[0]?.result?.status !== "return" ||
      decoded?.type !== type || decoded.leaderOnly !== false || transaction.leader_only === true ||
      (!Number.isSafeInteger(Number(transaction.num_of_initial_validators)) || Number(transaction.num_of_initial_validators) < 3)) fail(`Unverified ${type} finality or execution`);
}

/**
 * The caller must obtain transactions, decoded input and finalized contract state
 * directly from the configured GenLayer SDK/RPC, and Stellar data from testnet.
 * A successful check is only a candidate, never authority to release funds.
 */
export function inspectVerdict({ networkId, expected, stellar, deployment, deployInput, assessment, assessInput, finalizedAssessment, pinnedCodeSha256 }) {
  if (networkId !== 61997) fail("Unexpected GenLayer network");
  const { caseAddress, deployHash, assessmentHash, stellarContract, orderId, deliveryId, sequence, quantity, expiry, oracle } = expected;
  if (!/^0x[a-fA-F0-9]{40}$/.test(caseAddress) || !txHash(deployHash) || !txHash(assessmentHash) ||
      !hex32(deliveryId) || !/^[GC][A-Z2-7]{55}$/.test(oracle) || !u64(quantity) || quantity === "0" || !/^[a-f0-9]{64}$/.test(pinnedCodeSha256)) fail("Invalid candidate identifiers");
  const reference = caseReference({ stellarContract, orderId, sequence, expiry });
  finalizedSuccess(deployment, deployInput, "deploy", deployHash);
  finalizedSuccess(assessment, assessInput, "call", assessmentHash);
  if (!eqAddress(deployment.recipient, caseAddress) || !eqAddress(assessment.recipient, caseAddress)) fail("Wrong case contract");
  if (typeof deployInput.code !== "string" || createHash("sha256").update(deployInput.code).digest("hex") !== pinnedCodeSha256) fail("Unexpected intelligent contract code");
  const constructor = deployInput.constructorArgs;
  if (!(constructor instanceof Map) || constructor.size !== 1 || !constructor.has("args")) fail("Unexpected constructor arguments");
  const args = constructor.get("args");
  if (!Array.isArray(args) || args.length !== 4 || args[0] !== reference || args[1] !== deliveryId || String(args[2]) !== quantity || typeof args[3] !== "string") fail("Case does not match settlement intent");
  let links;
  try { links = JSON.parse(args[3]); } catch { fail("Invalid evidence list"); }
  if (!Array.isArray(links) || links.length < 1 || links.length > 6 || links.some(x => typeof x !== "string" || !x.startsWith("https://")) || new Set(links).size !== links.length) fail("Invalid evidence list");
  if (!(assessInput.callData instanceof Map) || assessInput.callData.size !== 1 || assessInput.callData.get("") !== "assess") fail("Unexpected assessment method");
  let result;
  try { result = JSON.parse(finalizedAssessment); } catch { fail("Invalid finalized verdict"); }
  if (!result || result.verdict !== "SUPPORTED" || !Array.isArray(result.sources) || result.sources.length !== links.length || result.sources.some(x => x !== "fetched")) fail("Verdict does not support settlement");
  if (!stellar || stellar.network !== "testnet" || stellar.contract !== stellarContract || stellar.oracle !== oracle || stellar.status !== "Open" || stellar.nextSequence !== sequence || stellar.expiry !== expiry || !u64(stellar.ledgerTime) || BigInt(stellar.ledgerTime) >= BigInt(expiry) || !u64(stellar.remainingQuantity) || BigInt(quantity) > BigInt(stellar.remainingQuantity)) fail("Stellar order changed or is not eligible");
  return { caseAddress, assessmentHash, stellarContract, orderId, deliveryId, sequence, quantity, expiry };
}

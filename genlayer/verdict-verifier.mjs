/**
 * Read-only validation of a candidate GenLayer verdict.
 * This function does not submit transactions, authenticate evidence submitters,
 * or establish that the supplied RPC observations are trustworthy.
 */
import { createHash } from "node:crypto";
import { evidenceDigest, mergeEvidence } from "./evidence-manifest.mjs";

const fail = (reason) => { throw new Error(reason); };
const eqAddress = (left, right) => typeof left === "string" && typeof right === "string" && left.toLowerCase() === right.toLowerCase();
const hex32 = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const txHash = value => typeof value === "string" && /^0x[a-f0-9]{64}$/.test(value);
const u64 = value => typeof value === "string" && /^(0|[1-9][0-9]*)$/.test(value) && BigInt(value) <= 18446744073709551615n;

export function caseReference(expected, supplierLinks, buyerLinks) {
  const { stellarContract, orderId, sequence, expiry, reviewEnds, minReviewSeconds, supplierEvidence, buyerEvidence } = expected;
  if (!/^C[A-Z2-7]{55}$/.test(stellarContract) || !hex32(orderId) || !u64(sequence) || !u64(expiry) || !u64(reviewEnds) || !u64(minReviewSeconds) || BigInt(minReviewSeconds) < 60n || !hex32(supplierEvidence) || (buyerEvidence !== null && !hex32(buyerEvidence))) fail("Invalid Stellar case binding");
  const links = mergeEvidence(supplierLinks, buyerLinks);
  const binding = createHash("sha256").update(JSON.stringify({ network: "stellar-testnet", contract: stellarContract, order: orderId, sequence, expiry, reviewEnds, minReviewSeconds, supplierEvidence, buyerEvidence })).digest("hex");
  const reference = JSON.stringify({ order: orderId, binding, supplier: supplierLinks.map(link => links.indexOf(link)), buyer: buyerLinks.map(link => links.indexOf(link)) });
  if (reference.length > 256) fail("Case reference exceeds contract limit");
  return reference;
}

/** Match both parties' committed manifests after the review window closes. */
export function checkEvidenceCommitments(expected, stellar, supplierLinks, buyerLinks) {
  const links = mergeEvidence(supplierLinks, buyerLinks);
  if (evidenceDigest(supplierLinks) !== expected.supplierEvidence ||
      (expected.buyerEvidence === null ? buyerLinks.length !== 0 : buyerLinks.length === 0 || evidenceDigest(buyerLinks) !== expected.buyerEvidence)) fail("Evidence does not match the parties' commitments");
  const claim = stellar?.claim;
  const manifest = links => JSON.stringify({version: 1, links});
  if (!claim || claim.supplierManifest !== manifest(supplierLinks) || claim.buyerManifest !== (buyerLinks.length ? manifest(buyerLinks) : null)) fail("Evidence manifests are unavailable or differ from the on-chain records");
  if (!claim || stellar.minReviewSeconds !== expected.minReviewSeconds || claim.sequence !== expected.sequence || claim.quantity !== expected.quantity || claim.reviewEnds !== expected.reviewEnds || claim.supplierEvidence !== expected.supplierEvidence || claim.buyerEvidence !== expected.buyerEvidence || !u64(stellar.ledgerTime) || BigInt(stellar.ledgerTime) < BigInt(expected.reviewEnds)) fail("Claim is unavailable, changed or still under review");
  return links;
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
export function inspectVerdict({ networkId, expected, stellar, supplierLinks, buyerLinks, deployment, deployInput, assessment, assessInput, finalizedAssessment, pinnedCodeSha256 }) {
  if (networkId !== 61997) fail("Unexpected GenLayer network");
  const { caseAddress, deployHash, assessmentHash, stellarContract, orderId, deliveryId, sequence, quantity, expiry, oracle } = expected;
  if (!/^0x[a-fA-F0-9]{40}$/.test(caseAddress) || !txHash(deployHash) || !txHash(assessmentHash) ||
      !hex32(deliveryId) || !/^[GC][A-Z2-7]{55}$/.test(oracle) || !u64(quantity) || quantity === "0" || !/^[a-f0-9]{64}$/.test(pinnedCodeSha256)) fail("Invalid candidate identifiers");
  const reference = caseReference(expected, supplierLinks, buyerLinks);
  const committedLinks = checkEvidenceCommitments(expected, stellar, supplierLinks, buyerLinks);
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
  if (!Array.isArray(links) || JSON.stringify(links) !== JSON.stringify(committedLinks) || links.some(x => typeof x !== "string" || !x.startsWith("https://"))) fail("Evidence list does not match committed manifests");
  if (!(assessInput.callData instanceof Map) || assessInput.callData.size !== 1 || assessInput.callData.get("") !== "assess") fail("Unexpected assessment method");
  let result;
  try { result = JSON.parse(finalizedAssessment); } catch { fail("Invalid finalized verdict"); }
  if (!result || result.verdict !== "SUPPORTED" || !Array.isArray(result.sources) || result.sources.length !== links.length || result.sources.some(x => x !== "fetched")) fail("Verdict does not support settlement");
  if (!stellar || stellar.network !== "testnet" || stellar.contract !== stellarContract || stellar.oracle !== oracle || stellar.status !== "Open" || stellar.nextSequence !== sequence || stellar.expiry !== expiry || !u64(stellar.ledgerTime) || BigInt(stellar.ledgerTime) >= BigInt(expiry) || !u64(stellar.remainingQuantity) || BigInt(quantity) > BigInt(stellar.remainingQuantity)) fail("Stellar order changed or is not eligible");
  if (!hex32(stellar.wasmHash)) fail("Stellar contract code is unavailable");
  return { caseAddress, assessmentHash, stellarContract, stellarWasmHash: stellar.wasmHash, orderId, deliveryId, sequence, quantity, expiry };
}

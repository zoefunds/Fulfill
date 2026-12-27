/** The hosted relayer's report is informational; the Stellar contract remains authoritative. */
export type RelayerProgress = {
  found: boolean;
  phase?: string;
  caseAddress?: string;
  assessmentHash?: string;
  transactionHash?: string;
  worker?: { paused: boolean; lastCheckAt: number | null; stale: boolean; needsAttention: boolean };
};
const allowed = new Set([
  "queued",
  "prepared",
  "deploying",
  "deployment_submitted",
  "deployed",
  "assessing",
  "assessment_submitted",
  "ready_to_relay",
  "relaying",
  "settled",
  "no_payment",
]);
export async function readRelayerProgress(
  order: string,
  delivery: string,
): Promise<RelayerProgress> {
  const raw = import.meta.env.VITE_RELAYER_STATUS_URL;
  if (!raw) throw Error("Hosted progress is not configured.");
  const base = new URL(raw);
  if (
    base.protocol !== "https:" ||
    !base.hostname.endsWith(".workers.dev") ||
    base.username ||
    base.password ||
    base.port ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  )
    throw Error("Hosted progress is not configured safely.");
  if (!/^[a-f0-9]{64}$/.test(order) || !/^[a-f0-9]{64}$/.test(delivery))
    throw Error("Invalid claim identifiers.");
  const url = new URL("/claim", base);
  url.searchParams.set("order", order);
  url.searchParams.set("delivery", delivery);
  const response = await fetch(url, {
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Hosted progress is unavailable.");
  const value: unknown = await response.json();
  if (
    !value ||
    typeof value !== "object" ||
    !("found" in value) ||
    typeof value.found !== "boolean"
  )
    throw Error("Unexpected hosted progress response.");
  const v = value as Record<string, unknown>;
  const w = v.worker as Record<string, unknown> | undefined;
  const worker = w && typeof w === "object" && typeof w.paused === "boolean" &&
    typeof w.stale === "boolean" && typeof w.needsAttention === "boolean" &&
    (w.lastCheckAt === null || (typeof w.lastCheckAt === "number" && Number.isSafeInteger(w.lastCheckAt) && w.lastCheckAt > 0))
    ? { paused: w.paused, lastCheckAt: w.lastCheckAt as number | null, stale: w.stale, needsAttention: w.needsAttention }
    : undefined;
  if (!value.found) return { found: false, ...(worker ? { worker } : {}) };
  if (typeof v.phase !== "string" || !allowed.has(v.phase))
    throw Error("Unexpected hosted progress response.");
  return {
    found: true,
    ...(worker ? { worker } : {}),
    phase: v.phase,
    ...(typeof v.caseAddress === "string" &&
    /^0x[a-f0-9]{40}$/i.test(v.caseAddress)
      ? { caseAddress: v.caseAddress }
      : {}),
    ...(typeof v.assessmentHash === "string" &&
    /^0x[a-f0-9]{64}$/i.test(v.assessmentHash)
      ? { assessmentHash: v.assessmentHash }
      : {}),
    ...(typeof v.transactionHash === "string" &&
    /^[a-f0-9]{64}$/i.test(v.transactionHash)
      ? { transactionHash: v.transactionHash }
      : {}),
  };
}
export const relayerPhase: Record<string, string> = {
  queued: "Queued for review",
  prepared: "Evidence prepared",
  deploying: "Submitting GenLayer case",
  deployment_submitted: "Waiting for case finality",
  deployed: "Case deployed",
  assessing: "Submitting assessment",
  assessment_submitted: "Waiting for assessment finality",
  ready_to_relay: "Verdict being checked",
  relaying: "Payment submission being checked",
  settled: "Relayer reports a payment",
  no_payment: "Relayer did not release a payment",
};

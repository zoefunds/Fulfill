import { advanceTask } from "./worker-core.mjs";

/** Atomically checkpoint a scanned page before processing queued claims. */
export async function workerTick(state, d) {
  const page = await d.scan(state.position);
  if (
    !page ||
    typeof page.cursor !== "string" ||
    !page.cursor ||
    !Number.isSafeInteger(page.lastLedger) ||
    !Array.isArray(page.claims)
  )
    throw Error("Invalid event page");
  const additions = [];
  for (const claim of page.claims) {
    const key = `${claim.stellarContract}:${claim.orderId}:${claim.deliveryId}`;
    if (!state.tasks[key] && !additions.some(([existing]) => existing === key))
      additions.push([key, claim]);
  }
  if (Object.keys(state.tasks).length + additions.length > 1000)
    throw Error("Worker task limit reached; operator review required");
  for (const [key, claim] of additions)
    state.tasks[key] = { phase: "queued", claim };
  state.position = { cursor: page.cursor, lastLedger: page.lastLedger };
  await d.save(state);
  const active = Object.keys(state.tasks).filter(
    (key) => !["settled", "no_payment"].includes(state.tasks[key].phase),
  );
  if (!active.length) return [];
  const maxTasks = d.maxTasks ?? 10;
  if (!Number.isSafeInteger(maxTasks) || maxTasks < 1 || maxTasks > 10)
    throw Error("Invalid worker batch limit");
  const offset = (state.nextTaskIndex ?? 0) % active.length;
  const selected = Array.from(
    { length: Math.min(active.length, maxTasks) },
    (_, i) => active[(offset + i) % active.length],
  );
  state.nextTaskIndex = (offset + selected.length) % active.length;
  await d.save(state);
  const failures = [];
  for (const key of selected) {
    try {
      await advanceTask(state, key, d);
    } catch (e) {
      failures.push({
        key,
        phase: state.tasks[key].phase,
        reason: e instanceof Error ? e.message : "Unknown worker error",
      });
    }
  }
  return failures;
}

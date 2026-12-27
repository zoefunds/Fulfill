import { workerTick } from "../worker-tick.mjs";

const maxStateBytes = 1_000_000;
/** A persisted in-flight marker prevents automatic duplicate execution after a crash. */
export async function runDurableTick(storage, dependencies) {
  const state = await storage.transaction(async (tx) => {
    if (await tx.get("paused")) throw Error("Worker is paused");
    if (await tx.get("inflight")) throw Error("Previous worker invocation requires reconciliation");
    const current = await tx.get("state");
    if (!current || current.version !== 1 || !current.position || !current.tasks) throw Error("Worker has not been initialized");
    await tx.put("inflight", { startedAt: Date.now() });
    return current;
  });
  const save = async (next) => {
    if (new TextEncoder().encode(JSON.stringify(next)).byteLength > maxStateBytes) throw Error("Durable worker state is full; operator review required");
    await storage.put("state", next);
  };
  try {
    return await workerTick(state, { ...dependencies, save, maxTasks: 1 });
  } finally {
    await storage.delete("inflight");
  }
}

/** Only clear an abandoned invocation after the alarm's maximum lifetime and a safety margin. */
export async function recoverAbandonedInvocation(storage, now = Date.now()) {
  return storage.transaction(async tx => {
    const marker = await tx.get('inflight');
    const state = await tx.get('state');
    if (!marker || !Number.isSafeInteger(marker.startedAt) || now - marker.startedAt < 20 * 60 * 1000 || !state || !state.tasks || Object.values(state.tasks).some(task => !['queued','prepared','deployment_submitted','deployed','assessment_submitted','ready_to_relay','settled','no_payment'].includes(task.phase))) throw Error('Invocation is not safely recoverable');
    await tx.put('paused',true);
    await tx.delete('inflight');
    return { paused:true, recovered:true };
  });
}

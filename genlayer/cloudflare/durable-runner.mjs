import { workerTick } from "../worker-tick.mjs";

const maxStateBytes = 1_000_000;
/** A persisted in-flight marker prevents automatic duplicate execution after a crash. */
export async function runDurableTick(storage, dependencies) {
  const state = await storage.transaction(async (tx) => {
    if (await tx.get("paused")) throw Error("Worker is paused");
    if (await tx.get("inflight")) throw Error("Previous worker invocation requires reconciliation");
    const current = await tx.get("state");
    if (!current || current.version !== 1 || !current.position || !current.tasks) throw Error("Worker has not been initialized");
    if (dependencies.policyFingerprint && current.policyFingerprint !== dependencies.policyFingerprint) throw Error("Worker policy requires reconciliation");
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

/** Change only the pinned policy fingerprint after an idle, fully reconciled pause. */
export async function migratePolicyFingerprint(storage, previous, next) {
  return storage.transaction(async tx => {
    const current = await tx.get('state');
    if (!await tx.get('paused') || await tx.get('inflight') || !current ||
        current.policyFingerprint !== previous || !current.tasks ||
        Object.values(current.tasks).some(t => !['queued','settled','no_payment'].includes(t?.phase)))
      throw Error('Policy migration requires a paused, reconciled worker');
    const journal = await tx.list({prefix:'verdict:',limit:1000});
    if (journal.size >= 1000 || [...journal.values()].some(entry => entry?.status !== 'confirmed'))
      throw Error('Policy migration requires reconciled reservations');
    current.policyFingerprint = next;
    await tx.put('state',current);
    return {migrated:true,paused:true};
  });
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

const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const phases = new Set(['queued','prepared','deploying','deployment_submitted','deployed','assessing','assessment_submitted','ready_to_relay','relaying','settled','no_payment']);
/** Public identifiers and progress only; never expose manifests, keys or journals. */
export function publicClaim(state, contract, order, delivery) {
  if (!hex(order) || !hex(delivery)) throw Error('Invalid claim identifiers');
  const task=state?.tasks?.[`${contract}:${order}:${delivery}`];
  if (!task || !phases.has(task.phase)) return {found:false};
  const result={found:true,phase:task.phase};
  if (/^0x[a-fA-F0-9]{40}$/.test(task.caseAddress ?? '')) result.caseAddress=task.caseAddress;
  if (/^0x[a-f0-9]{64}$/.test(task.assessmentHash ?? '')) result.assessmentHash=task.assessmentHash;
  if (/^[a-f0-9]{64}$/.test(task.transactionHash ?? '')) result.transactionHash=task.transactionHash;
  return result;
}

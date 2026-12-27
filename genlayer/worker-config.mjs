import { createHash } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";

export function validateWorkerPolicy(policy, selectedContract) {
  if (
    !StrKey.isValidContract(selectedContract ?? "") ||
    !Array.isArray(policy?.allowedContracts) ||
    !Array.isArray(policy?.allowedHosts)
  )
    throw Error("Invalid worker contract or policy");
  const approved = policy.allowedContracts.find(
    (item) =>
      item?.address === selectedContract &&
      /^[a-f0-9]{64}$/.test(item.wasmHash ?? ""),
  );
  if (!approved) throw Error("Worker contract is not in the approved policy");
  return approved;
}

export function workerFingerprint(policy, selectedContract, oracle, budget) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        selectedContract,
        oracle,
        budget,
        allowedContracts: policy.allowedContracts,
        allowedHosts: policy.allowedHosts,
      }),
    )
    .digest("hex");
}

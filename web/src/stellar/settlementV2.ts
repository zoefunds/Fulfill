import { Networks, StrKey, xdr } from "@stellar/stellar-sdk";
import { signTestnetTransaction } from "./client";
import { Client, Errors } from "../v2-bindings";
import { networkCheck, RPC, TOKEN } from "./client";

// Intentionally no legacy fallback: the two versions have different authority.
export const V2_CONTRACT =
  import.meta.env.VITE_SETTLEMENT_V2_CONTRACT_ID ||
  "CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT";
export function settlementV2Client(
  publicKey?: string,
  contractId = V2_CONTRACT,
) {
  if (!StrKey.isValidContract(contractId)) {
    throw new Error(
      "Settlement v2 is not configured with a deployed testnet contract.",
    );
  }
  const client = new Client({
    contractId,
    rpcUrl: RPC,
    networkPassphrase: Networks.TESTNET,
    publicKey,
    signTransaction: signTestnetTransaction,
  });
  // SDK 17 derives error messages from spec docs, which can be empty.
  // Preserve numeric codes and names; enrich display metadata only.
  const cases = client.spec.errorCases();
  client.spec.errorCases = () =>
    cases.map(
      (entry) =>
        new xdr.ScSpecUdtErrorEnumCaseV0({
          ...entry,
          doc:
            entry.doc.toString() ||
            Errors[entry.value as keyof typeof Errors]?.message ||
            entry.name.toString(),
        }),
    );
  return client;
}
export async function verifySettlementV2(contractId = V2_CONTRACT) {
  await networkCheck();
  const contract = settlementV2Client(undefined, contractId);
  if ((await contract.schema_version()).result !== 2) {
    throw new Error(
      "Settlement contract does not support the required checklist schema.",
    );
  }
  if ((await contract.token()).result !== TOKEN) {
    throw new Error(
      "Settlement v2 does not use the configured testnet USDC asset.",
    );
  }
  return contract;
}

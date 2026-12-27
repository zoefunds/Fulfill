import { Networks, StrKey } from "@stellar/stellar-sdk";
import { signTransaction } from "@stellar/varial-sdk";
import { Client } from "../v2-bindings";
import { networkCheck, RPC, TOKEN } from "./client";

// Intentionally no legacy fallback: the two versions have different authority.
export const V2_CONTRACT = import.meta.env.VITE_SETTLEMENT_V2_CONTRACT_ID || "";
export function settlementV2Client(publicKey?: string, contractId = V2_CONTRACT) {
  if (!StrKey.isValidContract(contractId)) {
    throw new Error("Settlement v2 is not configured with a deployed testnet contract.");
  }
  return new Client({
    contractId,
    rpcUrl: RPC,
    networkPassphrase: Networks.TESTNET,
    publicKey,
    signTransaction,
  });
}
export async function verifySettlementV2(contractId = V2_CONTRACT) {
  await networkCheck();
  const contract = settlementV2Client(undefined, contractId);
  if ((await contract.schema_version()).result !== 2) {
    throw new Error("Settlement contract does not support the required checklist schema.");
  }
  if ((await contract.token()).result !== TOKEN) {
    throw new Error("Settlement v2 does not use the configured testnet USDC asset.");
  }
  return contract;
}

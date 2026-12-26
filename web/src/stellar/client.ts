import { Asset, Networks, rpc } from "@stellar/stellar-sdk";
import {
  getNetworkDetails,
  requestAccess,
  signTransaction,
} from "@stellar/varial-sdk";
import { Client } from "../bindings/src/client";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import type { Result } from "@stellar/stellar-sdk/contract";
import type { Order } from "../bindings/src/types";

export const RPC = "https://soroban-testnet.stellar.org";
export const CONTRACT =
  import.meta.env.VITE_CONTRACT_ID ||
  "CBNT5PMKH7BBWENZXE6SJPUAKSQQAAGMSNT4NQQERQH4YFLQEZIZZDJU";
export const TOKEN =
  import.meta.env.VITE_TOKEN_ID ||
  "CDTNOGY25O3MGOZIBSPCSVEDAXA5MCRGFWHRZARJZHZYO6YIOAQX5ZUH";
export const ISSUER =
  import.meta.env.VITE_ASSET_ISSUER ||
  "GC7IOCBH2YQJFDEZDA3NINSWOXDXCC3KXMT7BGYI45TVX62FTLK67KP7";
export const ASSET_CODE = import.meta.env.VITE_ASSET_CODE || "FULUSD";
export const DEMO_ORDER =
  "b1b95d4bf93b3acceb915060a0cea5441919cb9bc10cdfe005ed798b9916ead1";
export const DEMO_REFUND =
  "b70886a086f20ad455ee927e6a0b6fddb864971da575d7fd5a57f48768eb27bf";
export const server = new rpc.Server(RPC);
export async function networkCheck() {
  if (new Asset(ASSET_CODE, ISSUER).contractId(Networks.TESTNET) !== TOKEN)
    throw new Error(
      "Configured test asset code and issuer do not match the token contract.",
    );
  const n = await server.getNetwork();
  if (n.passphrase !== Networks.TESTNET)
    throw new Error("RPC is not on Stellar testnet.");
}
export function client(publicKey?: string) {
  return new Client({
    contractId: CONTRACT,
    rpcUrl: RPC,
    networkPassphrase: Networks.TESTNET,
    publicKey,
    signTransaction,
  });
}
export async function connectWallet() {
  const result = await requestAccess();
  if (result.error || !result.address)
    throw new Error(
      result.error?.message ||
        "Wallet connection was cancelled or unavailable.",
    );
  await checkWalletNetwork();
  return result.address;
}
export async function checkWalletNetwork() {
  await networkCheck();
  const details = await getNetworkDetails();
  if (details.error) throw new Error(details.error.message);
  if (details.networkPassphrase !== Networks.TESTNET)
    throw new Error("Switch your wallet to Stellar testnet before signing.");
}
export type Pending = {
  hash: string;
  orderId: string;
  kind: string;
  deliveryId?: string;
};
export const pendingKey = "fulfill.pending.v1";
export function pending(): Pending | null {
  try {
    return JSON.parse(
      localStorage.getItem(pendingKey) || "null",
    ) as Pending | null;
  } catch {
    return null;
  }
}
export async function submit(
  tx: AssembledTransaction<Result<Order, Error>>,
  intent: Omit<Pending, "hash">,
) {
  if (pending())
    throw new Error(
      "A previous transaction has an unknown status. Check it before submitting another.",
    );
  await checkWalletNetwork();
  await tx.sign();
  if (!tx.signed)
    throw new Error("Wallet did not return a signed transaction.");
  const hash = Array.from(tx.signed.hash(), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  localStorage.setItem(pendingKey, JSON.stringify({ ...intent, hash }));
  try {
    const sent = await tx.send();
    sent.result.unwrap();
    localStorage.removeItem(pendingKey);
    return hash;
  } catch (error) {
    // Keep the hash until RPC confirms a terminal result; never blindly retry.
    throw new Error(
      `Transaction ${hash} may still be pending. Check its status before retrying. ${error instanceof Error ? error.message : ""}`,
    );
  }
}
export async function checkPending() {
  const p = pending();
  if (!p) return null;
  await networkCheck();
  const result = await server.getTransaction(p.hash);
  if (result.status === "SUCCESS" || result.status === "FAILED")
    localStorage.removeItem(pendingKey);
  return { ...p, status: result.status };
}

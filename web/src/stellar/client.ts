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
const HORIZON = "https://horizon-testnet.stellar.org";
export const CONTRACT =
  import.meta.env.VITE_CONTRACT_ID ||
  "CD2NBDIA3QRU3TE6ET33YALSMO3T3HNBQUSNX2FUEPQ6YWHNQZ45D3VX";
export const TOKEN =
  import.meta.env.VITE_TOKEN_ID ||
  "CDTNOGY25O3MGOZIBSPCSVEDAXA5MCRGFWHRZARJZHZYO6YIOAQX5ZUH";
export const ISSUER =
  import.meta.env.VITE_ASSET_ISSUER ||
  "GC7IOCBH2YQJFDEZDA3NINSWOXDXCC3KXMT7BGYI45TVX62FTLK67KP7";
export const ASSET_CODE = import.meta.env.VITE_ASSET_CODE || "FULUSD";
export const DEMO_ORDER =
  "69aad16017165c1eeb108f82e4308c777d60c35c94cf8b7ae914a7526400f919";
export const DEMO_REFUND =
  "44906bcb14a88b28ae1fa5c0959a8bb1bc0c2b36b1ed8e86a0e50be183275ba7";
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
  sequence?: string;
};
export const pendingKey = "fulfill.pending.v1";
function notifyPendingChange() {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("fulfill:pending"));
}
export function pending(): Pending | null {
  try {
    return JSON.parse(
      localStorage.getItem(pendingKey) || "null",
    ) as Pending | null;
  } catch {
    return null;
  }
}
let signingInThisTab = false;
export async function submit(
  tx: AssembledTransaction<Result<Order, Error>>,
  intent: Omit<Pending, "hash">,
) {
  if (signingInThisTab)
    throw new Error("Another transaction is already being signed in this tab.");
  signingInThisTab = true;
  try {
    // Web Locks coordinate cooperating tabs on this origin before either can
    // save its signed hash. The contract still enforces its own invariants.
    if (typeof navigator !== "undefined" && navigator.locks) {
      return await navigator.locks.request(
        "fulfill.transaction.v1",
        { ifAvailable: true },
        async (lock) => {
          if (!lock)
            throw new Error(
              "Another Fulfill tab is signing or sending a transaction. Wait for it to finish.",
            );
          return submitLocked(tx, intent);
        },
      );
    }
    return await submitLocked(tx, intent);
  } finally {
    signingInThisTab = false;
  }
}
async function submitLocked(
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
  if (!tx.built)
    throw new Error(
      "The prepared transaction is unavailable for verification.",
    );
  const hash = Array.from(tx.signed.hash(), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const preparedHash = Array.from(tx.built.hash(), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== preparedHash)
    throw new Error(
      "The wallet returned a different transaction. Nothing was submitted.",
    );
  localStorage.setItem(pendingKey, JSON.stringify({ ...intent, hash }));
  // The storage event only fires in other tabs. Notify this tab immediately so
  // its global recovery banner appears while send() is still in flight.
  notifyPendingChange();
  try {
    const sent = await tx.send();
    sent.result.unwrap();
    if (pending()?.hash === hash) {
      localStorage.removeItem(pendingKey);
      notifyPendingChange();
    }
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
  let status: "SUCCESS" | "FAILED" | "NOT_FOUND" = result.status;
  let source = "Stellar RPC";
  if (status === "NOT_FOUND" && /^[0-9a-f]{64}$/i.test(p.hash)) {
    // RPC retains a limited transaction history. Horizon may retain a terminal
    // result longer; a missing or unverifiable response remains unknown.
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const options: RequestInit = {
          signal: controller.signal,
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
        };
        const root = await fetch(`${HORIZON}/`, options);
        if (
          !root.ok ||
          (await root.json()).network_passphrase !== Networks.TESTNET
        )
          throw new Error("Horizon testnet network check failed");
        const response = await fetch(
          `${HORIZON}/transactions/${p.hash}`,
          options,
        );
        if (response.ok) {
          const record: unknown = await response.json();
          if (
            typeof record === "object" &&
            record !== null &&
            "hash" in record &&
            "successful" in record &&
            typeof record.hash === "string" &&
            record.hash.toLowerCase() === p.hash.toLowerCase() &&
            typeof record.successful === "boolean"
          ) {
            status = record.successful ? "SUCCESS" : "FAILED";
            source = "Stellar Horizon";
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Never clear an uncertain transaction based on an unavailable source.
    }
  }
  if (
    (status === "SUCCESS" || status === "FAILED") &&
    pending()?.hash === p.hash
  ) {
    localStorage.removeItem(pendingKey);
    notifyPendingChange();
  }
  return { ...p, status, source };
}

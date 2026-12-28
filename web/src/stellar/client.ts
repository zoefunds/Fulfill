import { Asset, Networks, rpc, Horizon, BASE_FEE, Operation, TransactionBuilder, StrKey } from "@stellar/stellar-sdk";
import {
  getAddress,
  getNetworkDetails,
  isAllowed,
  requestAccess,
  signTransaction,
} from "@stellar/varial-sdk";
import { Client } from "../bindings/src/client";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import type { Result } from "@stellar/stellar-sdk/contract";
import { withReadTimeout } from "../domain/readTimeout";

export const RPC = "https://soroban-testnet.stellar.org";
const HORIZON = "https://horizon-testnet.stellar.org";
export const CONTRACT =
  import.meta.env.VITE_CONTRACT_ID ||
  "CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL";
export const TOKEN =
  import.meta.env.VITE_TOKEN_ID ||
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const ISSUER =
  import.meta.env.VITE_ASSET_ISSUER ||
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const ASSET_CODE = import.meta.env.VITE_ASSET_CODE || "USDC";
export const DEMO_ORDER =
  "4ee3cdd73b90a653f5a8cd313eae9574a1f93b3f0723e0c5b63a280d91479697";
export const DEMO_REFUND =
  "3dcbbabf2f7cdb5c11d7ca156e66b852256bdc37689e7c7584ef73d74c06330e";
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
export function client(publicKey?: string, contractId = CONTRACT) {
  return new Client({
    contractId,
    rpcUrl: RPC,
    networkPassphrase: Networks.TESTNET,
    publicKey,
    signTransaction: signTestnetTransaction,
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
/** Silently restore only a wallet that has already authorized this origin. */
export async function restoreWallet(): Promise<string> {
  const allowed = await isAllowed();
  if (allowed.error || !allowed.isAllowed) return "";
  const account = await getAddress();
  if (account.error || !StrKey.isValidEd25519PublicKey(account.address)) return "";
  await checkWalletNetwork();
  return account.address;
}
export async function checkWalletNetwork() {
  await networkCheck();
  const details = await getNetworkDetails();
  if (details.error) throw new Error(details.error.message);
  if (details.networkPassphrase !== Networks.TESTNET)
    throw new Error("Switch your wallet to Stellar testnet before signing.");
}
/** Bind every extension signature to the reviewed source account and network. */
export const signTestnetTransaction: typeof signTransaction = async (envelope, options) => {
  if (options?.networkPassphrase !== Networks.TESTNET)
    throw new Error("Only Stellar testnet transactions may be signed.");
  const prepared = TransactionBuilder.fromXDR(envelope, Networks.TESTNET);
  if (!("source" in prepared) || !StrKey.isValidEd25519PublicKey(prepared.source))
    throw new Error("Expected a standard transaction from the connected account.");
  const expected = prepared.source;
  if (options?.address && options.address !== expected)
    throw new Error("The requested signer does not match the transaction source.");
  await checkWalletNetwork();
  const current = await getAddress();
  if (current.error || current.address !== expected)
    throw new Error("Your wallet account changed. Reconnect and review the action again.");
  const result = await signTransaction(envelope, { networkPassphrase: Networks.TESTNET, address: expected });
  if (result.error) return result;
  if (result.signerAddress !== expected || !result.signedTxXdr)
    throw new Error("The wallet did not sign for the reviewed account. Nothing was submitted.");
  const returned = TransactionBuilder.fromXDR(result.signedTxXdr, Networks.TESTNET);
  const expectedHash = prepared.hash();
  const returnedHash = returned.hash();
  if (expectedHash.length !== returnedHash.length || !expectedHash.every((byte, i) => byte === returnedHash[i]))
    throw new Error("The wallet returned a different transaction. Nothing was submitted.");
  return result;
};
export type Pending = {
  hash: string;
  orderId: string;
  kind: string;
  deliveryId?: string;
  sequence?: string;
  contractId?: string;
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
// A timed-out submission can still be accepted later. The signed hash stays
// in local storage until a separate status check confirms a terminal result.
async function waitForSubmission<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Submission response timed out.")), 30000);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
export async function submit<T, E extends { message: string }>(
  tx: AssembledTransaction<Result<T, E>>,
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
async function submitLocked<T, E extends { message: string }>(
  tx: AssembledTransaction<Result<T, E>>,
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
    const sent = await waitForSubmission(tx.send());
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
  const result = await withReadTimeout((async () => {
    await networkCheck();
    return server.getTransaction(p.hash);
  })());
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


const horizon = new Horizon.Server(HORIZON);
const TESTNET_USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");

/** Public account activity; limited to the ten latest Horizon transactions. */
export async function testnetAccountActivity(address: string): Promise<Array<{ hash: string; successful: boolean; createdAt: string }>> {
  if (!StrKey.isValidEd25519PublicKey(address)) throw new Error("Invalid Stellar account.");
  const root = await fetch(`${HORIZON}/`, { credentials: "omit", cache: "no-store" });
  if (!root.ok || (await root.json()).network_passphrase !== Networks.TESTNET) throw new Error("Horizon is not on Stellar testnet.");
  const response = await fetch(`${HORIZON}/accounts/${encodeURIComponent(address)}/transactions?limit=10&order=desc`, { credentials: "omit", cache: "no-store" });
  if (!response.ok) throw new Error("Recent account activity is unavailable.");
  const body = await response.json();
  if (!Array.isArray(body?._embedded?.records)) throw new Error("Unexpected account activity response.");
  return body._embedded.records.flatMap((record: unknown) => {
    if (!record || typeof record !== "object") return [];
    const item = record as Record<string, unknown>;
    if (typeof item.hash !== "string" || !/^[a-f0-9]{64}$/i.test(item.hash) || typeof item.successful !== "boolean" || typeof item.created_at !== "string") return [];
    return [{ hash: item.hash, successful: item.successful, createdAt: item.created_at }];
  });
}

/** Read public testnet account state; a missing account is not an error. */
export async function testnetFunds(address: string) {
  if (!StrKey.isValidEd25519PublicKey(address)) throw new Error("Enter a valid Stellar account address.");
  const root = await fetch(`${HORIZON}/`, { credentials: "omit", cache: "no-store" });
  if (!root.ok || (await root.json()).network_passphrase !== Networks.TESTNET) throw new Error("Horizon is not on Stellar testnet.");
  const response = await fetch(`${HORIZON}/accounts/${encodeURIComponent(address)}`, { credentials: "omit", cache: "no-store" });
  if (response.status === 404) return { active: false, xlm: "0", usdc: null as string | null, assets: [] as Array<{ name: string; balance: string; issuer?: string; authorized?: boolean }> };
  if (!response.ok) throw new Error("Could not read testnet account. Try again.");
  const account = await response.json();
  const balances = Array.isArray(account.balances) ? account.balances : [];
  const native = balances.find((balance: { asset_type?: string }) => balance.asset_type === "native");
  const usdc = balances.find((balance: { asset_code?: string; asset_issuer?: string }) => balance.asset_code === "USDC" && balance.asset_issuer === TESTNET_USDC.getIssuer());
  const assets: Array<{ name: string; balance: string; issuer?: string; authorized?: boolean }> = balances.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const entry = item as Record<string, unknown>;
    if (typeof entry.balance !== "string") return [];
    if (entry.asset_type === "native") return [{ name: "XLM", balance: entry.balance }];
    if (typeof entry.asset_code === "string" && typeof entry.asset_issuer === "string") return [{ name: entry.asset_code, balance: entry.balance, issuer: entry.asset_issuer, ...(typeof entry.is_authorized === "boolean" ? { authorized: entry.is_authorized } : {}) }];
    if (entry.asset_type === "liquidity_pool_shares" && typeof entry.liquidity_pool_id === "string") return [{ name: `Liquidity pool ${entry.liquidity_pool_id}`, balance: entry.balance }];
    return [];
  });
  return { active: true, xlm: String(native?.balance ?? "0"), usdc: usdc ? String(usdc.balance) : null, assets };
}

/** Friendbot sends only testnet XLM; USDC comes separately from Circle. */
export async function fundTestnetXlm(address: string) {
  if (!StrKey.isValidEd25519PublicKey(address)) throw new Error("Enter a valid Stellar account address.");
  const response = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(address)}`, { credentials: "omit", cache: "no-store" });
  if (!response.ok) throw new Error("Friendbot could not fund this account. It may already be funded or rate-limited; check the account and try later.");
}

/** Sign a testnet USDC trustline with the connected wallet. */
export async function addUsdcTrustline(address: string) {
  if (signingInThisTab) throw new Error("Another transaction is already being signed in this tab.");
  signingInThisTab = true;
  try {
    const run = async () => {
      if (pending()) throw new Error("A previous transaction has an unknown status. Check it before submitting another.");
      await checkWalletNetwork();
      const account = await horizon.loadAccount(address);
      const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
        .addOperation(Operation.changeTrust({ asset: TESTNET_USDC }))
        .setTimeout(180)
        .build();
      const signed = await signTestnetTransaction(tx.toXDR(), { address, networkPassphrase: Networks.TESTNET });
      if (signed.error || !signed.signedTxXdr || signed.signerAddress !== address) throw new Error(signed.error?.message || "The connected wallet did not sign for this account.");
      const returned = TransactionBuilder.fromXDR(signed.signedTxXdr, Networks.TESTNET);
      const toHex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
      const hash = toHex(tx.hash());
      if (toHex(returned.hash()) !== hash) throw new Error("The wallet returned a different transaction. Nothing was submitted.");
      localStorage.setItem(pendingKey, JSON.stringify({ hash, orderId: "", kind: "usdc-trustline" }));
      notifyPendingChange();
      try {
        await waitForSubmission(horizon.submitTransaction(returned));
        if (pending()?.hash === hash) { localStorage.removeItem(pendingKey); notifyPendingChange(); }
        return hash;
      } catch {
        throw new Error(`Trustline transaction ${hash} may still be pending. Check its status before retrying.`);
      }
    };
    if (typeof navigator !== "undefined" && navigator.locks) return await navigator.locks.request("fulfill.transaction.v1", { ifAvailable: true }, async lock => {
      if (!lock) throw new Error("Another Fulfill tab is signing or sending a transaction.");
      return run();
    });
    return await run();
  } finally { signingInThisTab = false; }
}

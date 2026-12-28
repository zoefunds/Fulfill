import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Networks, Horizon, Account, TransactionBuilder, Operation, BASE_FEE } from "@stellar/stellar-sdk";
import { getAddress, getNetworkDetails, isAllowed, signTransaction } from "@stellar/varial-sdk";
import { signTestnetTransaction, checkPending, pending, restoreWallet, server, submit, testnetAccountActivity, testnetFunds, fundTestnetXlm, addUsdcTrustline } from "./client";

vi.mock("@stellar/varial-sdk", () => ({
  getNetworkDetails: vi.fn(),
  getAddress: vi.fn(),
  isAllowed: vi.fn(),
  requestAccess: vi.fn(),
  signTransaction: vi.fn(),
}));
const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  },
  configurable: true,
});
const intent = {
  orderId: "ab".repeat(32),
  kind: "accept",
  deliveryId: "cd".repeat(32),
};
beforeEach(() => {
  store.clear();
  vi.mocked(getAddress).mockResolvedValue({ address: "GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF" });
  vi.restoreAllMocks();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
  vi.mocked(getNetworkDetails).mockResolvedValue({
    network: "TESTNET",
    networkUrl: "",
    networkPassphrase: Networks.TESTNET,
  });
  vi.spyOn(server, "getNetwork").mockResolvedValue({
    passphrase: Networks.TESTNET,
    protocolVersion: "30",
    friendbotUrl: "",
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("transaction recovery", () => {
  it("restores only a previously authorized wallet on testnet", async () => {
    vi.mocked(isAllowed).mockResolvedValue({ isAllowed: true });
    vi.mocked(getAddress).mockResolvedValue({ address: "GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF" });
    expect(await restoreWallet()).toBe("GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF");
    vi.mocked(isAllowed).mockResolvedValue({ isAllowed: false });
    expect(await restoreWallet()).toBe("");
    vi.mocked(isAllowed).mockResolvedValue({ isAllowed: true });
    vi.mocked(getNetworkDetails).mockResolvedValue({ network: "PUBLIC", networkUrl: "", networkPassphrase: Networks.PUBLIC });
    await expect(restoreWallet()).rejects.toThrow(/Switch your wallet/);
  });
  it("does not record a pending transaction when the wallet rejects signing", async () => {
    const tx = { sign: vi.fn().mockRejectedValue(new Error("User rejected")) };
    await expect(submit(tx as never, intent)).rejects.toThrow("User rejected");
    expect(pending()).toBeNull();
  });
  it("retains the hash after an uncertain submission and refuses a second write", async () => {
    const tx = {
      sign: vi.fn().mockResolvedValue(undefined),
      built: { hash: () => new Uint8Array(32).fill(7) },
      signed: { hash: () => new Uint8Array(32).fill(7) },
      send: vi.fn().mockRejectedValue(new Error("timeout")),
    };
    await expect(submit(tx as never, intent)).rejects.toThrow(
      "may still be pending",
    );
    expect(pending()?.hash).toBe("07".repeat(32));
    await expect(submit(tx as never, intent)).rejects.toThrow(
      "previous transaction",
    );
    vi.spyOn(server, "getTransaction").mockResolvedValue({
      status: "NOT_FOUND",
      latestLedger: 1,
      oldestLedger: 1,
      latestLedgerCloseTime: "0",
      oldestLedgerCloseTime: "0",
    } as never);
    expect((await checkPending())?.status).toBe("NOT_FOUND");
    expect(pending()).not.toBeNull();
  });
  it("releases a stalled submission while retaining the hash until verified", async () => {
    vi.useFakeTimers();
    let finish!: (value: unknown) => void;
    const tx = {
      sign: vi.fn().mockResolvedValue(undefined),
      built: { hash: () => new Uint8Array(32).fill(7) },
      signed: { hash: () => new Uint8Array(32).fill(7) },
      send: vi.fn().mockReturnValue(new Promise((resolve) => { finish = resolve; })),
    };
    try {
      const result = submit(tx as never, intent);
      const assertion = expect(result).rejects.toThrow(/may still be pending/);
      await vi.advanceTimersByTimeAsync(30000);
      await assertion;
      expect(pending()?.hash).toBe("07".repeat(32));
      await expect(submit(tx as never, intent)).rejects.toThrow(/previous transaction/);
      finish({ result: { unwrap: () => undefined } });
      await Promise.resolve();
      expect(pending()?.hash).toBe("07".repeat(32));
      vi.spyOn(server, "getTransaction").mockResolvedValue({ status: "SUCCESS" } as never);
      expect((await checkPending())?.status).toBe("SUCCESS");
      expect(pending()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it("keeps the pending hash when a status lookup stalls", async () => {
    store.set("fulfill.pending.v1", JSON.stringify({ ...intent, hash: "03".repeat(32) }));
    vi.spyOn(server, "getTransaction").mockReturnValue(new Promise(() => {}));
    vi.useFakeTimers();
    try {
      const result = checkPending();
      const assertion = expect(result).rejects.toThrow(/timed out/);
      await vi.advanceTimersByTimeAsync(15000);
      await assertion;
      expect(pending()?.hash).toBe("03".repeat(32));
    } finally {
      vi.useRealTimers();
    }
  });
  it("refuses a wrong wallet network before signing", async () => {
    vi.mocked(getNetworkDetails).mockResolvedValue({
      network: "PUBLIC",
      networkUrl: "",
      networkPassphrase: Networks.PUBLIC,
    });
    const tx = { sign: vi.fn() };
    await expect(submit(tx as never, intent)).rejects.toThrow(
      "Switch your wallet",
    );
    expect(tx.sign).not.toHaveBeenCalled();
  });
  it("notifies the current tab when pending state is created and cleared", async () => {
    const events = new EventTarget();
    vi.stubGlobal("window", events);
    const seen: Array<string | null> = [];
    events.addEventListener("fulfill:pending", () =>
      seen.push(pending()?.hash ?? null),
    );
    const tx = {
      sign: vi.fn().mockResolvedValue(undefined),
      built: { hash: () => new Uint8Array(32).fill(8) },
      signed: { hash: () => new Uint8Array(32).fill(8) },
      send: vi.fn().mockResolvedValue({ result: { unwrap: () => undefined } }),
    };
    try {
      await submit(tx as never, intent);
      expect(seen).toEqual(["08".repeat(32), null]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("rejects a second signing attempt while the first is in progress", async () => {
    let release!: () => void;
    const signing = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tx = {
      sign: vi.fn().mockReturnValue(signing),
      built: { hash: () => new Uint8Array(32).fill(9) },
      signed: { hash: () => new Uint8Array(32).fill(9) },
      send: vi.fn().mockResolvedValue({ result: { unwrap: () => undefined } }),
    };
    const first = submit(tx as never, intent);
    await expect(submit(tx as never, intent)).rejects.toThrow(
      "already being signed",
    );
    release();
    await first;
    expect(tx.sign).toHaveBeenCalledTimes(1);
    expect(tx.send).toHaveBeenCalledTimes(1);
  });
  it("does not sign when another tab holds the transaction lock", async () => {
    vi.stubGlobal("navigator", {
      locks: {
        request: vi.fn(async (_name, _options, callback) => callback(null)),
      },
    });
    const tx = { sign: vi.fn() };
    try {
      await expect(submit(tx as never, intent)).rejects.toThrow(
        "Another Fulfill tab",
      );
      expect(tx.sign).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("refuses a wallet-modified transaction before sending", async () => {
    const tx = {
      sign: vi.fn().mockResolvedValue(undefined),
      built: { hash: () => new Uint8Array(32).fill(1) },
      signed: { hash: () => new Uint8Array(32).fill(2) },
      send: vi.fn(),
    };
    await expect(submit(tx as never, intent)).rejects.toThrow(
      "different transaction",
    );
    expect(tx.send).not.toHaveBeenCalled();
    expect(pending()).toBeNull();
  });
  it("does not clear a newer pending transaction when an older status request returns", async () => {
    store.set(
      "fulfill.pending.v1",
      JSON.stringify({ ...intent, hash: "01".repeat(32) }),
    );
    vi.spyOn(server, "getTransaction").mockImplementation(async () => {
      store.set(
        "fulfill.pending.v1",
        JSON.stringify({ ...intent, hash: "02".repeat(32) }),
      );
      return { status: "SUCCESS" } as never;
    });
    expect((await checkPending())?.status).toBe("SUCCESS");
    expect(pending()?.hash).toBe("02".repeat(32));
  });
  it("does not clear a newer pending transaction when an older send finishes", async () => {
    const tx = {
      sign: vi.fn().mockResolvedValue(undefined),
      built: { hash: () => new Uint8Array(32).fill(1) },
      signed: { hash: () => new Uint8Array(32).fill(1) },
      send: vi.fn().mockImplementation(async () => {
        store.set(
          "fulfill.pending.v1",
          JSON.stringify({ ...intent, hash: "02".repeat(32) }),
        );
        return { result: { unwrap: () => undefined } };
      }),
    };
    await expect(submit(tx as never, intent)).resolves.toBe("01".repeat(32));
    expect(pending()?.hash).toBe("02".repeat(32));
  });
  it("uses a matching terminal Horizon record when RPC history has expired", async () => {
    const hash = "03".repeat(32);
    store.set("fulfill.pending.v1", JSON.stringify({ ...intent, hash }));
    vi.spyOn(server, "getTransaction").mockResolvedValue({
      status: "NOT_FOUND",
    } as never);
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ network_passphrase: Networks.TESTNET }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ hash, successful: true }),
      } as Response);
    expect(await checkPending()).toMatchObject({
      status: "SUCCESS",
      source: "Stellar Horizon",
    });
    expect(pending()).toBeNull();
  });
  it("recovers a failed transaction from a matching Horizon record", async () => {
    const hash = "05".repeat(32);
    store.set("fulfill.pending.v1", JSON.stringify({ ...intent, hash }));
    vi.spyOn(server, "getTransaction").mockResolvedValue({
      status: "NOT_FOUND",
    } as never);
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ network_passphrase: Networks.TESTNET }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ hash, successful: false }),
      } as Response);
    expect(await checkPending()).toMatchObject({
      status: "FAILED",
      source: "Stellar Horizon",
    });
    expect(pending()).toBeNull();
  });
  it("keeps an unknown hash when Horizon is on the wrong network or returns a different hash", async () => {
    const hash = "03".repeat(32);
    store.set("fulfill.pending.v1", JSON.stringify({ ...intent, hash }));
    vi.spyOn(server, "getTransaction").mockResolvedValue({
      status: "NOT_FOUND",
    } as never);
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ network_passphrase: Networks.PUBLIC }),
    } as Response);
    expect((await checkPending())?.status).toBe("NOT_FOUND");
    expect(pending()?.hash).toBe(hash);
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ network_passphrase: Networks.TESTNET }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ hash: "04".repeat(32), successful: false }),
      } as Response);
    expect((await checkPending())?.status).toBe("NOT_FOUND");
    expect(pending()?.hash).toBe(hash);
  });
});


describe("testnet funding onboarding", () => {
  const account = "GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF";
  it("shows only well-formed public transactions from testnet Horizon", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => ({ network_passphrase: Networks.TESTNET }) } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ _embedded: { records: [
        { hash: "ab".repeat(32), successful: true, created_at: "2026-12-27T00:00:00Z" },
        { hash: "invalid", successful: true, created_at: "x" },
      ] } }) } as Response);
    expect(await testnetAccountActivity(account)).toEqual([{ hash: "ab".repeat(32), successful: true, createdAt: "2026-12-27T00:00:00Z" }]);
  });
  it("recognizes the Circle issuer and ignores assets with the same code from another issuer", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({network_passphrase: Networks.TESTNET})})
      .mockResolvedValueOnce({ok: true, json: async () => ({balances: [
        {asset_type: "native", balance: "5.0000000"},
        {asset_code: "USDC", asset_issuer: "untrusted", balance: "999"},
        {asset_code: "USDC", asset_issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", balance: "12.0000000"},
      ]})}));
    const result = await testnetFunds(account);
    expect(result).toMatchObject({active: true, xlm: "5.0000000", usdc: "12.0000000"});
    expect(result.assets).toEqual([
      { name: "XLM", balance: "5.0000000" },
      { name: "USDC", balance: "999", issuer: "untrusted" },
      { name: "USDC", balance: "12.0000000", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" },
    ]);
  });
  it("refuses a Horizon endpoint reporting the wrong network", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ok: true, json: async () => ({network_passphrase: Networks.PUBLIC})}));
    await expect(testnetFunds(account)).rejects.toThrow("not on Stellar testnet");
  });
  it("rejects a wallet response that changes the prepared trustline transaction", async () => {
    vi.spyOn(Horizon.Server.prototype, "loadAccount").mockResolvedValue(new Account(account, "1") as never);
    const changed = new TransactionBuilder(new Account(account, "1"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.bumpSequence({ bumpTo: "100" })).setTimeout(180).build();
    vi.mocked(signTransaction).mockResolvedValue({ signedTxXdr: changed.toXDR(), signerAddress: account });
    const send = vi.spyOn(Horizon.Server.prototype, "submitTransaction");
    await expect(addUsdcTrustline(account)).rejects.toThrow("different transaction");
    expect(send).not.toHaveBeenCalled();
    expect(pending()).toBeNull();
  });
  it("records an uncertain trustline submission for recovery", async () => {
    vi.spyOn(Horizon.Server.prototype, "loadAccount").mockResolvedValue(new Account(account, "1") as never);
    vi.mocked(signTransaction).mockImplementation(async (xdr) => ({ signedTxXdr: xdr, signerAddress: account }));
    vi.spyOn(Horizon.Server.prototype, "submitTransaction").mockRejectedValue(new Error("network unavailable"));
    await expect(addUsdcTrustline(account)).rejects.toThrow("may still be pending");
    expect(pending()?.kind).toBe("usdc-trustline");
    expect(pending()?.hash).toMatch(/^[a-f0-9]{64}$/);
  });
  it("does not call Friendbot for malformed addresses", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(fundTestnetXlm("not-an-address")).rejects.toThrow("valid Stellar account");
    expect(request).not.toHaveBeenCalled();
  });
});


describe("reviewed wallet identity", () => {
  const address = "GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF";
  const envelope = () => new TransactionBuilder(new Account(address, "1"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET }).addOperation(Operation.bumpSequence({ bumpTo: "2" })).setTimeout(180).build().toXDR();
  it("refuses an account switch before opening a signing prompt", async () => {
    vi.mocked(getAddress).mockResolvedValue({ address: "GA4B4MIYIDM3D5YYM2O3JHJGKLF32Y6BM7DHOOGRGWAJ4VYGB7QIFBZY" });
    vi.mocked(signTransaction).mockClear();
    await expect(signTestnetTransaction(envelope(), { networkPassphrase: Networks.TESTNET })).rejects.toThrow("account changed");
    expect(signTransaction).not.toHaveBeenCalled();
  });
  it("rejects a different signer returned by the wallet", async () => {
    vi.mocked(signTransaction).mockImplementation(async xdr => ({ signedTxXdr: xdr, signerAddress: "GA4B4MIYIDM3D5YYM2O3JHJGKLF32Y6BM7DHOOGRGWAJ4VYGB7QIFBZY" }));
    await expect(signTestnetTransaction(envelope(), { networkPassphrase: Networks.TESTNET })).rejects.toThrow("reviewed account");
  });
  it("pins the signer and prevents wallet-side submission", async () => {
    const xdr = envelope();
    vi.mocked(signTransaction).mockResolvedValue({ signedTxXdr: xdr, signerAddress: address });
    await signTestnetTransaction(xdr, { networkPassphrase: Networks.TESTNET });
    expect(signTransaction).toHaveBeenLastCalledWith(xdr, { networkPassphrase: Networks.TESTNET, address });
  });
});

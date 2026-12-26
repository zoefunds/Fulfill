import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Networks } from "@stellar/stellar-sdk";
import { getNetworkDetails } from "@stellar/varial-sdk";
import { checkPending, pending, server, submit } from "./client";

vi.mock("@stellar/varial-sdk", () => ({
  getNetworkDetails: vi.fn(),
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

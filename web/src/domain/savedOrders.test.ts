// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readSavedOrders, saveVerifiedOrders } from "./savedOrders";
const wallet = "wallet-a";
const contract = "known-contract";
const id = "ab".repeat(32);
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
});
describe("saved order references", () => {
  it("keeps per-wallet references and deduplicates repeated saves", () => {
    saveVerifiedOrders(
      wallet,
      [
        { id, contract },
        { id, contract },
      ],
      [contract],
    );
    expect(readSavedOrders(wallet, [contract])).toEqual([{ id, contract }]);
    expect(readSavedOrders("wallet-b", [contract])).toEqual([]);
    expect(readSavedOrders(wallet, ["different"])).toEqual([]);
  });
  it("ignores malformed or unapproved references", () => {
    localStorage.setItem(
      "fulfill.profile.orders.v1." + wallet,
      JSON.stringify([
        { id: "bad", contract },
        { id, contract: "other" },
        null,
      ]),
    );
    expect(readSavedOrders(wallet, [contract])).toEqual([]);
    localStorage.setItem("fulfill.profile.orders.v1." + wallet, "{");
    expect(readSavedOrders(wallet, [contract])).toEqual([]);
  });
});

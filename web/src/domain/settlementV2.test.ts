import { describe, expect, it } from "vitest";
import type { Batch } from "../v2-bindings";
import {
  checklist,
  replacement,
  splitAmount,
  supplierBasisPoints,
} from "./settlementV2";
const batch: Batch = {
  delivery_id: new Uint8Array(32),
  revision: 1n,
  label: "Test cartons",
  sent: 100n,
  paid: 0n,
  pending: 100n,
  disputed: 0n,
  refunded: 0n,
  resolved: 0n,
  inspection_end: 100n,
  resolution_end: 200n,
  reason: 0,
  supplier_award: 0n,
  buyer_award: 0n,
  damaged: 0n,
  missing: 0n,
  awaiting: 100n,
  replacement_pending: 0n,
  replacement_reference: "",
};
describe("signed receipt calculations", () => {
  it("pays only the 80 usable units and then the 20 confirmed replacements", () => {
    const first = checklist(
      batch,
      { usable: "80", damaged: "20", missing: "0", awaiting: "0" },
      1,
      10000000n,
    );
    expect(first.payout).toBe(800000000n);
    const second = replacement(
      {
        ...batch,
        paid: 80n,
        pending: 20n,
        damaged: 20n,
        awaiting: 0n,
        replacement_pending: 20n,
      },
      "20",
      "0",
      10000000n,
    );
    expect(second.payout).toBe(200000000n);
  });
  it("does not repay previously paid units", () => {
    expect(
      checklist(
        { ...batch, paid: 80n, pending: 20n },
        { usable: "80", damaged: "20", missing: "0", awaiting: "0" },
        1,
        10n,
      ).payout,
    ).toBe(0n);
  });
  it("rejects inconsistent quantities, missing reasons, and paid-unit regression", () => {
    expect(() =>
      checklist(
        batch,
        { usable: "80", damaged: "21", missing: "0", awaiting: "0" },
        1,
        10n,
      ),
    ).toThrow();
    expect(() =>
      checklist(
        batch,
        { usable: "80", damaged: "20", missing: "0", awaiting: "0" },
        0,
        10n,
      ),
    ).toThrow();
    expect(() =>
      checklist(
        { ...batch, paid: 90n },
        { usable: "80", damaged: "20", missing: "0", awaiting: "0" },
        1,
        10n,
      ),
    ).toThrow();
  });
  it("requires supplier declaration and limits replacement acceptance", () => {
    expect(() =>
      replacement({ ...batch, damaged: 20n }, "20", "0", 10n),
    ).toThrow();
    expect(() =>
      replacement(
        { ...batch, damaged: 20n, replacement_pending: 10n },
        "20",
        "0",
        10n,
      ),
    ).toThrow();
  });
  it("conserves atomic units for all whole-percent fallback shares", () => {
    for (let bps = 0; bps <= 10000; bps += 100) {
      const s = splitAmount(10000001n, bps);
      expect(s.supplier + s.buyer).toBe(10000001n);
    }
  });
  it("parses percentages exactly and rejects scientific notation", () => {
    expect(supplierBasisPoints("25.05")).toBe(2505);
    expect(() => supplierBasisPoints("1e2")).toThrow();
    expect(() => supplierBasisPoints("100.01")).toThrow();
  });
});

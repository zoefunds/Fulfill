import { describe, it, expect } from "vitest";
import {
  units,
  validateReceipt,
  statement,
  statementCsv,
  statementJson,
} from "./reconciliation";
import type { Batch } from "../ledger-bindings";
import type { Order } from "../bindings/src/types";
const b = {
  index: 0,
  revision: 2,
  label: '=HYPERLINK("evil")',
  sent: 100n,
  received: 70n,
  damaged: 10n,
  missing: 5n,
  awaiting: 15n,
  paid: 70n,
  reason: 4,
  response: 0,
  expected_at: 1000n,
  updated_at: 10n,
  author: "supplier",
  action: 1,
  delivery: undefined,
} satisfies Batch;
const o = {
  buyer: "buyer",
  supplier: "supplier",
  quantity_total: 100n,
  quantity_accepted: 70n,
  unit_price: 100000n,
  deposited: 10000000n,
  released: 7000000n,
  refunded: 0n,
  expiry: 1000n,
  next_sequence: 1n,
  status: { tag: "Open" },
} as Order;
describe("reconciliation statements and quantities", () => {
  it("rejects fractional, negative and overflowing units", () => {
    for (const v of ["1.2", "-1", "1e3", "18446744073709551616"])
      expect(() => units(v)).toThrow();
    expect(units("18446744073709551615")).toBe(18446744073709551615n);
  });
  it("conserves categories and refuses to reclassify paid goods", () => {
    expect(validateReceipt(b, ["70", "10", "5", "15"], 4).received).toBe(70n);
    expect(() => validateReceipt(b, ["60", "20", "5", "15"], 4)).toThrow(
      /paid/,
    );
    expect(() => validateReceipt(b, ["70", "20", "5", "15"], 4)).toThrow(
      /total/,
    );
    expect(() => validateReceipt(b, ["70", "10", "5", "15"], 0)).toThrow(
      /reason/,
    );
  });
  it("exports exact amounts, all batches, unmatched acceptance and safe spreadsheet text", () => {
    const s = statement("order", "core", "ledger", o, [b], "now");
    const csv = statementCsv(s);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"Locked (atomic)","3000000"');
    expect(JSON.parse(statementJson(s)).order.unit_price).toBe("100000");
    expect(s.acceptedOutsideLedger).toBe(0n);
  });
});

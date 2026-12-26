import { describe, expect, it } from "vitest";
import { expiredAtLedger } from "./ledger";

describe("ledger expiry boundary", () => {
  it("changes at expiry, not before it", () => {
    expect(expiredAtLedger(100n, "99")).toBe(false);
    expect(expiredAtLedger(100n, "100")).toBe(true);
    expect(expiredAtLedger(100n, "101")).toBe(true);
  });
  it("rejects missing or malformed ledger time", () => {
    for (const value of ["", "-1", "1.5", "not a time"]) {
      expect(() => expiredAtLedger(100n, value)).toThrow();
    }
  });
});

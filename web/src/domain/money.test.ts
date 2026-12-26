import { describe, expect, it } from "vitest";
import { formatAmount, hexToBytes, parseAmount } from "./money";

describe("atomic test asset amounts", () => {
  it("parses and formats exactly without floating point", () => {
    expect(parseAmount("10.0000001")).toBe(100000001n);
    expect(formatAmount(7000000000n)).toBe("700.00");
    expect(formatAmount(parseAmount("123456789.0000001"))).toBe(
      "123,456,789.0000001",
    );
  });
  it("rejects invalid or overprecise decimals", () => {
    for (const value of ["-1", "1.00000001", "1e3", ".", ""])
      expect(() => parseAmount(value)).toThrow();
  });
  it("validates 32-byte hexadecimal IDs", () => {
    expect(hexToBytes("ab".repeat(32))).toHaveLength(32);
    expect(() => hexToBytes("ab".repeat(31))).toThrow();
    expect(() => hexToBytes("gg".repeat(32))).toThrow();
  });
});

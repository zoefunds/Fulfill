import { describe, expect, it } from "vitest";
import { checkOrderAccounting } from "./accounting.mjs";

const partial = {
  quantity_total: 100n,
  quantity_accepted: 70n,
  unit_price: 10n,
  deposited: 1000n,
  released: 700n,
  refunded: 0n,
  status: ["Open"],
};

describe("independent order accounting", () => {
  it("accepts a funded partial order and a valid refund", () => {
    expect(checkOrderAccounting(partial, 300n)).toBe(300n);
    expect(
      checkOrderAccounting(
        { ...partial, status: ["Refunded"], refunded: 300n },
        0n,
      ),
    ).toBe(0n);
  });
  it("rejects inconsistent deposit, quantities, balance and statuses", () => {
    for (const order of [
      { ...partial, deposited: 999n },
      { ...partial, quantity_accepted: 101n, released: 1010n },
      { ...partial, status: ["Completed"] },
      { ...partial, status: ["Refunded"] },
      { ...partial, status: ["Unknown"] },
    ])
      expect(() => checkOrderAccounting(order, 1000n)).toThrow();
    expect(() => checkOrderAccounting(partial, 299n)).toThrow();
  });
});

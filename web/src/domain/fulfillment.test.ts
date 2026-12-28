import { expect, it } from "vitest";
import type { Batch, Order } from "../v2-bindings";
import { fulfillmentSummary } from "./fulfillment";
const order = (quantity: bigint, unshipped: bigint, batches = 1) => ({ terms: { quantity }, unshipped, batches }) as Order;
const batch = (overrides: Partial<Batch>) => ({ sent: 0n, paid: 0n, refunded: 0n, resolved: 0n, disputed: 0n, pending: 0n, ...overrides }) as Batch;
it("partitions mixed deliveries without counting disputed condition quantities twice", () => {
  const result = fulfillmentSummary(order(100n, 10n), [batch({ sent: 80n, paid: 40n, refunded: 5n, resolved: 10n, disputed: 15n, pending: 10n, damaged: 15n })]);
  expect(result?.segments.map(s => s.quantity)).toEqual([40n, 15n, 10n, 15n, 10n, 10n]);
  expect(result?.segments.reduce((n,s)=>n+s.percent,0)).toBe(100);
});
it("includes fully refunded unshipped orders without inventing a delivery", () => {
  expect(fulfillmentSummary(order(3n, 0n, 0), [])?.segments.find(s=>s.key==='refunded')?.quantity).toBe(3n);
});
it("does not describe an arbitrated split as accepted goods", () => {
  const result = fulfillmentSummary(order(1n,0n),[batch({sent:1n,resolved:1n})]);
  expect(result?.segments.find(s=>s.key==='paid')?.quantity).toBe(0n);
  expect(result?.segments.find(s=>s.key==='resolved')?.percent).toBe(100);
});
it("preserves large exact counts and declines inconsistent or incomplete snapshots", () => {
  const large=18446744073709551615n;
  expect(fulfillmentSummary(order(large,large,0),[])?.segments[5].quantity).toBe(large);
  expect(fulfillmentSummary(order(100n,0n),[batch({sent:100n,paid:101n})])).toBeNull();
  expect(fulfillmentSummary(order(100n,0n),[])).toBeNull();
});

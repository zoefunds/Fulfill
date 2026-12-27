import { expect, it } from "vitest";
import type { Batch, Order } from "../v2-bindings";
import { orderStatement, statementCsv } from "./orderStatement";
const order: Order = {
  agreed: true,
  batches: 1,
  revision: 4n,
  unshipped: 0n,
  deposited: 90071992547409930n,
  released: 7500n,
  refunded: 22503n,
  terms: {
    buyer: "buyer",
    supplier: "supplier",
    arbitrator: "arbitrator",
    quantity: 3n,
    unit_price: 10001n,
    accept_by: 100n,
    ship_by: 200n,
    inspection_seconds: 10n,
    arbitration_seconds: 10n,
    fallback_supplier_bps: 2500,
  },
};
const batch: Batch = {
  awaiting: 0n,
  buyer_award: 22503n,
  damaged: 0n,
  delivery_id: new Uint8Array(32).fill(255),
  disputed: 0n,
  inspection_end: 210n,
  label: '=HYPERLINK("url")',
  missing: 0n,
  paid: 0n,
  pending: 0n,
  reason: 5,
  refunded: 0n,
  replacement_pending: 0n,
  replacement_reference: "  @formula\nsecond line",
  resolution_end: 220n,
  resolved: 3n,
  revision: 3n,
  sent: 3n,
  supplier_award: 7500n,
};
it("exports exact atomic amounts, fixed IDs, full terms and snapshot scope", () => {
  const snapshot = orderStatement("contract", "order-id", order, [batch], 230n);
  const csv = statementCsv(snapshot);
  expect(csv).toContain('"order","deposited","90071992547409930"');
  expect(csv).toContain('"order","terms.fallback_supplier_bps","2500"');
  expect(csv).toContain('"delivery 1","supplier_award","7500"');
  expect(csv).toContain('"delivery 1","buyer_award","22503"');
  expect(snapshot.deliveries[0].delivery_id).toBe("ff".repeat(32));
  expect(snapshot.scope).toContain("Current snapshot");
  expect(snapshot.ledgerTime).toBe("230");
});
it("escapes spreadsheet formulas, quotes and multiline references", () => {
  const csv = statementCsv(
    orderStatement("contract", "id", order, [batch], 230n),
  );
  expect(csv).toContain('"delivery 1","label","\'=HYPERLINK(""url"")"');
  expect(csv).toContain(
    '"delivery 1","replacement_reference","\'  @formula\nsecond line"',
  );
});
it("preserves order totals and terms when nothing has shipped", () => {
  const csv = statementCsv(
    orderStatement("contract", "id", { ...order, batches: 0 }, [], 230n),
  );
  expect(csv).toContain('"order","terms.buyer","buyer"');
  expect(csv).not.toContain('"delivery 1"');
});

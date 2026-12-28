import type { Batch, Order } from "../v2-bindings";

export function fulfillmentSummary(order: Order, batches: Batch[]) {
  const total = order.terms.quantity;
  if (total <= 0n || batches.length !== order.batches) return null;
  const sum = (field: "sent" | "paid" | "refunded" | "resolved" | "disputed" | "pending") =>
    batches.reduce((n, batch) => n + batch[field], 0n);
  // Unshipped refunds have no batch. Awards close units without declaring them
  // accepted, and disputed units retain condition counts, so neither is paid twice here.
  const unshippedRefunds = total - order.unshipped - sum("sent");
  const segments = [
    { key: "paid", label: "Accepted and paid", quantity: sum("paid") },
    { key: "refunded", label: "Refunded", quantity: sum("refunded") + unshippedRefunds },
    { key: "resolved", label: "Closed by award", quantity: sum("resolved") },
    { key: "disputed", label: "In dispute", quantity: sum("disputed") },
    { key: "pending", label: "Unresolved delivery", quantity: sum("pending") },
    { key: "unshipped", label: "Not yet shipped", quantity: order.unshipped },
  ];
  if (unshippedRefunds < 0n || segments.some(s => s.quantity < 0n) ||
      segments.reduce((n, s) => n + s.quantity, 0n) !== total) return null;
  return { total, segments: segments.map(s => ({ ...s,
    // Only this bounded display ratio becomes a Number. Counts stay exact bigint.
    percent: Number(s.quantity * 10000n / total) / 100,
  })) };
}

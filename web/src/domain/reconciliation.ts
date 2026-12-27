import type { Batch } from "../ledger-bindings";
import type { Order } from "../bindings/src/types";
export const reasons = [
  "No discrepancy reported",
  "Damaged goods",
  "Short shipment",
  "Delivery delayed",
  "Multiple discrepancies",
];
export const responses = [
  "No supplier response",
  "Replacement planned",
  "Missing units being investigated",
  "Revised delivery date",
  "Agreement needed",
];
export const actions = [
  "Supplier recorded batch",
  "Buyer reconciled receipt",
  "Supplier responded",
  "Buyer released payment",
];
export function units(value: string): bigint {
  if (!/^(0|[1-9][0-9]*)$/.test(value))
    throw Error("Use whole, nonnegative unit quantities.");
  const n = BigInt(value);
  if (n > 18446744073709551615n) throw Error("Quantity is too large.");
  return n;
}
export function validateReceipt(
  batch: Batch,
  values: string[],
  reason: number,
) {
  const [received, damaged, missing, awaiting] = values.map(units);
  if (received + damaged + missing + awaiting !== batch.sent)
    throw Error(`The four categories must total ${batch.sent} units.`);
  if (received < batch.paid)
    throw Error("Already-paid units cannot be reclassified.");
  if ((damaged > 0n || missing > 0n) && reason === 0)
    throw Error("Choose a reason for the discrepancy.");
  return { received, damaged, missing, awaiting, reason };
}
export function statement(
  orderId: string,
  contract: string,
  ledger: string,
  order: Order,
  batches: Batch[],
  checkedAt: string,
) {
  return {
    format: "fulfill-reconciliation-v1",
    network: "Stellar testnet",
    orderId,
    settlementContract: contract,
    ledgerContract: ledger,
    checkedAt,
    notice:
      "Public wallet-authored declarations, not proof of physical delivery. Test USDC has no real-world value. Reads are not an atomic ledger snapshot. Direct settlements are listed separately. This is not an invoice.",
    order,
    unallocated:
      order.quantity_total - batches.reduce((n, b) => n + b.sent, 0n),
    batchPaid: batches.reduce((n, b) => n + b.paid, 0n),
    acceptedOutsideLedger:
      order.quantity_accepted - batches.reduce((n, b) => n + b.paid, 0n),
    batches,
  };
}
// Prevent spreadsheet formula execution, including labels supplied by a wallet.
function cell(value: unknown) {
  let text = String(value);
  if (/^[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function statementCsv(data: ReturnType<typeof statement>) {
  const rows: unknown[][] = [
    ["Fulfill reconciliation statement", "Stellar testnet"],
    ["Order ID", data.orderId],
    ["Settlement contract", data.settlementContract],
    ["Ledger contract", data.ledgerContract],
    ["Read completed", data.checkedAt],
    ["Buyer", data.order.buyer],
    ["Supplier", data.order.supplier],
    ["Unit price (USDC atomic, 7 decimals)", data.order.unit_price],
    ["Deposited (atomic)", data.order.deposited],
    ["Released (atomic)", data.order.released],
    ["Refunded (atomic)", data.order.refunded],
    [
      "Locked (atomic)",
      data.order.deposited - data.order.released - data.order.refunded,
    ],
    ["Accepted outside batch ledger", data.acceptedOutsideLedger],
    ["Unallocated units", data.unallocated],
    ["Notice", data.notice],
    [],
    [
      "Batch",
      "Item",
      "Sent",
      "Received usable",
      "Damaged",
      "Missing",
      "Awaiting",
      "Paid units",
      "Unpaid usable",
      "Expected UTC",
      "Reason",
      "Supplier response",
      "Revision",
      "Last action",
      "Author",
      "Updated UTC",
      "Last payment delivery ID",
    ],
    ...data.batches.map((b) => [
      b.index + 1,
      b.label,
      b.sent,
      b.received,
      b.damaged,
      b.missing,
      b.awaiting,
      b.paid,
      b.received - b.paid,
      new Date(Number(b.expected_at) * 1000).toISOString(),
      reasons[b.reason],
      responses[b.response],
      b.revision,
      actions[b.action],
      b.author,
      new Date(Number(b.updated_at) * 1000).toISOString(),
      b.delivery
        ? Array.from(b.delivery)
            .map((n) => n.toString(16).padStart(2, "0"))
            .join("")
        : "",
    ]),
  ];
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
export function statementJson(data: ReturnType<typeof statement>) {
  return JSON.stringify(
    data,
    (_k, v) => (typeof v === "bigint" ? v.toString() : v),
    2,
  );
}

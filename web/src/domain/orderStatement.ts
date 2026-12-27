import type { Batch, Order } from "../v2-bindings";

export function orderStatement(
  contract: string,
  orderId: string,
  order: Order,
  deliveries: Batch[],
  ledgerTime: bigint,
) {
  return {
    network: "Stellar testnet",
    contract,
    orderId,
    scope:
      "Current snapshot; historical revisions are available separately in the application",
    amountUnit: "Atomic testnet USDC (10000000 atomic units = 1 USDC)",
    ledgerTime: ledgerTime.toString(),
    exportedAt: new Date().toISOString(),
    order,
    deliveries: deliveries.map((b) => ({
      ...b,
      delivery_id: Array.from(b.delivery_id, (n) =>
        n.toString(16).padStart(2, "0"),
      ).join(""),
    })),
  };
}

// Field/value rows retain exact integers and all terms, including orders with no deliveries.
// Neutralize spreadsheet formulas in public labels/references, including whitespace prefixes.
export function statementCsv(
  statement: ReturnType<typeof orderStatement>,
): string {
  const cell = (value: string) =>
    `"${(/^[\s]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;
  const rows: string[][] = [["record", "field", "value"]];
  function add(record: string, value: unknown, path = "") {
    if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value))
        add(record, item, path ? `${path}.${key}` : key);
    } else rows.push([record, path, value === null ? "" : String(value)]);
  }
  const { order, deliveries, ...metadata } = statement;
  add("statement", metadata);
  add("order", order);
  deliveries.forEach((delivery, index) =>
    add(`delivery ${index + 1}`, delivery),
  );
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

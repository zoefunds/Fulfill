import type { Batch } from "../v2-bindings";
export function wholeUnits(value: string): bigint {
  if (!/^\d+$/.test(value.trim()))
    throw Error("Enter a whole, non-negative quantity.");
  const n = BigInt(value.trim());
  if (n > 18_446_744_073_709_551_615n)
    throw Error("Quantity exceeds the contract limit.");
  return n;
}
export function supplierBasisPoints(value: string): number {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!m) throw Error("Enter a percentage with at most two decimal places.");
  const bps = BigInt(m[1]) * 100n + BigInt((m[2] || "").padEnd(2, "0"));
  if (bps > 10_000n)
    throw Error("Supplier share must be between 0 and 100 percent.");
  return Number(bps);
}
export function checklist(
  batch: Batch,
  fields: {
    usable: string;
    damaged: string;
    missing: string;
    awaiting: string;
  },
  reason: number,
  price: bigint,
) {
  const usable = wholeUnits(fields.usable),
    damaged = wholeUnits(fields.damaged),
    missing = wholeUnits(fields.missing),
    awaiting = wholeUnits(fields.awaiting);
  if (
    usable + damaged + missing + awaiting + batch.refunded + batch.resolved !==
    batch.sent
  )
    throw Error(
      "Checklist quantities plus refunded and resolved units must equal the shipment total.",
    );
  if (usable < batch.paid)
    throw Error("Previously paid units cannot be reclassified.");
  if (
    !Number.isInteger(reason) ||
    reason < 0 ||
    reason > 4 ||
    ((damaged > 0n || missing > 0n) && reason === 0)
  )
    throw Error("Choose a reason for damaged or missing units.");
  if (batch.disputed > 0n)
    throw Error(
      "This delivery is disputed. Use replacement confirmation or the agreed resolution process.",
    );
  return {
    usable,
    damaged,
    missing,
    awaiting,
    reason,
    newUnits: usable - batch.paid,
    payout: (usable - batch.paid) * price,
  };
}
export function replacement(
  batch: Batch,
  damagedInput: string,
  missingInput: string,
  price: bigint,
) {
  const damaged_replaced = wholeUnits(damagedInput),
    missing_replaced = wholeUnits(missingInput);
  const quantity = damaged_replaced + missing_replaced;
  if (
    quantity === 0n ||
    quantity > batch.replacement_pending ||
    damaged_replaced > batch.damaged ||
    missing_replaced > batch.missing
  )
    throw Error(
      "Confirm only outstanding damaged or missing units from the supplier’s replacement declaration.",
    );
  return {
    damaged_replaced,
    missing_replaced,
    quantity,
    payout: quantity * price,
  };
}
export function splitAmount(amount: bigint, supplierBps: number) {
  if (
    amount < 0n ||
    !Number.isInteger(supplierBps) ||
    supplierBps < 0 ||
    supplierBps > 10_000
  )
    throw Error("Invalid settlement split.");
  const supplier = (amount * BigInt(supplierBps)) / 10_000n;
  return { supplier, buyer: amount - supplier };
}

export function discrepancyReason(reason: number): string {
  return [
    "No discrepancy", "Damaged goods", "Missing or short shipment",
    "Wrong goods", "Other discrepancy", "Inspection period expired",
  ][reason] ?? `Unknown reason (${reason})`;
}

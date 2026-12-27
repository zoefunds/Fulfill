import { useEffect, useState } from "react";
import type { Batch } from "../v2-bindings";
import { checklist, replacement, wholeUnits } from "../domain/settlementV2";
import { formatAmount } from "../domain/money";

type Report = ReturnType<typeof checklist>;
type Confirmation = ReturnType<typeof replacement>;
export function ReceiptChecklist({
  batch,
  price,
  buyer,
  supplier,
  disabled,
  now,
  onReport,
  onReplace,
  onConfirm,
}: {
  batch: Batch;
  price: bigint;
  buyer: boolean;
  supplier: boolean;
  disabled: boolean;
  now: bigint;
  onReport: (report: Report) => Promise<void>;
  onReplace: (quantity: bigint, reference: string) => Promise<void>;
  onConfirm: (confirmation: Confirmation) => Promise<void>;
}) {
  const [fields, setFields] = useState({
    usable: batch.paid.toString(),
    damaged: batch.damaged.toString(),
    missing: batch.missing.toString(),
    awaiting: batch.awaiting.toString(),
  });
  const [reason, setReason] = useState(batch.reason <= 4 ? batch.reason : 0);
  const [consent, setConsent] = useState(false),
    [replacementConsent, setReplacementConsent] = useState(false),
    [confirmConsent, setConfirmConsent] = useState(false);
  const [quantity, setQuantity] = useState(""),
    [reference, setReference] = useState("");
  const [damaged, setDamaged] = useState("0"),
    [missing, setMissing] = useState("0"),
    [error, setError] = useState("");
  useEffect(() => {
    setFields({
      usable: batch.paid.toString(),
      damaged: batch.damaged.toString(),
      missing: batch.missing.toString(),
      awaiting: batch.awaiting.toString(),
    });
    setReason(batch.reason <= 4 ? batch.reason : 0);
    setConsent(false);
    setReplacementConsent(false);
    setConfirmConsent(false);
    setDamaged("0");
    setMissing("0");
    setError("");
  }, [batch.revision]);
  let report: Report | undefined,
    confirmation: Confirmation | undefined,
    reportError = "",
    confirmError = "";
  try {
    report = checklist(batch, fields, reason, price);
  } catch (e) {
    reportError = (e as Error).message;
  }
  try {
    confirmation = replacement(batch, damaged, missing, price);
  } catch (e) {
    confirmError = (e as Error).message;
  }
  const receiptOpen =
    now < batch.inspection_end && batch.disputed === 0n && batch.pending > 0n;
  const replacementOpen =
    now < batch.resolution_end && batch.damaged + batch.missing > 0n;
  const confirmationOpen =
    replacementOpen && (batch.disputed > 0n || now < batch.inspection_end);
  async function attempt(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <div className="receipt-workflow">
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {buyer && receiptOpen && (
        <form
          className="form-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (report && consent && !disabled)
              void attempt(() => onReport(report!));
          }}
        >
          <h3>Receipt checklist</h3>
          <p>
            Inspect this delivery. Your signature records the checklist and pays
            only newly accepted usable units. It does not independently prove
            delivery.
          </p>
          <div className="form-row">
            {(
              [
                ["usable", "Usable units (including already paid)"],
                ["damaged", "Damaged units"],
                ["missing", "Missing units"],
                ["awaiting", "Awaiting delivery"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  inputMode="numeric"
                  value={fields[key]}
                  disabled={disabled}
                  onChange={(e) => {
                    setFields({ ...fields, [key]: e.target.value });
                    setConsent(false);
                  }}
                  required
                />
              </label>
            ))}
          </div>
          <label>
            Discrepancy reason
            <select
              value={reason}
              disabled={disabled}
              onChange={(e) => {
                setReason(Number(e.target.value));
                setConsent(false);
              }}
            >
              <option value={0}>No discrepancy</option>
              <option value={1}>Damaged goods</option>
              <option value={2}>Missing or short shipment</option>
              <option value={3}>Wrong goods or specification</option>
              <option value={4}>Other discrepancy</option>
            </select>
          </label>
          <p>
            Shipment total: {batch.sent.toString()}. Already paid:{" "}
            {batch.paid.toString()}. Refunded: {batch.refunded.toString()}.
            Resolved by award: {batch.resolved.toString()}.
          </p>
          {reportError ? (
            <p role="status">{reportError}</p>
          ) : (
            <p className="review">
              Newly accepted: {report!.newUnits.toString()} units. Payment:{" "}
              <strong>{formatAmount(report!.payout)} testnet USDC</strong>.
            </p>
          )}
          <label className="checkbox">
            <input
              type="checkbox"
              checked={consent}
              disabled={disabled}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I inspected these units and approve the displayed irreversible
            payment.
          </label>
          <button
            className="button dark"
            disabled={disabled || !report || !consent}
          >
            Sign checklist and pay accepted units
          </button>
        </form>
      )}
      {supplier && replacementOpen && (
        <form
          className="form-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (!replacementConsent || disabled) return;
            void attempt(async () => {
              const q = wholeUnits(quantity);
              if (q === 0n || q > batch.damaged + batch.missing)
                throw Error(
                  "Replacement quantity exceeds outstanding damaged and missing units.",
                );
              if (
                !reference.trim() ||
                new TextEncoder().encode(reference.trim()).length > 80
              )
                throw Error(
                  "Use a public replacement reference of 1 to 80 UTF-8 bytes.",
                );
              await onReplace(q, reference.trim());
            });
          }}
        >
          <h3>Record replacement attempt</h3>
          <p>
            This stays under the original delivery ID. It creates no extra
            payable units and releases no funds. A new attempt replaces the
            previous unconfirmed declaration in the current view; history is
            retained.
          </p>
          <label>
            Replacement quantity
            <input
              inputMode="numeric"
              value={quantity}
              disabled={disabled}
              onChange={(e) => {
                setQuantity(e.target.value);
                setReplacementConsent(false);
              }}
              required
            />
          </label>
          <label>
            Public replacement reference
            <input
              maxLength={80}
              value={reference}
              disabled={disabled}
              onChange={(e) => {
                setReference(e.target.value);
                setReplacementConsent(false);
              }}
              required
            />
          </label>
          <p>
            No personal details, addresses, private invoices or confidential
            information. The original resolution deadline remains unchanged.
          </p>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={replacementConsent}
              disabled={disabled}
              onChange={(e) => setReplacementConsent(e.target.checked)}
            />
            I confirm this public replacement declaration.
          </label>
          <button
            className="button dark"
            disabled={disabled || !replacementConsent}
          >
            Sign replacement declaration
          </button>
        </form>
      )}
      {batch.replacement_pending > 0n && (
        <div className="review">
          <h3>Replacement awaiting buyer confirmation</h3>
          <p>
            {batch.replacement_pending.toString()} units declared. Reference:{" "}
            {batch.replacement_reference}
          </p>
          <p>The supplier declaration alone has not released payment.</p>
        </div>
      )}
      {buyer && confirmationOpen && batch.replacement_pending > 0n && (
        <form
          className="form-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (confirmation && confirmConsent && !disabled)
              void attempt(() => onConfirm(confirmation!));
          }}
        >
          <h3>Confirm usable replacement goods</h3>
          <label>
            Damaged units successfully replaced
            <input
              inputMode="numeric"
              value={damaged}
              disabled={disabled}
              onChange={(e) => {
                setDamaged(e.target.value);
                setConfirmConsent(false);
              }}
            />
          </label>
          <label>
            Missing units successfully supplied
            <input
              inputMode="numeric"
              value={missing}
              disabled={disabled}
              onChange={(e) => {
                setMissing(e.target.value);
                setConfirmConsent(false);
              }}
            />
          </label>
          {confirmError ? (
            <p role="status">{confirmError}</p>
          ) : (
            <p>
              Release{" "}
              <strong>{formatAmount(confirmation!.payout)} testnet USDC</strong>{" "}
              for {confirmation!.quantity.toString()} additional usable units.
              Previously paid units are excluded.
            </p>
          )}
          <label className="checkbox">
            <input
              type="checkbox"
              checked={confirmConsent}
              disabled={disabled}
              onChange={(e) => setConfirmConsent(e.target.checked)}
            />
            I received these replacements in usable condition and approve their
            payment.
          </label>
          <button
            className="button dark"
            disabled={disabled || !confirmation || !confirmConsent}
          >
            Confirm replacements and release payment
          </button>
        </form>
      )}
      {buyer &&
        batch.replacement_pending > 0n &&
        replacementOpen &&
        !confirmationOpen && (
          <p>
            Inspection has ended. Move unresolved units into dispute first, then
            confirm usable replacements before the original resolution deadline.
          </p>
        )}
    </div>
  );
}

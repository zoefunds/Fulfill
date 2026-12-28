import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { StrKey } from "@stellar/stellar-sdk";
import type {
  AssembledTransaction,
  Result,
} from "@stellar/stellar-sdk/contract";
import type {
  Batch,
  BatchRevision,
  Client,
  Order,
  RefundProposal,
  Terms,
} from "./v2-bindings";
import {
  settlementV2Client,
  verifySettlementV2,
  V2_CONTRACT,
} from "./stellar/settlementV2";
import { CONTRACT, pending, server, submit } from "./stellar/client";
import {
  formatAmount,
  hexToBytes,
  parseAmount,
  randomId,
} from "./domain/money";
import {
  supplierBasisPoints,
  wholeUnits,
  splitAmount,
  discrepancyReason,
} from "./domain/settlementV2";
import { withReadTimeout } from "./domain/readTimeout";
import { ReceiptChecklist } from "./components/ReceiptChecklist";
import { Deadline } from "./components/Deadline";
import { CopyButton } from "./components/CopyButton";
import { FulfillmentSummary } from "./components/FulfillmentSummary";
import { formatDuration } from "./domain/time";
import { Pagination, pageSize } from "./components/Pagination";
import { saveVerifiedOrders } from "./domain/savedOrders";
import { loadPage } from "./navigation";
import { orderStatement, statementCsv } from "./domain/orderStatement";
const message = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)) ||
  "The contract request could not be completed. Refresh the state before trying again.";
const utc = (n: bigint) => new Date(Number(n) * 1000).toUTCString();
const hex = (v: Uint8Array) =>
  Array.from(v, (n) => n.toString(16).padStart(2, "0")).join("");
const text = (f: FormData, k: string) => String(f.get(k) || "").trim();
const units = (f: FormData, k: string) => wholeUnits(text(f, k));
const date = (f: FormData, k: string) => {
  const n = Date.parse(text(f, k));
  if (!Number.isFinite(n)) throw Error("Choose valid deadlines.");
  return BigInt(Math.floor(n / 1000));
};
function Field({
  name,
  label,
  type = "text",
  value,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
}) {
  return (
    <label>
      {label}
      <input name={name} type={type} defaultValue={value} required />
    </label>
  );
}
// Each action captures immutable reviewed arguments. A parent revision change
// remounts the form, so a stale review cannot silently pick up new amounts.
function Action({
  title,
  children,
  disabled,
  prepare,
}: {
  title: string;
  children?: ReactNode;
  disabled: boolean;
  prepare: (f: FormData) => { review: string; execute: () => Promise<void> };
}) {
  const [review, setReview] = useState<ReturnType<typeof prepare> | null>(null),
    [error, setError] = useState(""),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="form-card"
      onChange={() => {
        setReview(null);
        setConsent(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        try {
          setReview(prepare(new FormData(e.currentTarget)));
          setConsent(false);
        } catch (e) {
          setError(message(e));
        }
      }}
    >
      <h3>{title}</h3>
      <fieldset disabled={disabled || busy}>
        {children}
        <button className="button soft" type="submit">
          Review {title.toLowerCase()}
        </button>
      </fieldset>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {review && (
        <div className="transaction-review">
          <h4>Review before signing</h4>
          <p style={{ whiteSpace: "pre-wrap" }}>{review.review}</p>
          <label className="check" onChange={(e) => e.stopPropagation()}>
            <input
              type="checkbox"
              checked={consent}
              disabled={disabled || busy}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I approve these exact terms and consequences on Stellar testnet.
          </label>
          <button
            type="button"
            className="button dark"
            disabled={disabled || busy || !consent}
            onClick={async () => {
              setBusy(true);
              try {
                await review.execute();
                setReview(null);
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Waiting for wallet / network…" : "Sign reviewed action"}
          </button>
        </div>
      )}
    </form>
  );
}
function useSigning(wallet: string, id: string, onDone: () => Promise<void>) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const lock = useRef(false);
  async function send<T>(
    kind: string,
    build: (c: Client) => Promise<AssembledTransaction<Result<T>>>,
  ) {
    if (lock.current || pending())
      throw Error("Check the outstanding transaction before signing again.");
    if (!wallet) throw Error("Connect the correct participant wallet first.");
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      await withReadTimeout(verifySettlementV2());
      const tx = await withReadTimeout(build(settlementV2Client(wallet)));
      const hash = await submit(tx, {
        orderId: id,
        kind: `v2:${kind}`,
        contractId: V2_CONTRACT,
      });
      setNotice(`Confirmed transaction: ${hash}`);
      await onDone();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { send, busy, notice };
}
export function NewAgreement({
  wallet,
  connect,
}: {
  wallet: string;
  connect: () => Promise<void>;
}) {
  const [id] = useState(randomId),
    [available, setAvailable] = useState(false),
    [error, setError] = useState("");
  const [draftTotal, setDraftTotal] = useState<bigint | null>(null);
  useEffect(() => setDraftTotal(null), [wallet]);
  useEffect(() => {
    let active = true;
    withReadTimeout(verifySettlementV2())
      .then(() => {
        if (active) setAvailable(true);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, []);
  const { send, busy, notice } = useSigning(wallet, id, async () => {
    loadPage(`/orders/${id}`);
  });
  function prepare(f: FormData) {
    const supplier = text(f, "supplier"),
      arbitrator = text(f, "arbitrator");
    if (
      ![wallet, supplier, arbitrator].every(StrKey.isValidEd25519PublicKey) ||
      new Set([wallet, supplier, arbitrator]).size !== 3
    )
      throw Error(
        "Buyer, supplier and arbitrator must be three distinct Stellar account addresses.",
      );
    const quantity = units(f, "quantity"),
      unit_price = parseAmount(text(f, "price")),
      accept_by = date(f, "accept"),
      ship_by = date(f, "ship"),
      inspection_seconds = units(f, "inspection") * 3600n,
      arbitration_seconds = units(f, "arbitration") * 3600n,
      fallback_supplier_bps = supplierBasisPoints(text(f, "split"));
    const total = quantity * unit_price;
    if (quantity === 0n || unit_price === 0n || total > (1n << 127n) - 1n)
      throw Error(
        "Use positive quantity and price within the contract's amount limit.",
      );
    if (
      accept_by <= BigInt(Math.floor(Date.now() / 1000)) ||
      ship_by <= accept_by ||
      inspection_seconds === 0n ||
      arbitration_seconds === 0n ||
      ship_by + inspection_seconds + arbitration_seconds > (1n << 64n) - 1n
    )
      throw Error(
        "Set a future acceptance deadline, later shipment deadline, and positive inspection and arbitration durations.",
      );
    const terms: Terms = {
      buyer: wallet,
      supplier,
      arbitrator,
      quantity,
      unit_price,
      accept_by,
      ship_by,
      inspection_seconds,
      arbitration_seconds,
      fallback_supplier_bps,
    };
    return {
      review: `Fund ${formatAmount(total)} testnet USDC for ${quantity} units at ${formatAmount(unit_price)} USDC each.\nBuyer: ${wallet}\nSupplier: ${supplier}\nArbitrator: ${arbitrator}\nSupplier accepts before: ${utc(accept_by)}\nShipment deadline: ${utc(ship_by)}\nInspection: ${formatDuration(inspection_seconds)} after each supplier delivery declaration. Arbitration: ${formatDuration(arbitration_seconds)} additional time.\nFallback supplier share: ${fallback_supplier_bps / 100}%; buyer receives the remainder. This applies only to unresolved disputed funds after the deadline.\nOrder ID: ${id}\nTerms are immutable. Funds are deposited now; supplier agreement is a separate signature. No automatic physical verification or scheduled payment.`,
      execute: () =>
        send("create", (c) => c.create({ id: hexToBytes(id), terms })),
    };
  }
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="section page agreement-builder"
    >
      <div className="page-intro">
        <span className="eyebrow">CREATE ORDER · STELLAR TESTNET</span>
        <h1>
          Clear terms.
          <br />
          <em>Shared commitment.</em>
        </h1>
        <p>
          Set the delivery, inspection and resolution rules before funding. The
          supplier must accept this same agreement before recording a shipment.
        </p>
        <ol className="agreement-steps">
          <li>
            <strong>Agree who is involved.</strong> Buyer, supplier and a
            mutually selected arbitrator.
          </li>
          <li>
            <strong>Set measurable terms.</strong> Quantity, unit price and
            clear deadlines.
          </li>
          <li>
            <strong>Choose the fallback together.</strong> No percentage is
            assumed to be fair.
          </li>
          <li>
            <strong>Review and fund.</strong> Use testnet USDC only.
          </li>
        </ol>
        <p>
          Suppliers can declare delivery, but only buyer acceptance or the
          agreed dispute process releases money. Checklists are participant
          declarations, not independent evidence of physical condition.
        </p>
        <Link reloadDocument to="/faucet">
          Prepare test funds
        </Link>
      </div>
      <div className="form-panel panel">
        <span className="network-pill">Stellar testnet · Agreed terms</span>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!wallet && (
          <button className="button dark" onClick={() => void connect()}>
            Connect buyer wallet
          </button>
        )}
        <Action
          key={wallet}
          title="Create order"
          disabled={!wallet || !available || busy || !!pending()}
          prepare={prepare}
        >
          <h4>01 · Participants</h4>
          <p className="wrap-code">
            Buyer: {wallet || "Connect your buyer wallet"}
          </p>
          <Field name="supplier" label="Supplier public wallet address" />
          <Field
            name="arbitrator"
            label="Agreed arbitrator public wallet address"
          />
          <h4>02 · Order value</h4>
          <div
            className="form-row"
            onChange={(e) => {
              const form = e.currentTarget.closest("form");
              if (!form) return;
              try {
                const data = new FormData(form);
                const quantity = units(data, "quantity");
                const price = parseAmount(text(data, "price"));
                setDraftTotal(
                  quantity > 0n && price > 0n ? quantity * price : null,
                );
              } catch {
                setDraftTotal(null);
              }
            }}
          >
            <Field name="quantity" label="Total units" />
            <Field name="price" label="USDC price per unit" />
          </div>
          <div className="summary-row">
            <span>Total to fund</span>
            <strong>
              {draftTotal === null
                ? "Enter quantity and price"
                : `${formatAmount(draftTotal)} USDC`}
            </strong>
          </div>
          <h4>03 · Deadlines and inspection</h4>
          <Field
            name="accept"
            label="Supplier acceptance deadline · local time"
            type="datetime-local"
          />
          <Field
            name="ship"
            label="Shipment deadline · local time"
            type="datetime-local"
          />
          <div className="form-row">
            <Field
              name="inspection"
              label="Inspection duration · whole hours"
            />
            <Field
              name="arbitration"
              label="Arbitration duration · whole hours"
            />
          </div>
          <h4>04 · Agreed fallback</h4>
          <Field
            name="split"
            label="Supplier percentage of disputed funds at timeout"
          />
          <p>
            The buyer receives the remainder. This cannot be changed after
            funding. The arbitrator can decide a different split before the
            dispute deadline. All releases still require a transaction.
          </p>
        </Action>
      </div>
    </main>
  );
}
export function Agreement({
  wallet,
  connect,
}: {
  wallet: string;
  connect: () => Promise<void>;
}) {
  const { id = "" } = useParams();
  const [order, setOrder] = useState<Order | null>(null),
    [rows, setRows] = useState<Batch[]>([]),
    [proposal, setProposal] = useState<RefundProposal | null>(null),
    [now, setNow] = useState(0n),
    [loading, setLoading] = useState(true),
    [stale, setStale] = useState(true),
    [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const request = useRef(0);
  async function refresh() {
    const r = ++request.current;
    setLoading(true);
    setStale(true);
    setError("");
    try {
      const result = await withReadTimeout(
        (async () => {
          const c = await verifySettlementV2();
          const oid = hexToBytes(id);
          const o = (await c.get_order({ id: oid })).result.unwrap();
          if (o.batches < 0 || o.batches > 100)
            throw Error("Invalid batch count.");
          const batches: Batch[] = [];
          for (let start = 0; start < o.batches; start += 5) {
            const chunk = await Promise.all(
              Array.from({ length: Math.min(5, o.batches - start) }, (_, i) =>
                c.get_batch({ id: oid, index: start + i }),
              ),
            );
            batches.push(...chunk.map((x) => x.result.unwrap()));
          }
          let p: RefundProposal | null = null;
          try {
            p = (await c.get_proposal({ id: oid })).result.unwrap();
          } catch (e) {
            if (!/Missing|Error\(Contract, #2\)/.test(message(e))) throw e;
          }
          const end = (await c.get_order({ id: oid })).result.unwrap();
          if (end.revision !== o.revision)
            throw Error(
              "Order changed while reading. Refresh to load a consistent view.",
            );
          const ledger = await server.getLatestLedger();
          return { o, batches, p, time: BigInt(ledger.closeTime) };
        })(),
      );
      if (r !== request.current) return;
      if (
        [
          result.o.terms.buyer,
          result.o.terms.supplier,
          result.o.terms.arbitrator,
        ].includes(wallet)
      ) {
        saveVerifiedOrders(
          wallet,
          [{ id, contract: V2_CONTRACT }],
          [CONTRACT, V2_CONTRACT],
        );
      }
      setOrder(result.o);
      setRows(result.batches);
      setProposal(result.p);
      setNow(result.time);
      setStale(false);
    } catch (e) {
      if (r === request.current) setError(message(e));
    } finally {
      if (r === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
    const offline = () => {
      request.current++;
      setStale(true);
      setLoading(false);
      setError("Offline. Refresh after reconnecting before signing.");
    };
    window.addEventListener("offline", offline);
    return () => {
      request.current++;
      window.removeEventListener("offline", offline);
    };
  }, [id]);
  const { send, busy, notice } = useSigning(wallet, id, refresh);
  const disabled =
    loading || stale || busy || !wallet || !!pending() || !navigator.onLine;
  const buyer = wallet === order?.terms.buyer,
    supplier = wallet === order?.terms.supplier,
    arbitrator = wallet === order?.terms.arbitrator;
  const remaining = order
    ? order.deposited - order.released - order.refunded
    : 0n;
  const active = remaining > 0n;
  const args = { id: hexToBytesSafe(id), revision: order?.revision || 0n };
  function refundForm(index: number | undefined, available: bigint) {
    if (!order || !active || (!buyer && !supplier) || available === 0n)
      return null;
    return (
      <Action
        key={`refund-${index}-${order.revision}`}
        title="Propose mutual refund"
        disabled={disabled}
        prepare={(f) => {
          const quantity = units(f, "quantity");
          if (quantity === 0n || quantity > available)
            throw Error(
              "Choose a quantity within the available unresolved units.",
            );
          return {
            review: `Propose refund of ${quantity} units (${formatAmount(quantity * order.terms.unit_price)} USDC) to the buyer.\n${index === undefined ? "Unshipped allocation" : `Delivery ${index + 1}: awaiting units are refunded first, then missing, then damaged units. Unconfirmed replacements are cleared.`}\nNo funds move until the counterparty approves this exact order revision. Any intervening mutation invalidates the proposal.`,
            execute: () =>
              send("propose-refund", (c) =>
                c.propose_refund({
                  ...args,
                  proposer: wallet,
                  batch: index,
                  quantity,
                }),
              ),
          };
        }}
      >
        <Field
          name="quantity"
          label={`Units to refund · maximum ${available}`}
        />
      </Action>
    );
  }
  function download(format: "json" | "csv") {
    if (!order || stale || loading) return;
    const snapshot = orderStatement(V2_CONTRACT, id, order, rows, now);
    const data =
      format === "csv"
        ? statementCsv(snapshot)
        : JSON.stringify(
            snapshot,
            (_, v) => (typeof v === "bigint" ? v.toString() : v),
            2,
          );
    const url = URL.createObjectURL(
      new Blob([data], {
        type: format === "csv" ? "text/csv;charset=utf-8" : "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `fulfill-${id}-statement.${format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="section delivery-workspace agreement-workspace"
    >
      <header className="delivery-heading">
        <div>
          <span className="eyebrow">ORDER · STELLAR TESTNET</span>
          <h1>
            Delivery, decisions.
            <br />
            <em>One shared record.</em>
          </h1>
          <p>
            Inspect shipment reports, replacement confirmations and payment
            decisions under permanent order and delivery IDs.
          </p>
        </div>
        <Link reloadDocument className="button soft" to="/orders/new">
          Create order
        </Link>
      </header>
      <p className="wrap-code">
        Order ID: <code>{id}</code> <CopyButton value={id} label="order ID" />
      </p>
      <div className="actions">
        <button
          className="button soft"
          disabled={loading || busy}
          onClick={() => void refresh()}
        >
          {loading ? "Reading contract…" : "Refresh contract state"}
        </button>
        {!wallet && (
          <button className="button dark" onClick={() => void connect()}>
            Connect participant wallet
          </button>
        )}
        <button
          className="button soft"
          disabled={!order || stale}
          onClick={() => download("json")}
        >
          Download JSON snapshot
        </button>
        <button
          className="button soft"
          disabled={!order || stale || loading}
          onClick={() => download("csv")}
        >
          Download CSV snapshot
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error === "Missing"
            ? "No current order was found for this ID. Check the ID or open an earlier funded record below."
            : error}
          {error === "Missing" && (
            <>
              <br />
              <Link reloadDocument to={`/recovery/orders/${id}`}>
                Check an earlier funded record
              </Link>
            </>
          )}
        </p>
      )}
      {notice && (
        <p role="status" className="ledger-notice">
          {notice}
          {/Confirmed transaction: [a-f0-9]{64}$/.test(notice) && (
            <> <a href={`https://stellar.expert/explorer/testnet/tx/${notice.slice(-64)}`} target="_blank" rel="noreferrer">View confirmed transaction</a></>
          )}
        </p>
      )}
      {stale && order && (
        <p role="status">
          This view is stale. Signing and exporting are disabled until a
          successful refresh.
        </p>
      )}
      {order && (
        <>
          <div className="ledger-metrics settlement-metrics">
            {[
              ["Deposited", order.deposited],
              ["Held", remaining],
              ["Released to supplier", order.released],
              ["Refunded to buyer", order.refunded],
            ].map(([name, value]) => (
              <article className="panel" key={String(name)}>
                <span>{String(name)}</span>
                <strong>{formatAmount(value as bigint)} USDC</strong>
              </article>
            ))}
          </div>
          <FulfillmentSummary order={order} batches={rows} />
          <section className="panel agreement-terms">
            <h2>
              {!active
                ? "Settlement complete"
                : order.agreed
                  ? "Terms accepted by supplier"
                  : "Awaiting supplier agreement"}
            </h2>
            <div className="ledger-context">
              <div>
                {[
                  ["Buyer", order.terms.buyer],
                  ["Supplier", order.terms.supplier],
                  ["Agreed arbitrator", order.terms.arbitrator],
                ].map(([label, address]) => (
                  <p key={label} className="wrap-code">
                    <strong>{label}</strong>
                    <br />
                    <code>{address}</code> <CopyButton value={address} label={`${label.toLowerCase()} address`} />
                  </p>
                ))}
              </div>
              <div>
                <p>
                  {order.terms.quantity.toString()} units ×{" "}
                  {formatAmount(order.terms.unit_price)} USDC.{" "}
                  {order.unshipped.toString()} units not yet shipped.
                </p>
                <Deadline label="Accept before" seconds={order.terms.accept_by} />
                <Deadline label="Ship before" seconds={order.terms.ship_by} />
                <p>
                  Inspection:{" "}
                  {formatDuration(order.terms.inspection_seconds)}.
                  Arbitration:{" "}
                  {formatDuration(order.terms.arbitration_seconds)}{" "}
                  after inspection.
                </p>
                <p>
                  Fallback: {order.terms.fallback_supplier_bps / 100}% to
                  supplier, remainder to buyer. Deadlines require submitted
                  transactions; nothing executes automatically.
                </p>
              </div>
            </div>
          </section>
          {!order.agreed &&
            supplier &&
            active &&
            now < order.terms.accept_by && (
              <Action
                key={`agree-${order.revision}`}
                title="Accept order terms"
                disabled={disabled}
                prepare={() => ({
                  review: `Accept ${order.terms.quantity} units at ${formatAmount(order.terms.unit_price)} USDC each, with the immutable deadlines and arbitrator shown above. Fallback supplier share: ${order.terms.fallback_supplier_bps / 100}%. Only ship if these terms match your agreement.`,
                  execute: () => send("agree", (c) => c.agree(args)),
                })}
              />
            )}
          {buyer &&
            active &&
            order.unshipped > 0n &&
            now >=
              (order.agreed ? order.terms.ship_by : order.terms.accept_by) && (
              <Action
                key={`unshipped-${order.revision}`}
                title="Refund unshipped funds"
                disabled={disabled}
                prepare={() => ({
                  review: `Return ${formatAmount(order.unshipped * order.terms.unit_price)} USDC for ${order.unshipped} unshipped units to buyer ${order.terms.buyer}. Shipped and disputed funds are excluded.`,
                  execute: () =>
                    send("refund-unshipped", (c) => c.refund_unshipped(args)),
                })}
              />
            )}
          {refundForm(undefined, order.unshipped)}
          {proposal && proposal.revision === order.revision && active && (
            <section className="panel">
              <h2>Mutual refund awaiting approval</h2>
              <p className="wrap-code">
                Proposed by {proposal.proposer}. {proposal.quantity.toString()}{" "}
                units from{" "}
                {proposal.batch == null
                  ? "unshipped allocation"
                  : `delivery ${proposal.batch + 1}`}
                . Refund:{" "}
                {formatAmount(proposal.quantity * order.terms.unit_price)} USDC.
              </p>
              {wallet !== proposal.proposer && (buyer || supplier) && (
                <Action
                  key={`approve-${order.revision}`}
                  title="Approve mutual refund"
                  disabled={disabled}
                  prepare={() => ({
                    review: `Refund ${formatAmount(proposal.quantity * order.terms.unit_price)} USDC to ${order.terms.buyer}. ${proposal.batch == null ? "This returns unshipped funds; no shipment allocation is affected." : "Delivery refunds consume awaiting, then missing, then damaged units and clear unconfirmed replacement declarations."} This is irreversible.`,
                    execute: () =>
                      send("approve-refund", (c) => c.approve_refund(args)),
                  })}
                />
              )}
            </section>
          )}
          {supplier &&
            active &&
            order.agreed &&
            order.unshipped > 0n &&
            now < order.terms.ship_by && (
              <Action
                key={`deliver-${order.revision}`}
                title="Record shipment"
                disabled={disabled}
                prepare={(f) => {
                  const quantity = units(f, "quantity"),
                    label = text(f, "label");
                  if (
                    quantity === 0n ||
                    quantity > order.unshipped ||
                    !label ||
                    new TextEncoder().encode(label).length > 80
                  )
                    throw Error(
                      "Enter a public reference up to 80 UTF-8 bytes and a quantity within unshipped units.",
                    );
                  return {
                    review: `Record ${quantity} units with reference “${label}”. This permanently allocates units and starts ${formatDuration(order.terms.inspection_seconds)} of inspection from ledger confirmation. The contract assigns one permanent delivery ID. No payment occurs. Do not enter personal or confidential information.`,
                    execute: () =>
                      send("deliver", (c) =>
                        c.deliver({ ...args, label, quantity }),
                      ),
                  };
                }}
              >
                <Field name="label" label="Public shipment reference" />
                <Field
                  name="quantity"
                  label={`Units sent · maximum ${order.unshipped}`}
                />
              </Action>
            )}
          <section>
            <h2>Deliveries and receipt reports</h2>
            {rows.length === 0 && (
              <p>
                {!active
                  ? "This order settled without a recorded shipment. Review the refund totals above."
                  : now >= (order.agreed ? order.terms.ship_by : order.terms.accept_by)
                    ? "No shipment was recorded before the deadline. The buyer can review the unshipped refund above."
                    : order.agreed
                      ? "No shipment has been recorded. The supplier can record the first delivery before the shipment deadline."
                      : "No shipment has been recorded. The supplier must accept the order terms before recording a delivery."}
              </p>
            )}
            <div className="batch-list">
              {rows
                .slice((page - 1) * pageSize, page * pageSize)
                .map((b, offset) => {
                  const index = (page - 1) * pageSize + offset;
                  const unresolved = b.pending + b.disputed;
                  return (
                    <article
                      className={`panel batch-card ${unresolved > 0n ? "batch-unresolved" : "batch-resolved"}`}
                      key={`${hex(b.delivery_id)}-${b.revision}-${order.revision}`}
                    >
                      <span className="eyebrow">
                        DELIVERY {index + 1} · REVISION {b.revision.toString()}
                      </span>
                      <h3>{b.label}</h3>
                      <p className="wrap-code">
                        Fixed delivery ID: <code>{hex(b.delivery_id)}</code> <CopyButton value={hex(b.delivery_id)} label="delivery ID" />
                      </p>
                      <dl className="batch-counts">
                        {[
                          ["Sent", b.sent],
                          ["Accepted / paid", b.paid],
                          ["Damaged", b.damaged],
                          ["Missing", b.missing],
                          ["Awaiting", b.awaiting],
                          ["Disputed", b.disputed],
                        ].map(([name, q]) => (
                          <div key={String(name)}>
                            <dt>{String(name)}</dt>
                            <dd>{String(q)}</dd>
                          </div>
                        ))}
                      </dl>
                      <p>
                        Refunded: {b.refunded.toString()} units. Resolved by
                        award: {b.resolved.toString()} units. Supplier award{" "}
                        {formatAmount(b.supplier_award)} USDC; buyer award{" "}
                        {formatAmount(b.buyer_award)} USDC.
                      </p>
                      <Deadline label="Inspection ends" seconds={b.inspection_end} />
                      <Deadline label="Resolution deadline" seconds={b.resolution_end} />
                      <p>Replacements do not extend either deadline.</p>
                      {b.reason !== 0 && <p>Recorded discrepancy: {discrepancyReason(b.reason)}.</p>}
                      <ReceiptChecklist
                        batch={b}
                        price={order.terms.unit_price}
                        buyer={buyer}
                        supplier={supplier}
                        disabled={disabled || !active}
                        now={now}
                        onReport={(r) =>
                          send("report", (c) =>
                            c.report({
                              ...args,
                              index,
                              usable: r.usable,
                              damaged: r.damaged,
                              missing: r.missing,
                              awaiting: r.awaiting,
                              reason: r.reason,
                            }),
                          )
                        }
                        onReplace={(quantity, reference) =>
                          send("replace", (c) =>
                            c.replace({ ...args, index, quantity, reference }),
                          )
                        }
                        onConfirm={(r) =>
                          send("confirm-replacement", (c) =>
                            c.confirm_replacement({
                              ...args,
                              index,
                              damaged_replaced: r.damaged_replaced,
                              missing_replaced: r.missing_replaced,
                            }),
                          )
                        }
                      />
                      {b.pending > 0n &&
                        active &&
                        (buyer || now >= b.inspection_end) && (
                          <Action
                            key={`dispute-${order.revision}-${now >= b.inspection_end}`}
                            title={
                              now >= b.inspection_end
                                ? "Open inspection-timeout dispute"
                                : "Dispute unresolved units"
                            }
                            disabled={disabled}
                            prepare={(f) => {
                              const reason =
                                now >= b.inspection_end
                                  ? 0
                                  : Number(text(f, "reason"));
                              if (
                                now < b.inspection_end &&
                                (!Number.isInteger(reason) ||
                                  reason < 1 ||
                                  reason > 4)
                              )
                                throw Error("Choose a discrepancy reason.");
                              return {
                                review: `Reason: ${discrepancyReason(now >= b.inspection_end ? 5 : reason)}. Move ${b.pending} unresolved units (${formatAmount(b.pending * order.terms.unit_price)} USDC) into dispute. No funds move. The agreed arbitrator may resolve before ${utc(b.resolution_end)}; afterward the fallback applies.`,
                                execute: () =>
                                  send("dispute", (c) =>
                                    c.dispute({ ...args, index, reason }),
                                  ),
                              };
                            }}
                          >
                            {now < b.inspection_end && (
                              <label>
                                Reason
                                <select name="reason">
                                  <option value="1">Damaged goods</option>
                                  <option value="2">
                                    Missing or short shipment
                                  </option>
                                  <option value="3">Wrong goods</option>
                                  <option value="4">Other discrepancy</option>
                                </select>
                              </label>
                            )}
                          </Action>
                        )}
                      {b.disputed > 0n &&
                        active &&
                        (arbitrator || now >= b.resolution_end) && (
                          <Action
                            key={`resolve-${order.revision}-${now >= b.resolution_end}`}
                            title={
                              now >= b.resolution_end
                                ? "Execute agreed fallback"
                                : "Resolve disputed funds"
                            }
                            disabled={disabled}
                            prepare={(f) => {
                              const supplier_bps =
                                now >= b.resolution_end
                                  ? order.terms.fallback_supplier_bps
                                  : supplierBasisPoints(text(f, "split"));
                              const award = splitAmount(
                                b.disputed * order.terms.unit_price,
                                supplier_bps,
                              );
                              return {
                                review: `Resolve ${b.disputed} disputed units. Supplier receives ${formatAmount(award.supplier)} USDC; buyer receives ${formatAmount(award.buyer)} USDC. Supplier share ${supplier_bps / 100}%. Buyer receives any atomic-unit rounding remainder. This closes these disputed units irreversibly.`,
                                execute: () =>
                                  send("resolve", (c) =>
                                    c.resolve({ ...args, index, supplier_bps }),
                                  ),
                              };
                            }}
                          >
                            {now < b.resolution_end ? (
                              <Field
                                name="split"
                                label="Award to supplier · percent"
                              />
                            ) : (
                              <p>
                                The agreed fallback supplier share is{" "}
                                {order.terms.fallback_supplier_bps / 100}%.
                              </p>
                            )}
                          </Action>
                        )}
                      {refundForm(index, b.pending)}
                      <History id={id} index={index} revision={b.revision} />
                    </article>
                  );
                })}
            </div>
            <Pagination
              label="Deliveries"
              page={page}
              total={rows.length}
              setPage={setPage}
            />
          </section>
        </>
      )}
    </main>
  );
}
function hexToBytesSafe(id: string) {
  try {
    return hexToBytes(id);
  } catch {
    return new Uint8Array(32);
  }
}
function History({
  id,
  index,
  revision,
}: {
  id: string;
  index: number;
  revision: bigint;
}) {
  const [rows, setRows] = useState<BatchRevision[]>([]),
    [page, setPage] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function read(p: number) {
    setBusy(true);
    setError("");
    try {
      const end = revision - BigInt(p * 5);
      const nums = Array.from(
        { length: Number(end < 5n ? end : 5n) },
        (_, i) => end - BigInt(i),
      );
      const c = settlementV2Client();
      const data = await withReadTimeout(
        Promise.all(
          nums.map((revision) =>
            c.get_revision({ id: hexToBytes(id), index, revision }),
          ),
        ),
      );
      setRows(data.map((x) => x.result.unwrap()));
      setPage(p);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const names = [
    "Shipment recorded",
    "Direct accepted-unit payment",
    "Receipt checklist",
    "Dispute opened",
    "Dispute resolved",
    "Mutual refund",
    "Replacement declared",
    "Replacement confirmed",
  ];
  return (
    <details
      className="batch-editor"
      onToggle={(e) => {
        if (e.currentTarget.open && rows.length === 0 && !busy) void read(0);
      }}
    >
      <summary>Revision history · {revision.toString()} records</summary>
      {error && <p role="alert">{error}</p>}
      {rows.map((r) => (
        <div className="revision-row" key={r.batch.revision.toString()}>
          <strong>
            Revision {r.batch.revision.toString()} ·{" "}
            {names[r.action] || "Updated"}
          </strong>
          <p>
            {utc(r.at)} · {r.author || "Permissionless deadline action"}
          </p>
          <p>
            Paid {r.batch.paid.toString()}, damaged {r.batch.damaged.toString()}
            , missing {r.batch.missing.toString()}, awaiting{" "}
            {r.batch.awaiting.toString()}, disputed{" "}
            {r.batch.disputed.toString()}.
          </p>
          {r.batch.reason !== 0 && <p>Recorded discrepancy: {discrepancyReason(r.batch.reason)}.</p>}
          {r.batch.replacement_reference && (
            <p>Replacement reference: {r.batch.replacement_reference}</p>
          )}
        </div>
      ))}
      <div className="actions">
        <button
          className="button soft"
          disabled={busy || page === 0}
          onClick={() => void read(page - 1)}
        >
          Newer revisions
        </button>
        <button
          className="button soft"
          disabled={busy || BigInt((page + 1) * 5) >= revision}
          onClick={() => void read(page + 1)}
        >
          Older revisions
        </button>
        {error && (
          <button
            className="button soft"
            disabled={busy}
            onClick={() => void read(page)}
          >
            Retry history
          </button>
        )}
      </div>
    </details>
  );
}

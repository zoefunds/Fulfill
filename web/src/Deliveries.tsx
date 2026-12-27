import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { Batch, Summary } from "./ledger-bindings";
import type { Order } from "./bindings/src/types";
import {
  client,
  CONTRACT,
  TOKEN,
  networkCheck,
  server,
  submit,
  pending,
} from "./stellar/client";
import { ledgerClient, LEDGER_CONTRACT } from "./stellar/ledger";
import { formatAmount, hexToBytes } from "./domain/money";
import { withReadTimeout } from "./domain/readTimeout";
import {
  actions,
  reasons,
  responses,
  statement,
  statementCsv,
  statementJson,
  units,
  validateReceipt,
} from "./domain/reconciliation";
import { Pagination, pageSize } from "./components/Pagination";
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const utc = (v: bigint) => new Date(Number(v) * 1000).toUTCString();
const localInput = (v: bigint) => {
  const d = new Date(Number(v) * 1000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
const unix = (s: string) => {
  const n = Date.parse(s);
  if (!Number.isFinite(n)) throw Error("Choose a valid delivery deadline.");
  return BigInt(Math.floor(n / 1000));
};
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Deliveries({
  wallet,
  connect,
}: {
  wallet: string;
  connect: () => Promise<void>;
}) {
  const { id = "" } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [stale, setStale] = useState(true),
    [checked, setChecked] = useState(""),
    [ledgerTime, setLedgerTime] = useState(0n);
  const [page, setPage] = useState(1),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState("");
  const [label, setLabel] = useState(""),
    [quantity, setQuantity] = useState(""),
    [deadline, setDeadline] = useState(""),
    [consent, setConsent] = useState(false);
  const request = useRef(0);
  const lock = useRef(false);
  async function refresh() {
    const run = ++request.current;
    setLoading(true);
    setStale(true);
    setError("");
    try {
      const data = await withReadTimeout(
        (async () => {
          await networkCheck();
          const c = ledgerClient();
          const core = client();
          const oid = hexToBytes(id);
          if (
            (await c.settlement()).result !== CONTRACT ||
            (await core.token()).result !== TOKEN
          )
            throw Error(
              "Ledger or USDC configuration does not match this settlement contract.",
            );
          const s = (await c.summary({ id: oid })).result;
          const rows: Batch[] = [];
          if (!Number.isInteger(s.count) || s.count < 0 || s.count > 100)
            throw Error("Invalid batch count returned by testnet.");
          // Bounded parallel reads keep large orders within the read timeout.
          for (let start = 0; start < s.count; start += 30) {
            const offsets = [start, start + 10, start + 20].filter(
              (n) => n < s.count,
            );
            const pages = await Promise.all(
              offsets.map((start) => c.batches({ id: oid, start })),
            );
            for (const result of pages) rows.push(...result.result);
          }
          const o = (await core.get_order({ id: oid })).result.unwrap();
          const latest = await server.getLatestLedger();
          const end = (await c.summary({ id: oid })).result;
          if (
            s.count !== end.count ||
            s.paid !== end.paid ||
            s.allocated !== end.allocated
          )
            throw Error(
              "The shared ledger changed while loading. Refresh to read the latest records.",
            );
          return { s, rows, o, time: BigInt(latest.closeTime) };
        })(),
      );
      if (run !== request.current) return;
      setPage(1);
      setSummary(data.s);
      setBatches(data.rows);
      setOrder(data.o);
      setLedgerTime(data.time);
      setChecked(new Date().toISOString());
      setStale(false);
    } catch (e) {
      if (run === request.current) setError(errorText(e));
    } finally {
      if (run === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
    const offline = () => {
      request.current++;
      setStale(true);
      setLoading(false);
      setError("Offline. Reconnect and refresh before signing or exporting.");
    };
    window.addEventListener("offline", offline);
    return () => {
      request.current++;
      window.removeEventListener("offline", offline);
    };
  }, [id]);
  const disabled = busy || loading || stale || !navigator.onLine || !!pending();
  async function transact(
    build: (
      c: ReturnType<typeof ledgerClient>,
    ) => ReturnType<ReturnType<typeof ledgerClient>["record_batch"]>,
    kind: string,
  ) {
    if (lock.current || disabled) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await networkCheck();
      const tx = await build(ledgerClient(wallet));
      const hash = await submit(tx, {
        orderId: id,
        kind,
        contractId: CONTRACT,
      });
      setNotice(`Confirmed transaction: ${hash}`);
      setConsent(false);
      setLabel("");
      setQuantity("");
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const open = order?.status.tag === "Open" && ledgerTime < order.expiry;
  const buyer = !!wallet && wallet === order?.buyer,
    supplier = !!wallet && wallet === order?.supplier;
  const matching = batches.filter(
    (b) =>
      (filter !== "unresolved" || b.damaged + b.missing + b.awaiting > 0n) &&
      (filter !== "unpaid" || b.received > b.paid) &&
      b.label.toLowerCase().includes(search.toLowerCase()),
  );
  const visible = matching.slice((page - 1) * pageSize, page * pageSize);
  function exportFile(kind: "csv" | "json") {
    if (!order || stale) return;
    const data = statement(
      id,
      CONTRACT,
      LEDGER_CONTRACT,
      order,
      batches,
      checked,
    );
    download(
      `fulfill-${id}-reconciliation.${kind}`,
      kind === "csv" ? statementCsv(data) : statementJson(data),
      kind === "csv" ? "text/csv;charset=utf-8" : "application/json",
    );
  }
  return (
    <main
      id="main-content"
      className="section delivery-workspace"
      tabIndex={-1}
    >
      <header className="delivery-heading">
        <div>
          <span className="eyebrow">
            SHARED DELIVERY LEDGER · STELLAR TESTNET
          </span>
          <h1>
            What arrived.
            <br />
            <em>What remains.</em>
          </h1>
          <p>
            One shared record for each shipment, discrepancy and accepted-unit
            payment. Supplier declarations and buyer decisions stay attributed
            to their wallets.
          </p>
        </div>
        <Link reloadDocument className="button soft" to={`/recovery/orders/${id}`}>
          View settlement
        </Link>
      </header>
      <div className="actions">
        <button
          className="button soft"
          disabled={loading || busy}
          onClick={refresh}
        >
          {loading ? "Reading testnet…" : "Refresh shared ledger"}
        </button>
        {!wallet && (
          <button className="button dark" onClick={connect}>
            Connect wallet to contribute
          </button>
        )}
      </div>
      {error && (
        <div className="error-box" role="alert">
          {error}{" "}
          {stale &&
            "Displayed records may be stale. Signing and export are disabled."}
        </div>
      )}
      {notice && (
        <div className="ledger-notice" role="status">
          {notice}{" "}
          {notice.startsWith("Confirmed transaction:") && (
            <a
              href={`https://stellar.expert/explorer/testnet/tx/${notice.split(" ").at(-1)}`}
              target="_blank"
              rel="noreferrer"
            >
              View transaction
            </a>
          )}
        </div>
      )}
      {busy && (
        <p role="status">
          Review the transaction in your wallet. Waiting for confirmation. Do
          not submit it again.
        </p>
      )}
      {order && summary && (
        <>
          <section className="ledger-context panel">
            <div>
              <h2>Order agreement</h2>
              <code className="wrap-code">{id}</code>
              <p>
                {order.quantity_total.toString()} units at{" "}
                {formatAmount(order.unit_price)} testnet USDC each. Acceptance
                ends {utc(order.expiry)}.
              </p>
              <p>
                <strong>Your role:</strong>{" "}
                {buyer
                  ? "Buyer"
                  : supplier
                    ? "Supplier"
                    : wallet
                      ? "Read-only observer"
                      : "Not connected"}{" "}
                · <strong>Status:</strong> {order.status.tag}
                {!open && order.status.tag === "Open" ? " (expired)" : ""}
              </p>
            </div>
            <div>
              <p>
                <strong>Buyer</strong>
                <br />
                <code className="wrap-code">{order.buyer}</code>
              </p>
              <p>
                <strong>Supplier</strong>
                <br />
                <code className="wrap-code">{order.supplier}</code>
              </p>
              <small>
                Last read {checked}. Public testnet records. Do not enter
                personal, medical or confidential information.
              </small>
            </div>
          </section>
          <section className="ledger-metrics" aria-label="Order accounting">
            {[
              [
                "Sent in recorded batches",
                `${summary.allocated} / ${order.quantity_total} units`,
              ],
              ["Paid through batch ledger", `${summary.paid} units`],
              ["Total released", `${formatAmount(order.released)} USDC`],
              [
                "Still locked",
                `${formatAmount(order.deposited - order.released - order.refunded)} USDC`,
              ],
              ["Refunded", `${formatAmount(order.refunded)} USDC`],
              [
                "Not yet allocated",
                `${order.quantity_total - summary.allocated} units`,
              ],
            ].map(([name, value]) => (
              <article className="panel" key={name}>
                <span>{name}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </section>
          {order.quantity_accepted !== summary.paid && (
            <div className="ledger-notice">
              {(order.quantity_accepted - summary.paid).toString()} accepted
              units were paid directly through settlement, outside this batch
              ledger. They are not automatically assigned to a shipment. The
              contract caps all payments at the order total. Check existing
              receipts before accepting more units.
            </div>
          )}
          <section className="panel">
            <h2>The working agreement</h2>
            <ol className="ledger-steps">
              <li>
                <strong>Supplier records a shipment.</strong> Describe the goods
                without private information, allocate units and set the expected
                receipt date.
              </li>
              <li>
                <strong>Buyer reconciles the batch.</strong> Classify every unit
                as received usable, damaged, missing or awaiting. Received
                usable units are eligible for buyer-approved payment.
              </li>
              <li>
                <strong>Buyer reviews and pays.</strong> A separate wallet
                signature releases only newly accepted usable units at the fixed
                order price. Paid units cannot be reclassified.
              </li>
              <li>
                <strong>Resolve the remainder.</strong> Supplier proposes
                replacement, investigation or a revised date. Buyer updates the
                same batch when resolved. These proposals never authorize
                payment or extend the order expiry.
              </li>
            </ol>
            <p className="hint">
              Both parties' revisions remain public. This records their
              statements, not independent proof of physical delivery or
              arbitration. Refunds after expiry remain buyer-signed on the
              settlement page. Up to 100 batches per order and 500 revisions per
              batch.
            </p>
          </section>
          {supplier && open && (
            <section className="panel">
              <h2>Record a shipment</h2>
              <p>
                {(order.quantity_total - summary.allocated).toString()} units
                remain available to allocate. A new batch is an immutable
                shipment allocation; record replacements against the existing
                batch using a supplier response.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!consent) return;
                  void transact(
                    (c) =>
                      c.record_batch({
                        id: hexToBytes(id),
                        index: summary.count,
                        label: label.trim(),
                        quantity: units(quantity),
                        expected_at: unix(deadline),
                      }),
                    "record-batch",
                  );
                }}
                className="ledger-form"
              >
                <label>
                  Goods / batch reference
                  <input
                    required
                    maxLength={80}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Example: blue cartons, shipment 01"
                  />
                </label>
                <label>
                  Units sent
                  <input
                    required
                    inputMode="numeric"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="70"
                  />
                </label>
                <label>
                  Expected receipt · local time
                  <input
                    required
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    max={localInput(order.expiry)}
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  I reviewed this permanent public batch record and included no
                  private information.
                </label>
                <button
                  className="button dark"
                  disabled={
                    disabled ||
                    !consent ||
                    summary.allocated === order.quantity_total
                  }
                >
                  Sign shipment record
                </button>
              </form>
            </section>
          )}
          {!supplier && batches.length === 0 && (
            <section className="panel">
              <h2>No shipments recorded yet</h2>
              <p>
                The supplier wallet can record the first batch on this page.
                Share this page's URL with the supplier. Existing direct
                settlement receipts remain on the settlement page.
              </p>
              <button
                className="button soft"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(location.href)
                    .then(() => setNotice("Order link copied."))
                    .catch(() =>
                      setError(
                        "Copy failed. Copy the page URL from your browser.",
                      ),
                    );
                }}
              >
                Copy shared ledger link
              </button>
            </section>
          )}
          <section aria-labelledby="batches-heading">
            <div className="delivery-heading">
              <div>
                <h2 id="batches-heading">Shipment reconciliation</h2>
                <p>
                  {matching.length} matching batches. Classifications always add
                  up to the units sent.
                </p>
              </div>
              <div className="actions">
                <label>
                  Search goods
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Batch description"
                  />
                </label>
                <label>
                  Show
                  <select
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">All batches</option>
                    <option value="unresolved">Unresolved quantities</option>
                    <option value="unpaid">
                      Usable units awaiting payment
                    </option>
                  </select>
                </label>
              </div>
            </div>
            <div className="batch-list">
              {visible.map((b) => (
                <BatchCard
                  key={`${b.index}:${b.revision}`}
                  batch={b}
                  order={order}
                  buyer={buyer}
                  supplier={supplier}
                  disabled={disabled}
                  open={!!open}
                  id={id}
                  transact={transact}
                />
              ))}
            </div>
            {batches.length > 0 && matching.length === 0 && (
              <p className="panel">No batches match this search and filter.</p>
            )}
            <Pagination
              label="Delivery batches"
              page={page}
              total={matching.length}
              setPage={setPage}
            />
          </section>
          <section className="panel statement-panel">
            <h2>Reconciliation statement</h2>
            <p>
              Download every current batch, discrepancies, responses, deadlines,
              wallet authors and the order's payment totals. Exports include all
              batches, regardless of the filter or page. Revision history
              remains available on each batch.
            </p>
            <div className="actions">
              <button
                className="button dark"
                disabled={disabled}
                onClick={() => exportFile("csv")}
              >
                Download spreadsheet (CSV)
              </button>
              <button
                className="button soft"
                disabled={disabled}
                onClick={() => exportFile("json")}
              >
                Download full record (JSON)
              </button>
              <button className="button soft" onClick={() => window.print()}>
                Print this view
              </button>
            </div>
            <p className="hint">
              CSV amounts are exact atomic USDC units (7 decimals). These
              statements describe testnet declarations and settlement, not a tax
              invoice, delivery certificate or legal dispute decision. Print
              includes the currently displayed batch page.
            </p>
          </section>
        </>
      )}
    </main>
  );
}
function BatchCard({
  batch: b,
  order,
  buyer,
  supplier,
  disabled,
  open,
  id,
  transact,
}: {
  batch: Batch;
  order: Order;
  buyer: boolean;
  supplier: boolean;
  disabled: boolean;
  open: boolean;
  id: string;
  transact: (
    build: (
      c: ReturnType<typeof ledgerClient>,
    ) => ReturnType<ReturnType<typeof ledgerClient>["record_batch"]>,
    kind: string,
  ) => Promise<void>;
}) {
  const [values, setValues] = useState(
    [b.received, b.damaged, b.missing, b.awaiting].map(String),
  );
  const [reason, setReason] = useState(b.reason),
    [response, setResponse] = useState(b.response || 1),
    [deadline, setDeadline] = useState(localInput(b.expected_at));
  const [approved, setApproved] = useState(false),
    [error, setError] = useState(""),
    [history, setHistory] = useState<Batch[]>([]),
    [historyPage, setHistoryPage] = useState(0),
    [reading, setReading] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const due = b.received - b.paid;
  async function loadHistory(page: number) {
    setReading(true);
    setError("");
    try {
      const rows: Batch[] = [];
      for (
        let rev = Math.max(1, b.revision - page * 5);
        rev > Math.max(0, b.revision - (page + 1) * 5);
        rev--
      ) {
        rows.push(
          (
            await withReadTimeout(
              ledgerClient().revision({
                id: hexToBytes(id),
                index: b.index,
                revision: rev,
              }),
            )
          ).result.unwrap(),
        );
      }
      if (alive.current) {
        setHistory(rows);
        setHistoryPage(page);
      }
    } catch (e) {
      if (alive.current) setError(errorText(e));
    } finally {
      if (alive.current) setReading(false);
    }
  }
  return (
    <article
      className={`panel batch-card ${b.damaged + b.missing + b.awaiting > 0n ? "batch-unresolved" : "batch-resolved"}`}
    >
      <header className="delivery-heading">
        <div>
          <span className="eyebrow">
            BATCH {b.index + 1} · REVISION {b.revision}
          </span>
          <h3>{b.label}</h3>
        </div>
        <span className="status">
          {b.paid === b.sent
            ? "Paid in full"
            : b.damaged + b.missing > 0n
              ? "Discrepancy open"
              : b.awaiting > 0n
                ? "Awaiting delivery"
                : "Ready for payment"}
        </span>
      </header>
      <dl className="batch-counts">
        {[
          ["Sent", b.sent],
          ["Received usable", b.received],
          ["Damaged", b.damaged],
          ["Missing", b.missing],
          ["Awaiting", b.awaiting],
          ["Paid", b.paid],
        ].map(([name, n]) => (
          <div key={String(name)}>
            <dt>{name}</dt>
            <dd>{n.toString()}</dd>
          </div>
        ))}
      </dl>
      <p>
        <strong>Expected receipt:</strong> {utc(b.expected_at)} ·{" "}
        <strong>Reason:</strong> {reasons[b.reason]}
      </p>
      <p>
        <strong>Supplier response:</strong> {responses[b.response]}.{" "}
        <strong>Unpaid usable units:</strong> {due.toString()} (
        {formatAmount(due * order.unit_price)} testnet USDC).
      </p>
      <small>
        {actions[b.action]} at {utc(b.updated_at)} by{" "}
        <code className="wrap-code">{b.author}</code>
      </small>
      {error && (
        <p role="alert" className="error-box">
          {error}
        </p>
      )}
      {buyer && (
        <details className="batch-editor">
          <summary>Reconcile received quantities</summary>
          <p>
            These four categories must total {b.sent.toString()}. Saving records
            your classification; it does not move funds. You can update
            unresolved quantities later, including after expiry.
          </p>
          <form
            className="ledger-form"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const fields = validateReceipt(b, values, reason);
                setError("");
                void transact(
                  (c) =>
                    c.reconcile({
                      id: hexToBytes(id),
                      index: b.index,
                      revision: b.revision,
                      ...fields,
                    }),
                  "reconcile-batch",
                );
              } catch (e) {
                setError(errorText(e));
              }
            }}
          >
            {["Received usable", "Damaged", "Missing", "Awaiting delivery"].map(
              (name, i) => (
                <label key={name}>
                  {name}
                  <input
                    required
                    inputMode="numeric"
                    value={values[i]}
                    onChange={(e) =>
                      setValues(
                        values.map((v, j) => (j === i ? e.target.value : v)),
                      )
                    }
                  />
                </label>
              ),
            )}
            <label>
              Discrepancy reason
              <select
                value={reason}
                onChange={(e) => setReason(Number(e.target.value))}
              >
                {reasons.map((text, i) => (
                  <option key={text} value={i}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <button className="button soft" disabled={disabled}>
              Sign reconciliation
            </button>
          </form>
        </details>
      )}
      {supplier && open && (
        <details className="batch-editor">
          <summary>Respond to the buyer</summary>
          <p>
            Propose the next step for unresolved units. Only the buyer can
            change receipt classifications or release funds. Replacement
            shipments use this existing batch's units.
          </p>
          <form
            className="ledger-form"
            onSubmit={(e) => {
              e.preventDefault();
              void transact(
                (c) =>
                  c.respond({
                    id: hexToBytes(id),
                    index: b.index,
                    revision: b.revision,
                    response,
                    expected_at: unix(deadline),
                  }),
                "respond-batch",
              );
            }}
          >
            <label>
              Next step
              <select
                value={response}
                onChange={(e) => setResponse(Number(e.target.value))}
              >
                {responses.slice(1).map((text, i) => (
                  <option key={text} value={i + 1}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Expected receipt · local time
              <input
                required
                type="datetime-local"
                max={localInput(order.expiry)}
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </label>
            <button className="button soft" disabled={disabled}>
              Sign supplier response
            </button>
          </form>
        </details>
      )}
      {buyer && due > 0n && open && (
        <div className="batch-payment">
          <h4>Review accepted-unit payment</h4>
          <p>
            Release {formatAmount(due * order.unit_price)} testnet USDC for{" "}
            {due.toString()} newly accepted usable units to the supplier.
            Remaining disputed or awaited units stay unpaid. This is
            irreversible.
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
            />
            I approve this quantity and payout to the order's supplier.
          </label>
          <button
            className="button dark"
            disabled={disabled || !approved}
            onClick={() => {
              void transact(
                (c) =>
                  c.pay_batch({
                    id: hexToBytes(id),
                    index: b.index,
                    revision: b.revision,
                    sequence: order.next_sequence,
                  }),
                "pay-batch",
              );
            }}
          >
            Sign payment · {formatAmount(due * order.unit_price)} USDC
          </button>
        </div>
      )}
      {!open && due > 0n && (
        <p className="ledger-notice">
          This order is completed, refunded or expired. Unpaid usable units
          remain visible, but cannot be paid from this order. Review settlement
          with the other party.
        </p>
      )}
      <details className="batch-editor">
        <summary
          onClick={() => {
            if (!history.length && !reading) void loadHistory(0);
          }}
        >
          Wallet-authored revision history
        </summary>
        <p>
          Latest first. Each version preserves quantities, authorship and any
          payment delivery ID.
        </p>
        {reading && <p role="status">Reading revisions…</p>}
        {history.map((h) => (
          <div className="revision-row" key={h.revision}>
            <strong>
              Revision {h.revision}: {actions[h.action]}
            </strong>
            <p>
              {h.received.toString()} usable · {h.damaged.toString()} damaged ·{" "}
              {h.missing.toString()} missing · {h.awaiting.toString()} awaiting
              · {h.paid.toString()} paid
            </p>
            <p>
              {reasons[h.reason]} · {responses[h.response]} · expected{" "}
              {utc(h.expected_at)}
            </p>
            <small>
              {utc(h.updated_at)} ·{" "}
              <code className="wrap-code">{h.author}</code>
            </small>
            {h.delivery && (
              <p>
                Payment delivery ID:{" "}
                <code className="wrap-code">
                  {Array.from(h.delivery)
                    .map((n) => n.toString(16).padStart(2, "0"))
                    .join("")}
                </code>{" "}
                <Link reloadDocument to={`/recovery/orders/${id}`}>
                  Verify receipt on settlement page
                </Link>
              </p>
            )}
          </div>
        ))}
        <div className="actions">
          <button
            className="button soft"
            disabled={reading || historyPage === 0}
            onClick={() => void loadHistory(historyPage - 1)}
          >
            Newer revisions
          </button>
          <button
            className="button soft"
            disabled={reading || (historyPage + 1) * 5 >= b.revision}
            onClick={() => void loadHistory(historyPage + 1)}
          >
            Older revisions
          </button>
        </div>
      </details>
    </article>
  );
}

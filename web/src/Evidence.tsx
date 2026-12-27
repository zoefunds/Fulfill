import { useEffect, useState } from "react";
import { Buffer } from "buffer";
import { ArrowRight, ExternalLink, RefreshCcw } from "lucide-react";
import type { Claim, OraclePolicy, Order } from "./oracle-bindings";
import { formatAmount, hexToBytes, randomId } from "./domain/money";
import { withReadTimeout } from "./domain/readTimeout";
import {
  readRelayerProgress,
  relayerPhase,
  type RelayerProgress,
} from "./stellar/relayer";
import {
  ASSET_CODE,
  networkCheck,
  pending,
  server,
  submit,
  TOKEN,
} from "./stellar/client";
import {
  EVIDENCE_HOSTS,
  makeManifest,
  ORACLE_CONTRACT,
  oracleClient,
  parseManifest,
  SAMPLE_EVIDENCE_DELIVERY,
  SAMPLE_EVIDENCE_ORDER,
  TEST_ORACLE,
} from "./stellar/oracle";

type Snapshot = {
  order: Order;
  policy: OraclePolicy;
  claim: Claim | null;
  ledgerTime: bigint;
  orderId: string;
  deliveryId: string;
};
const message = (error: unknown) =>
  error instanceof Error ? error.message : "The testnet request failed.";
// The generated binding declares Buffer, while the SDK accepts Uint8Array bytes.
const hex = (id: string) => hexToBytes(id) as unknown as Buffer;

export function Evidence({
  wallet,
  connect,
}: {
  wallet: string;
  connect: () => void;
}) {
  const query = new URLSearchParams(window.location.search);
  const [orderId, setOrderId] = useState(query.get("order") ?? "");
  const [deliveryId, setDeliveryId] = useState(query.get("delivery") ?? "");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [links, setLinks] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reviewEnd, setReviewEnd] = useState("");
  const [consent, setConsent] = useState(false);
  const [settleQuantity, setSettleQuantity] = useState("");
  const [settleConsent, setSettleConsent] = useState(false);
  const [verdictId, setVerdictId] = useState(query.get("assessment") ?? "");
  const [receiptMessage, setReceiptMessage] = useState("");
  const [workerProgress, setWorkerProgress] = useState<RelayerProgress | null>(
    null,
  );
  const [workerNotice, setWorkerNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [transactionHash, setTransactionHash] = useState(() => {
    const candidate = query.get("tx") || "";
    return /^[0-9a-f]{64}$/i.test(candidate) ? candidate : "";
  });
  const [notice, setNotice] = useState(() =>
    /^[0-9a-f]{64}$/i.test(query.get("tx") || "")
      ? "A transaction hash was included in this link. Verify its status on Stellar."
      : "",
  );
  useEffect(() => {
    setConsent(false);
    setSettleConsent(false);
  }, [wallet]);
  useEffect(() => {
    let active = true;
    setWorkerProgress(null);
    if (!snapshot?.claim) {
      setWorkerNotice("");
      return () => {
        active = false;
      };
    }
    setWorkerNotice("Checking hosted worker progress…");
    void readRelayerProgress(snapshot.orderId, snapshot.deliveryId)
      .then((result) => {
        if (active) {
          setWorkerProgress(result);
          setWorkerNotice("");
        }
      })
      .catch(() => {
        if (active)
          setWorkerNotice(
            "Hosted progress is unavailable. The claim remains readable on Stellar.",
          );
      });
    return () => {
      active = false;
    };
  }, [snapshot]);

  async function read(): Promise<Snapshot> {
    const id = orderId.trim().toLowerCase(),
      delivery = deliveryId.trim().toLowerCase();
    const orderBytes = hex(id),
      deliveryBytes = hex(delivery);
    const current = await withReadTimeout(
      (async () => {
        await networkCheck();
        const c = oracleClient(wallet || undefined);
        if ((await c.token()).result !== TOKEN)
          throw Error(
            "The sandbox token does not match configured testnet USDC.",
          );
        const [orderResult, policyResult, claimResult, ledger] =
          await Promise.all([
            c.get_order({ id: orderBytes }),
            c.get_oracle_policy({ id: orderBytes }),
            c.get_claim({ id: orderBytes, delivery_id: deliveryBytes }),
            server.getLatestLedger(),
          ]);
        const policy = policyResult.result;
        if (!policy)
          throw Error("This order has not opted into a trusted oracle.");
        return {
          order: orderResult.result.unwrap(),
          policy,
          claim: claimResult.result ?? null,
          ledgerTime: BigInt(ledger.closeTime),
          orderId: id,
          deliveryId: delivery,
        };
      })(),
    );
    setSnapshot(current);
    return current;
  }
  async function refresh() {
    setBusy(true);
    setError("");
    setNotice("");
    setSnapshot(null);
    setReceiptMessage("");
    setSettleConsent(false);
    setConsent(false);
    try {
      await read();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function send(kind: "supplier" | "buyer") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!snapshot) throw Error("Load the order and delivery first.");
      if (!wallet) throw Error("Connect the signing wallet first.");
      if (!consent)
        throw Error(
          "Confirm that the links are public and contain no private information.",
        );
      const current = await read();
      if (current.policy.oracle !== TEST_ORACLE)
        throw Error(
          "This sandbox operator does not serve the oracle selected by this order.",
        );
      if (
        current.order.status.tag !== "Open" ||
        current.ledgerTime >= current.order.expiry
      )
        throw Error("The order is not open for evidence.");
      const c = oracleClient(wallet);
      const id = hex(current.orderId),
        delivery = hex(current.deliveryId);
      let tx;
      if (kind === "supplier") {
        if (wallet !== current.order.supplier)
          throw Error("Connect the supplier wallet to open a claim.");
        if (current.claim) throw Error("This delivery already has a claim.");
        if (
          !/^\d+$/.test(quantity) ||
          BigInt(quantity) < 1n ||
          BigInt(quantity) >
            current.order.quantity_total - current.order.quantity_accepted
        )
          throw Error("Enter a whole quantity within the remaining units.");
        const end = Math.floor(new Date(reviewEnd).getTime() / 1000);
        if (
          !Number.isSafeInteger(end) ||
          BigInt(end) <
            current.ledgerTime + current.policy.min_review_seconds ||
          BigInt(end) >= current.order.expiry
        )
          throw Error(
            "Choose a review end after the minimum review period and before order expiry.",
          );
        const { manifest } = makeManifest(links);
        tx = await c.open_claim({
          id,
          delivery_id: delivery,
          sequence: current.order.next_sequence,
          quantity: BigInt(quantity),
          supplier_manifest: manifest,
          review_ends: BigInt(end),
        });
      } else {
        if (wallet !== current.order.buyer)
          throw Error("Connect the buyer wallet to submit counterevidence.");
        if (!current.claim)
          throw Error("The supplier must open a claim first.");
        if (
          current.claim.sequence !== current.order.next_sequence ||
          current.ledgerTime >= current.claim.review_ends
        )
          throw Error("The claim is stale or the review period has closed.");
        const { manifest } = makeManifest(
          links,
          parseManifest(current.claim.supplier_manifest),
        );
        tx = await c.submit_counter_evidence({
          id,
          delivery_id: delivery,
          buyer_manifest: manifest,
        });
      }
      const hash = await submit(tx, {
        orderId: current.orderId,
        deliveryId: current.deliveryId,
        contractId: ORACLE_CONTRACT,
        kind: kind === "supplier" ? "claim" : "counterevidence",
      });
      setTransactionHash(hash);
      setNotice(`Confirmed testnet transaction: ${hash}`);
      setConsent(false);
      setLinks("");
      await read();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function settle(kind: "accept" | "refund") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!snapshot || !wallet)
        throw Error("Load the order and connect the buyer wallet first.");
      if (!settleConsent)
        throw Error("Confirm the settlement terms before signing.");
      const current = await read();
      if (wallet !== current.order.buyer)
        throw Error("Only the buyer can sign this action.");
      if (current.order.status.tag !== "Open")
        throw Error("This order is no longer open.");
      const expired = current.ledgerTime >= current.order.expiry;
      if ((kind === "refund") !== expired) {
        setSettleConsent(false);
        throw Error(
          "The order's expiry status has changed. Review the refreshed order.",
        );
      }
      const c = oracleClient(wallet);
      let tx;
      if (kind === "accept") {
        if (
          !/^\d+$/.test(settleQuantity) ||
          BigInt(settleQuantity) < 1n ||
          BigInt(settleQuantity) >
            current.order.quantity_total - current.order.quantity_accepted
        )
          throw Error("Enter a whole quantity within the remaining units.");
        tx = await c.accept_delivery({
          id: hex(current.orderId),
          delivery_id: hex(current.deliveryId),
          sequence: current.order.next_sequence,
          quantity: BigInt(settleQuantity),
        });
      } else tx = await c.refund_expired({ id: hex(current.orderId) });
      const hash = await submit(tx, {
        orderId: current.orderId,
        contractId: ORACLE_CONTRACT,
        deliveryId: kind === "accept" ? current.deliveryId : undefined,
        sequence:
          kind === "accept"
            ? current.order.next_sequence.toString()
            : undefined,
        kind,
      });
      setTransactionHash(hash);
      setNotice(`Confirmed testnet transaction: ${hash}`);
      setSettleConsent(false);
      setSettleQuantity("");
      await read();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function findOracleReceipt() {
    setBusy(true);
    setReceiptMessage("");
    setError("");
    try {
      if (!snapshot) throw Error("Load the order and delivery first.");
      const verdict = verdictId.trim().replace(/^0x/i, "");
      if (!/^[0-9a-f]{64}$/i.test(verdict))
        throw Error("Enter a 64-character assessment transaction hash.");
      const receipt = await withReadTimeout(
        (async () => {
          await networkCheck();
          const client = oracleClient();
          if ((await client.token()).result !== TOKEN)
            throw Error(
              "The sandbox token does not match configured testnet USDC.",
            );
          return (await client.get_oracle_receipt({ verdict_id: hex(verdict) }))
            .result;
        })(),
      );
      if (!receipt) {
        setReceiptMessage(
          "No oracle acceptance is recorded for this verdict ID in the sandbox contract.",
        );
      } else if (
        Buffer.from(receipt.order_id).toString("hex") !== snapshot.orderId ||
        Buffer.from(receipt.delivery_id).toString("hex") !== snapshot.deliveryId
      ) {
        setReceiptMessage(
          "An oracle receipt exists, but it belongs to another order or delivery.",
        );
      } else {
        setReceiptMessage(
          `The oracle accepted ${receipt.quantity} units for this order and delivery at sequence ${receipt.sequence}. This receipt does not verify the GenLayer verdict or physical delivery.`,
        );
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const changeId = (setter: (value: string) => void, value: string) => {
    setter(value);
    setSnapshot(null);
    setError("");
    setNotice("");
    setTransactionHash("");
    setSettleConsent(false);
    setConsent(false);
    setReceiptMessage("");
  };
  return (
    <main id="main-content" tabIndex={-1} className="section">
      <div className="detail-top">
        <div>
          <span className="eyebrow">STELLAR TESTNET · EXPERIMENTAL</span>
          <h1>
            Review delivery <em>evidence.</em>
          </h1>
          <p>
            Read a claim or submit public evidence to the separate
            trusted-oracle sandbox. Standard buyer-controlled orders do not
            support this workflow and cannot be converted after creation.
          </p>
        </div>
      </div>
      <div className="risk-note">
        <p>
          <strong>Testnet experiment.</strong> The relayer uses an operator-run
          testnet worker and may not process a claim. It has authority to
          release funds and can be wrong or compromised. A model verdict does
          not prove physical delivery. Do not use real funds or private
          information.
        </p>
      </div>
      <div className="detail-grid evidence-layout">
        <div>
          <div className="panel terms">
            <h2>Find an evidence claim</h2>
            <p className="muted">
              Enter an order and delivery ID from the oracle-enabled sandbox
              contract. Buyer-only orders use a different contract.
            </p>
            <label htmlFor="evidence-order">Order ID</label>
            <input
              id="evidence-order"
              disabled={busy}
              value={orderId}
              onChange={(e) => changeId(setOrderId, e.target.value)}
              spellCheck={false}
            />
            <label htmlFor="evidence-delivery">Delivery ID</label>
            <input
              id="evidence-delivery"
              disabled={busy}
              value={deliveryId}
              onChange={(e) => changeId(setDeliveryId, e.target.value)}
              spellCheck={false}
            />
            <button
              className="button soft"
              disabled={busy}
              onClick={() => changeId(setDeliveryId, randomId())}
            >
              Generate a delivery ID
            </button>
            <p className="hint">
              Share the order ID and delivery ID with the other party. Keep the
              same delivery ID when checking a pending transaction.
            </p>
            <div className="evidence-actions">
              <button
                className="button dark"
                disabled={busy}
                onClick={() => void refresh()}
              >
                {busy ? "Reading testnet…" : "Load claim"}{" "}
                <ArrowRight size={16} />
              </button>
              <button
                className="button soft"
                disabled={busy}
                onClick={() => {
                  setOrderId(SAMPLE_EVIDENCE_ORDER);
                  setDeliveryId(SAMPLE_EVIDENCE_DELIVERY);
                  setSnapshot(null);
                  setError("");
                  setNotice("");
                  setTransactionHash("");
                  setSettleConsent(false);
                  setConsent(false);
                }}
              >
                Use confirmed sample IDs
              </button>
            </div>
            <p className="hint">
              The sample is a real testnet claim with neutral example pages, not
              proof of delivery.
            </p>
          </div>
          {error && (
            <p className="error-box" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="notice-inline" role="status">
              {notice}
              {transactionHash && (
                <>
                  {" "}
                  <a
                    href={`https://stellar.expert/explorer/testnet/tx/${transactionHash}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View on Stellar Expert <ExternalLink size={14} />
                  </a>
                </>
              )}
            </p>
          )}
          {snapshot && (
            <div className="panel terms">
              <h2>Evidence review status</h2>
              <p>
                <strong>
                  {!snapshot.claim
                    ? "Waiting for a supplier claim"
                    : snapshot.order.status.tag !== "Open"
                      ? "Order is closed"
                      : snapshot.claim.sequence !== snapshot.order.next_sequence
                        ? "Claim is no longer current"
                        : snapshot.ledgerTime >= snapshot.order.expiry
                          ? "Order has expired"
                          : snapshot.ledgerTime < snapshot.claim.review_ends
                            ? "Evidence review window is open"
                            : "Evidence review window has closed"}
                </strong>
              </p>
              <p>
                {!snapshot.claim
                  ? "The supplier must submit a claim for this delivery ID before evidence can be assessed."
                  : snapshot.order.status.tag !== "Open" ||
                      snapshot.claim.sequence !==
                        snapshot.order.next_sequence ||
                      snapshot.ledgerTime >= snapshot.order.expiry
                    ? "The current contract state cannot establish whether GenLayer assessed this claim. Check the order and any oracle receipt before taking further action."
                    : snapshot.ledgerTime < snapshot.claim.review_ends
                      ? "The buyer may submit counterevidence before the review closes. Fulfill’s worker waits until the window closes before starting assessment."
                      : "The testnet worker may now process an eligible claim. A closed window does not mean assessment or payment has happened; check the worker report and the on-chain receipt."}
              </p>
              <p className="hint">
                Status is based on the last Stellar testnet read. Refresh to
                check again. Worker progress is an operator report, not proof of
                the verdict or payment.
              </p>
              {snapshot.claim && (
                <div className="worker-report">
                  <h3>Hosted worker report</h3>
                  {workerNotice && <p role="status">{workerNotice}</p>}
                  {workerProgress && (
                    <>
                      {workerProgress.worker && (
                        <p role="status">
                          {workerProgress.worker.paused
                            ? "The hosted worker is paused; processing is delayed. "
                            : workerProgress.worker.needsAttention
                              ? "The hosted worker reported an error and needs operator attention. "
                              : workerProgress.worker.stale
                                ? "The hosted worker has not reported a recent check; progress may be delayed. "
                                : "The hosted worker reported a recent check. "}
                          {workerProgress.worker.lastCheckAt !== null &&
                            `Last reported check: ${new Date(workerProgress.worker.lastCheckAt).toLocaleString()}. Refresh this page to check again.`}
                        </p>
                      )}
                      <p>
                        {workerProgress.found
                          ? relayerPhase[workerProgress.phase ?? ""]
                          : "This claim has not been reported by the worker. It may be delayed or outside its queue."}
                      </p>
                      {workerProgress.phase === "no_payment" && (
                        <p className="hint">
                          The worker did not release funds for this assessment.
                          This report does not distinguish an unsupported result
                          from an inconclusive one and is not proof of the final
                          verdict. Check the assessment and on-chain receipt.
                          The buyer can still review the order and, when allowed
                          by its contract, sign acceptance or an expiry refund.
                        </p>
                      )}
                      {workerProgress.phase === "settled" && (
                        <p className="hint">
                          Verify the reported transaction and oracle receipt on
                          Stellar before treating this claim as paid.
                        </p>
                      )}
                      {workerProgress.caseAddress && (
                        <p>
                          GenLayer case:{" "}
                          <code>{workerProgress.caseAddress}</code>
                        </p>
                      )}
                      {workerProgress.assessmentHash && (
                        <>
                          <p>
                            Assessment:{" "}
                            <code>{workerProgress.assessmentHash}</code>
                          </p>
                          <button
                            type="button"
                            className="button soft"
                            onClick={() => {
                              setVerdictId(workerProgress.assessmentHash ?? "");
                              setReceiptMessage("");
                            }}
                          >
                            Use assessment for receipt lookup
                          </button>
                        </>
                      )}
                      {workerProgress.transactionHash && (
                        <p>
                          <a
                            className="text-link"
                            href={`https://stellar.expert/explorer/testnet/tx/${workerProgress.transactionHash}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Verify reported payment on Stellar Expert
                          </a>
                        </p>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="button soft"
                    disabled={busy}
                    onClick={() => void refresh()}
                  >
                    Refresh claim and worker report <RefreshCcw size={16} />
                  </button>
                </div>
              )}
            </div>
          )}
          {snapshot && (
            <div className="panel terms">
              <h2>On-chain claim</h2>
              <dl>
                <div>
                  <dt>Order status</dt>
                  <dd>{snapshot.order.status.tag}</dd>
                </div>
                <div>
                  <dt>Buyer</dt>
                  <dd>
                    <code>{snapshot.order.buyer}</code>
                  </dd>
                </div>
                <div>
                  <dt>Supplier</dt>
                  <dd>
                    <code>{snapshot.order.supplier}</code>
                  </dd>
                </div>
                <div>
                  <dt>Trusted oracle</dt>
                  <dd>
                    <code>{snapshot.policy.oracle}</code>
                  </dd>
                </div>
                <div>
                  <dt>Minimum review period</dt>
                  <dd>
                    {snapshot.policy.min_review_seconds.toString()} seconds
                  </dd>
                </div>
                <div>
                  <dt>Current sequence</dt>
                  <dd>{snapshot.order.next_sequence.toString()}</dd>
                </div>
                <div>
                  <dt>Remaining units</dt>
                  <dd>
                    {(
                      snapshot.order.quantity_total -
                      snapshot.order.quantity_accepted
                    ).toString()}
                  </dd>
                </div>
                <div>
                  <dt>Deposited</dt>
                  <dd>
                    {formatAmount(snapshot.order.deposited)} {ASSET_CODE}
                  </dd>
                </div>
                <div>
                  <dt>Released</dt>
                  <dd>
                    {formatAmount(snapshot.order.released)} {ASSET_CODE}
                  </dd>
                </div>
                <div>
                  <dt>Refunded</dt>
                  <dd>
                    {formatAmount(snapshot.order.refunded)} {ASSET_CODE}
                  </dd>
                </div>
                <div>
                  <dt>Remaining funds</dt>
                  <dd>
                    {formatAmount(
                      snapshot.order.deposited -
                        snapshot.order.released -
                        snapshot.order.refunded,
                    )}{" "}
                    {ASSET_CODE}
                  </dd>
                </div>
                <div>
                  <dt>Expiry</dt>
                  <dd>
                    {new Date(
                      Number(snapshot.order.expiry) * 1000,
                    ).toUTCString()}
                  </dd>
                </div>
                <div>
                  <dt>Claim</dt>
                  <dd>
                    {snapshot.claim
                      ? `${snapshot.claim.quantity} units · sequence ${snapshot.claim.sequence}`
                      : "No claim for this delivery ID"}
                  </dd>
                </div>
                {snapshot.claim && (
                  <>
                    <div>
                      <dt>Review closes</dt>
                      <dd>
                        {new Date(
                          Number(snapshot.claim.review_ends) * 1000,
                        ).toUTCString()}{" "}
                        {snapshot.ledgerTime >= snapshot.claim.review_ends
                          ? "(closed)"
                          : "(open)"}
                      </dd>
                    </div>
                    <div>
                      <dt>Supplier manifest</dt>
                      <dd>
                        <code>{snapshot.claim.supplier_manifest}</code>
                      </dd>
                    </div>
                    <div>
                      <dt>Buyer manifest</dt>
                      <dd>
                        <code>
                          {snapshot.claim.buyer_manifest ??
                            "No counterevidence submitted"}
                        </code>
                      </dd>
                    </div>
                  </>
                )}
              </dl>
              <p className="hint">
                These are live contract values at the latest read. Refresh
                before taking action.
              </p>
            </div>
          )}
          {snapshot && (
            <div className="panel terms">
              <h2>Oracle receipt lookup</h2>
              <p className="muted">
                Enter a GenLayer assessment transaction hash to check whether
                the trusted oracle recorded an acceptance for this order and
                delivery on Stellar testnet.
              </p>
              <label htmlFor="verdict-id">Assessment transaction hash</label>
              <input
                id="verdict-id"
                disabled={busy}
                value={verdictId}
                onChange={(e) => {
                  setVerdictId(e.target.value);
                  setReceiptMessage("");
                }}
                spellCheck={false}
              />
              <button
                className="button soft"
                disabled={busy}
                onClick={() => void findOracleReceipt()}
              >
                Check oracle receipt <ArrowRight size={16} />
              </button>
              {receiptMessage && <p role="status">{receiptMessage}</p>}
              <p className="hint">
                The oracle can sign independently. This lookup verifies only the
                contract receipt, not the underlying evidence or verdict.
              </p>
            </div>
          )}
        </div>
        <aside>
          {snapshot && (
            <div className="panel action-card">
              <span className="eyebrow">BUYER SETTLEMENT</span>
              <h2>
                {snapshot.ledgerTime >= snapshot.order.expiry
                  ? "Refund the remainder"
                  : "Accept delivery"}
              </h2>
              <p className="muted">
                The buyer may sign an acceptance before expiry or a refund after
                expiry. Acceptance pays the supplier immediately and can
                supersede an open evidence claim.
              </p>
              {snapshot.ledgerTime < snapshot.order.expiry && (
                <>
                  <label htmlFor="settle-quantity">Units to accept</label>
                  <input
                    id="settle-quantity"
                    inputMode="numeric"
                    disabled={busy}
                    value={settleQuantity}
                    onChange={(e) => {
                      setSettleQuantity(e.target.value);
                      setSettleConsent(false);
                    }}
                  />
                  <p className="hint">
                    The delivery ID above identifies this acceptance and cannot
                    pay twice.
                  </p>
                  <div className="summary-row">
                    <span>Supplier receives</span>
                    <strong>
                      {/^\d+$/.test(settleQuantity) &&
                      BigInt(settleQuantity) <=
                        snapshot.order.quantity_total -
                          snapshot.order.quantity_accepted
                        ? `${formatAmount(BigInt(settleQuantity) * snapshot.order.unit_price)} ${ASSET_CODE}`
                        : "Enter a valid quantity"}
                    </strong>
                  </div>
                </>
              )}
              <label className="check">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={settleConsent}
                  onChange={(e) => setSettleConsent(e.target.checked)}
                />
                <span>
                  I understand this buyer-signed action is irreversible.
                </span>
              </label>
              {!wallet ? (
                <button className="button dark wide" onClick={connect}>
                  Connect buyer wallet <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  className="button dark wide"
                  disabled={
                    busy || snapshot.order.status.tag !== "Open" || !!pending()
                  }
                  onClick={() =>
                    void settle(
                      snapshot.ledgerTime >= snapshot.order.expiry
                        ? "refund"
                        : "accept",
                    )
                  }
                >
                  {snapshot.ledgerTime >= snapshot.order.expiry
                    ? "Sign refund"
                    : "Sign acceptance"}{" "}
                  <ArrowRight size={16} />
                </button>
              )}
            </div>
          )}
          <div className="panel action-card">
            <span className="eyebrow">PUBLIC TESTNET EVIDENCE</span>
            <h2>Submit evidence</h2>
            <p className="muted">
              One URL per line. Frontend hosts:{" "}
              {EVIDENCE_HOSTS.length
                ? EVIDENCE_HOSTS.join(", ")
                : "none configured"}
              . The worker must separately approve each host. Up to six distinct
              links can be included across both parties; image support is
              limited to two direct images. Links and manifests are public on
              chain. The hosted worker currently accepts example.org,
              example.net, raw.githubusercontent.com and fulfill-topaz.vercel.app.
              The frontend
              host list alone does not guarantee the worker accepts a link.
            </p>
            <p className="hint">
              For a public GitHub file, open the file and copy its Raw link. Use
              a commit-specific link so the referenced bytes do not change.
              Private repositories, GitHub page links, and links with query
              strings are not supported. Never include personal or confidential
              information. A public file can be fabricated and is not proof of
              delivery. Direct PNG, JPEG and WebP images up to 1 MB may be
              assessed; other files and authenticated sites are not supported.
            </p>
            <label htmlFor="evidence-links">Public HTTPS URLs</label>
            <textarea
              id="evidence-links"
              disabled={busy}
              rows={5}
              value={links}
              onChange={(e) => {
                setLinks(e.target.value);
                setConsent(false);
              }}
              placeholder="One public HTTPS URL per line"
            />
            <label htmlFor="claim-quantity">Supplier claim quantity</label>
            <input
              id="claim-quantity"
              disabled={busy}
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <label htmlFor="review-end">Supplier review end · local time</label>
            <input
              id="review-end"
              disabled={busy}
              type="datetime-local"
              value={reviewEnd}
              onChange={(e) => setReviewEnd(e.target.value)}
            />
            <label className="check">
              <input
                type="checkbox"
                disabled={busy}
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                I understand these links and their contents are public and
                contain no personal information, credentials, or confidential
                documents.
              </span>
            </label>
            {!wallet ? (
              <button className="button dark wide" onClick={connect}>
                Connect wallet <ArrowRight size={16} />
              </button>
            ) : (
              <>
                <p className="hint">
                  Connected: <code>{wallet}</code>
                </p>
                <button
                  className="button dark wide"
                  disabled={
                    busy || !snapshot || !!snapshot.claim || !!pending()
                  }
                  onClick={() => void send("supplier")}
                >
                  Sign supplier claim <ArrowRight size={16} />
                </button>
                <button
                  className="button soft wide"
                  disabled={busy || !snapshot?.claim || !!pending()}
                  onClick={() => void send("buyer")}
                >
                  Sign buyer counterevidence <ArrowRight size={16} />
                </button>
              </>
            )}
            <p className="hint">
              The buyer may replace counterevidence until review closes. The
              supplier and buyer must use their own wallets. Transactions are
              checked against current testnet state before signing.
            </p>
            <a
              className="text-link"
              href={`https://stellar.expert/explorer/testnet/contract/${ORACLE_CONTRACT}`}
              target="_blank"
              rel="noreferrer"
            >
              View sandbox contract <ExternalLink size={14} />
            </a>
          </div>
        </aside>
      </div>
    </main>
  );
}

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { Order } from "./v2-bindings";
import { scValToNative } from "@stellar/stellar-sdk";
import { verifySettlementV2, V2_CONTRACT } from "./stellar/settlementV2";
import { formatAmount, hexToBytes } from "./domain/money";
import { withReadTimeout } from "./domain/readTimeout";
import { readSavedOrders, saveVerifiedOrders } from "./domain/savedOrders";
import {
  CONTRACT,
  networkCheck,
  server,
  testnetAccountActivity,
  testnetFunds,
} from "./stellar/client";
import { Pagination, pageSize } from "./components/Pagination";

type Row = { id: string; contract: string; order: Order };
type Funds = Awaited<ReturnType<typeof testnetFunds>>;
type Activity = Awaited<ReturnType<typeof testnetAccountActivity>>;
const ids = [V2_CONTRACT];
const savedContracts = [CONTRACT, V2_CONTRACT];
const asHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export function Profile({
  wallet,
  connect,
}: {
  wallet: string;
  connect: () => void;
}) {
  const [funds, setFunds] = useState<Funds | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [lookup, setLookup] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderPage, setOrderPage] = useState(1);
  const [assetPage, setAssetPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const request = useRef(0);
  async function load(account: string, extra = "") {
    const version = ++request.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await withReadTimeout(
        (async () => {
          await networkCheck();
          const [balance, activityResult] = await Promise.all([
            testnetFunds(account),
            testnetAccountActivity(account).catch(() => null),
          ]);
          const reader = await verifySettlementV2();
          let eventFailure = false;
          let eventCount = 0;
          const candidates = new Map<
            string,
            { id: string; contract: string }
          >();
          for (const row of readSavedOrders(account, savedContracts).filter(
            (row) => row.contract === V2_CONTRACT,
          ))
            candidates.set(`${row.contract}:${row.id}`, row);
          try {
            const health = await server.getHealth();
            const events = await server.getEvents({
              startLedger: Math.max(
                health.oldestLedger,
                health.latestLedger - 1000,
              ),
              filters: [
                {
                  type: "contract",
                  contractIds: ids,
                },
              ],
              limit: 100,
            });
            eventCount = events.events.length;
            for (const event of events.events) {
              const contract = event.contractId?.contractId();
              if (
                !contract ||
                contract !== V2_CONTRACT ||
                event.topic.length !== 3
              )
                continue;
              const [namespace, version, bytes] = event.topic.map((value) =>
                scValToNative(value),
              );
              if (
                namespace === "settlement" &&
                version === "v2" &&
                bytes instanceof Uint8Array &&
                bytes.length === 32
              ) {
                const id = asHex(bytes);
                candidates.set(`${contract}:${id}`, { id, contract });
              }
            }
          } catch {
            eventFailure = true;
          }
          if (extra) {
            const normalized = extra.trim().toLowerCase();
            hexToBytes(normalized);
            for (const contract of ids)
              candidates.set(`${contract}:${normalized}`, {
                id: normalized,
                contract,
              });
          }
          const candidatesList = [...candidates.values()];
          const checks = await Promise.allSettled(
            candidatesList.map(async ({ id, contract }) => {
              const c = reader;
              const order = (
                await c.get_order({ id: hexToBytes(id) })
              ).result.unwrap();
              return {
                id,
                contract,
                order,
              };
            }),
          );
          const found = checks.flatMap((check) =>
            check.status === "fulfilled" &&
            (check.value.order.terms.buyer === account ||
              check.value.order.terms.supplier === account ||
              check.value.order.terms.arbitrator === account)
              ? [check.value]
              : [],
          );
          return {
            balance,
            activity: activityResult,
            found,
            count: eventCount,
            eventFailure,
            failed: checks.filter((c) => c.status === "rejected").length,
            manual: !!extra,
          };
        })(),
      );
      if (version !== request.current) return;
      setFunds(result.balance);
      setActivity(result.activity);
      setRows(result.found);
      setOrderPage(1);
      setAssetPage(1);
      setActivityPage(1);
      saveVerifiedOrders(
        account,
        result.found.map(({ id, contract }) => ({ id, contract })),
        savedContracts,
      );
      setNotice(
        `${result.eventFailure ? "Recent order discovery is unavailable." : "Showing matching orders from the last 1,000 ledgers, subject to RPC retention and the 100-event limit."}${result.count >= 100 ? " The event limit was reached; some orders may be missing." : ""}${result.failed ? " Some order reads were unavailable or did not exist; results may be incomplete." : ""}${result.manual ? " The supplied ID was checked against the current order contract." : ""} Up to 50 verified IDs may be remembered in this browser and are checked again on chain. Older orders can be checked by ID below.`,
      );
    } catch (e) {
      if (version !== request.current) return;
      setFunds(null);
      setActivity(null);
      setRows([]);
      setError(
        e instanceof Error ? e.message : "Could not load profile from testnet.",
      );
    } finally {
      if (version === request.current) setBusy(false);
    }
  }
  useEffect(() => {
    setFunds(null);
    setActivity(null);
    setRows([]);
    setNotice("");
    setError("");
    if (wallet) void load(wallet);
    else {
      request.current += 1;
      setBusy(false);
    }
    return () => {
      request.current += 1;
    };
  }, [wallet]);
  return (
    <main id="main-content" tabIndex={-1} className="section profile-page">
      <span className="eyebrow">STELLAR TESTNET · WALLET PROFILE</span>
      <h1>
        Your wallet, <em>in one place.</em>
      </h1>
      <p>
        Review your public account and find buyer, supplier or arbitrator
        orders. This page never holds your secret key.
      </p>
      <p className="hint">
        Looking for an earlier funded record?{" "}
        <Link reloadDocument className="text-link" to="/recovery">
          Open existing-fund recovery
        </Link>
        .
      </p>
      {!wallet ? (
        <div className="panel small-panel">
          <h2>Connect your wallet</h2>
          <p>
            Connect an authorized Varial wallet on Stellar testnet to see its
            profile.
          </p>
          <button className="button dark" onClick={connect}>
            Connect wallet
          </button>
        </div>
      ) : (
        <>
          <div className="panel terms">
            <h2>Connected account</h2>
            <p>
              <code>{wallet}</code>
            </p>
            <p>
              {funds
                ? funds.active
                  ? `XLM: ${funds.xlm} · USDC: ${funds.usdc ?? "Trustline not added"}`
                  : "Account not yet active. Get testnet XLM to activate it."
                : busy
                  ? "Loading balances…"
                  : "Balances unavailable."}
            </p>
            <p>
              <a
                className="text-link"
                href={`https://stellar.expert/explorer/testnet/account/${wallet}`}
                target="_blank"
                rel="noreferrer"
              >
                View account on Stellar Expert
              </a>{" "}
              ·{" "}
              <Link reloadDocument to="/faucet">
                Get test funds
              </Link>
            </p>
            <button
              className="button soft"
              disabled={busy}
              onClick={() => void load(wallet)}
            >
              Refresh profile
            </button>
          </div>
          {funds?.active && (
            <section className="section profile-section">
              <h2>Assets and trustlines</h2>
              <p>
                Balances returned by Stellar testnet Horizon. Asset codes can be
                reused by different issuers, so check the issuer before relying
                on an asset.
              </p>
              {funds.assets.length === 0 ? (
                <p>No asset balances were returned.</p>
              ) : (
                <ul>
                  {funds.assets
                    .slice((assetPage - 1) * pageSize, assetPage * pageSize)
                    .map((asset, index) => (
                      <li key={`${asset.name}:${asset.issuer ?? index}`}>
                        <strong>{asset.name}</strong>: {asset.balance}
                        {asset.issuer && (
                          <>
                            {" "}
                            · issuer <code>{asset.issuer}</code>
                          </>
                        )}
                        {asset.authorized === false && " · not authorized"}
                      </li>
                    ))}
                </ul>
              )}
              <Pagination
                label="Asset"
                page={assetPage}
                total={funds.assets.length}
                setPage={setAssetPage}
              />
            </section>
          )}
          <section className="section profile-section">
            <h2>Orders linked to this wallet</h2>
            <p>
              Orders are included only after reading the contract and matching
              your wallet as buyer, supplier or arbitrator. Discovery uses
              recent events and locally remembered IDs, so this is not a
              complete history. Use the lookup below to check an older order by
              ID.
            </p>
            {busy && <p role="status">Checking Stellar testnet…</p>}
            {error && (
              <p role="alert" className="error-box">
                {error}
              </p>
            )}
            {notice && <p className="hint">{notice}</p>}
            {!busy && !error && rows.length === 0 && (
              <p>
                No matching orders found in the checked range. Search by order
                ID to check older orders.
              </p>
            )}
            <div className="profile-orders">
              {rows
                .slice((orderPage - 1) * pageSize, orderPage * pageSize)
                .map(({ id, contract, order }) => (
                  <article
                    className="panel profile-order"
                    key={`${contract}:${id}`}
                  >
                    <span className="profile-order-type">AGREED TERMS</span>
                    <h3>
                      {order.terms.buyer === wallet
                        ? "Buyer"
                        : order.terms.supplier === wallet
                          ? "Supplier"
                          : "Arbitrator"}{" "}
                      ·{" "}
                      {order.deposited === order.released + order.refunded
                        ? "Settled"
                        : order.agreed
                          ? "In progress"
                          : "Awaiting supplier"}
                    </h3>
                    <p>
                      <code>{id}</code>
                    </p>
                    <p>
                      {order.terms.quantity.toString()} units · {order.batches}{" "}
                      deliveries
                    </p>
                    <p>
                      {formatAmount(order.released)} USDC paid ·{" "}
                      {formatAmount(order.refunded)} USDC refunded ·{" "}
                      {formatAmount(
                        order.deposited - order.released - order.refunded,
                      )}{" "}
                      USDC held
                    </p>
                    <Link
                      reloadDocument
                      className="button soft"
                      to={`/orders/${id}`}
                    >
                      View order
                    </Link>
                  </article>
                ))}
            </div>
            <Pagination
              label="Order"
              page={orderPage}
              total={rows.length}
              setPage={setOrderPage}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void load(wallet, lookup);
              }}
            >
              <label htmlFor="profile-order">Find an older order by ID</label>
              <input
                id="profile-order"
                value={lookup}
                onChange={(e) => setLookup(e.target.value)}
                placeholder="64-character order ID"
              />
              <button className="button dark" disabled={busy || !lookup.trim()}>
                Check order
              </button>
            </form>
          </section>
          <section className="section profile-section">
            <h2>Recent wallet activity</h2>
            <p>
              The latest ten transactions returned by Stellar testnet Horizon,
              including activity outside Fulfill.
            </p>
            {activity === null ? (
              <p>
                {busy ? "Loading activity…" : "Recent activity is unavailable."}
              </p>
            ) : activity.length === 0 ? (
              <p>No recent transactions were returned.</p>
            ) : (
              <ul>
                {activity
                  .slice((activityPage - 1) * pageSize, activityPage * pageSize)
                  .map((item) => (
                    <li key={item.hash}>
                      <a
                        className="text-link"
                        href={`https://stellar.expert/explorer/testnet/tx/${item.hash}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {item.hash.slice(0, 12)}…{item.hash.slice(-8)}
                      </a>{" "}
                      · {item.successful ? "Succeeded" : "Failed"} ·{" "}
                      {item.createdAt}
                    </li>
                  ))}
              </ul>
            )}
            {activity && (
              <Pagination
                label="Activity"
                page={activityPage}
                total={activity.length}
                setPage={setActivityPage}
              />
            )}
          </section>
        </>
      )}
    </main>
  );
}

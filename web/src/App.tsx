import React, { useEffect, useRef, useState } from "react";
import {
  Link,
  Route,
  Routes,
  useParams,
  useLocation,
} from "react-router-dom";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  Copy,
  ExternalLink,
  Menu,
  PackageCheck,
  Plus,
  ShieldCheck,
  X,
  Boxes,
  CircleDollarSign,
  Truck,
  ClipboardCheck,
  RefreshCcw,
} from "lucide-react";
import { StrKey } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import type { Order } from "./bindings/src/types";
import { expiredAtLedger } from "./domain/ledger";
import { withReadTimeout } from "./domain/readTimeout";
import {
  formatAmount,
  hexToBytes,
  parseAmount,
  randomId,
} from "./domain/money";
import {
  CONTRACT,
  DEMO_ORDER,
  DEMO_REFUND,
  ISSUER,
  ASSET_CODE,
  TOKEN,
  checkPending,
  testnetFunds,
  fundTestnetXlm,
  addUsdcTrustline,
  client,
  connectWallet,
  restoreWallet,
  networkCheck,
  pending,
  server,
  submit,
} from "./stellar/client";
import { loadPage } from "./navigation";
import { Evidence } from "./Evidence";
import { Profile } from "./Profile";
import { Pagination, pageSize } from "./components/Pagination";
import { EVIDENCE_HOSTS, ORACLE_CONTRACT, SAMPLE_ASSESSMENT, SAMPLE_EVIDENCE_DELIVERY, SAMPLE_EVIDENCE_ORDER, TEST_ORACLE, oracleClient } from "./stellar/oracle";
import "./styles.css";

const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-6)}`;
const explorer = (kind: "contract" | "tx", id: string) =>
  `https://stellar.expert/explorer/testnet/${kind}/${id}`;
function ScrollToTop() {
  const location = useLocation();
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);
  return null;
}
export function App() {
  const route = useLocation();
  const [wallet, setWallet] = useState("");
  const [message, setMessage] = useState("");
  const [menu, setMenu] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const walletRequest = useRef(0);
  const connectingWallet = useRef(false);
  const [, setPendingRevision] = useState(0);
  const pendingTransaction = pending();
  useEffect(() => {
    let active = true;
    const restore = async () => {
      if (connectingWallet.current) return;
      const request = ++walletRequest.current;
      try {
        const address = await restoreWallet();
        if (active && request === walletRequest.current) setWallet(address);
      } catch {
        if (active && request === walletRequest.current) setWallet("");
      }
    };
    void restore();
    window.addEventListener("focus", restore);
    return () => {
      active = false;
      walletRequest.current += 1;
      window.removeEventListener("focus", restore);
    };
  }, []);
  useEffect(() => {
    const refreshPending = () => setPendingRevision((revision) => revision + 1);
    window.addEventListener("fulfill:pending", refreshPending);
    window.addEventListener("storage", refreshPending);
    return () => {
      window.removeEventListener("fulfill:pending", refreshPending);
      window.removeEventListener("storage", refreshPending);
    };
  }, []);
  async function connect() {
    if (connectingWallet.current) return;
    connectingWallet.current = true;
    const request = ++walletRequest.current;
    setWaiting(true);
    try {
      const address = await connectWallet();
      if (request !== walletRequest.current) return;
      setWallet(address);
      setMessage("Wallet connected to Stellar testnet.");
    } catch (e) {
      setMessage(err(e));
    } finally {
      connectingWallet.current = false;
      setWaiting(false);
    }
  }
  async function check() {
    setWaiting(true);
    try {
      const p = await checkPending();
      setMessage(
        p
          ? `Transaction ${short(p.hash)}: ${p.status} (${p.source}). ${p.status === "NOT_FOUND" ? "Its status is unknown; do not resubmit. Refresh later." : "Refresh the order to confirm its state."}`
          : "No pending transaction stored in this browser.",
      );
    } catch (e) {
      setMessage(err(e));
    } finally {
      setWaiting(false);
    }
  }
  return (
    <>
      <ScrollToTop />
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className="header">
        <Link reloadDocument to="/" className="brand" onClick={() => setMenu(false)}>
          <img className="brand-mark" src="/fulfill-mark.svg" alt="" />
          <span>fulfill</span>
        </Link>
        <nav className={menu ? "nav open" : "nav"} aria-label="Main navigation">
          <Link reloadDocument onClick={() => setMenu(false)} to="/">
            Overview
          </Link>
          <a onClick={() => setMenu(false)} href="/#how-it-works">
            How it works
          </a>
          <Link reloadDocument onClick={() => setMenu(false)} to="/faucet">Get test funds</Link>
          <Link reloadDocument onClick={() => setMenu(false)} to="/demo">
            Testnet demo
          </Link>
          <Link reloadDocument onClick={() => setMenu(false)} to="/evidence">Evidence lab</Link>
          <Link reloadDocument onClick={() => setMenu(false)} to="/profile">Profile</Link>
          <a
            href={explorer("contract", CONTRACT)}
            target="_blank"
            rel="noreferrer"
          >
            Contract <ArrowUpRight size={14} />
          </a>
        </nav>
        <button
          className="button dark header-cta"
          onClick={connect}
          disabled={waiting}
        >
          {wallet ? short(wallet) : "Connect wallet"} <ArrowRight size={15} />
        </button>
        <button
          className="menu-button"
          aria-label={menu ? "Close navigation" : "Open navigation"}
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>
      {message && (
        <div className="notice" role="status">
          {message}
          <button onClick={() => setMessage("")} aria-label="Dismiss message">
            <X size={15} />
          </button>
        </div>
      )}
      {pendingTransaction && (
        <div
          className="pending-bar"
          role="status"
          aria-label="Unconfirmed transaction"
        >
          <strong>Waiting for transaction confirmation</strong>
          <p>
            This can appear briefly while Stellar processes the transaction.
            Signing is paused to prevent duplicates. If this message remains,
            check the status below; a missing result does not mean it failed.
            Do not submit it again while the outcome is unknown.
          </p>
          <p className="pending-identifier">
            Transaction: <code>{pendingTransaction.hash}</code>
          </p>
          {pendingTransaction.orderId && <p className="pending-identifier">
            Order: <code>{pendingTransaction.orderId}</code>
          </p>}
          {pendingTransaction.deliveryId && (
            <p className="pending-identifier">
              Delivery: <code>{pendingTransaction.deliveryId}</code>
              {pendingTransaction.sequence !== undefined &&
                ` · sequence ${pendingTransaction.sequence}`}
            </p>
          )}
          <div className="pending-actions">
            <button disabled={waiting} onClick={check}>
              Check status <ArrowRight size={14} />
            </button>
            <a
              href={explorer("tx", pendingTransaction.hash)}
              target="_blank"
              rel="noreferrer"
            >
              View transaction <ExternalLink size={14} />
            </a>
            {pendingTransaction.orderId && <Link reloadDocument to={pendingTransaction.contractId === ORACLE_CONTRACT ? `/evidence?order=${pendingTransaction.orderId}&delivery=${pendingTransaction.deliveryId || ""}` : `/orders/${pendingTransaction.orderId}`}>
              View order <ArrowRight size={14} />
            </Link>}
          </div>
        </div>
      )}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/orders/new"
          element={<Create wallet={wallet} connect={connect} />}
        />
        <Route
          path="/orders/:id"
          element={
            <Detail key={route.pathname} wallet={wallet} connect={connect} />
          }
        />
        <Route path="/demo" element={<Demo />} />
        <Route path="/evidence" element={<Evidence wallet={wallet} connect={connect} />} />
        <Route path="/profile" element={<Profile wallet={wallet} connect={connect} />} />
        <Route path="/faucet" element={<Faucet wallet={wallet} connect={connect} />} />
        <Route
          path="*"
          element={
            <main id="main-content" tabIndex={-1} className="section">
              <h1>Page not found.</h1>
              <Link reloadDocument className="button dark" to="/">
                Back to Fulfill <ArrowRight size={16} />
              </Link>
            </main>
          }
        />
      </Routes>
      <footer className="footer">
        <div className="footer-top">
          <div>
            <span className="eyebrow">
              <img
                src="/stellar.svg"
                className="stellar-logo stellar-invert"
                alt=""
              />{" "}
              BUILT ON STELLAR
            </span>
            <h2>
              Make every delivery
              <br />
              <em>count.</em>
            </h2>
            <p>Quantity-aware settlement, made clear.</p>
          </div>
          <Link reloadDocument className="button light" to="/orders/new">
            Create an order <ArrowRight size={16} />
          </Link>
        </div>
        <div className="footer-bottom">
          <Link reloadDocument to="/" className="brand">
            <img className="brand-mark" src="/fulfill-mark.svg" alt="" />{" "}
            fulfill
          </Link>
          <p>
            Testnet only · No real money · No physical delivery verification
          </p>
          <a
            href={explorer("contract", CONTRACT)}
            target="_blank"
            rel="noreferrer"
          >
            View contract <ExternalLink size={14} />
          </a>
        </div>
      </footer>
    </>
  );
}
function err(e: unknown) {
  return e instanceof Error
    ? e.message
    : "Something went wrong. Please try again.";
}
function Badge({ children }: { children: React.ReactNode }) {
  return (
    <div className="badge">
      <span>
        Fulfill <Check size={13} aria-hidden="true" />
      </span>
      <span>{children}</span>
    </div>
  );
}
function Questions({
  items,
}: {
  items: { question: string; answer: string }[];
}) {
  return (
    <div className="questions">
      {items.map((item) => (
        <details key={item.question}>
          <summary>
            {item.question}
            <span aria-hidden="true">
              <Plus size={18} />
            </span>
          </summary>
          <p>{item.answer}</p>
        </details>
      ))}
    </div>
  );
}

function Home() {
  const [id, setId] = useState("");
  const [orderType, setOrderType] = useState<"buyer" | "evidence">("buyer");
  const [error, setError] = useState("");
  function find(e: React.FormEvent) {
    e.preventDefault();
    try {
      hexToBytes(id);
      const normalized = id.toLowerCase();
      loadPage(orderType === "evidence" ? `/evidence?order=${normalized}` : `/orders/${normalized}`);
    } catch (e) {
      setError(err(e));
    }
  }
  return (
    <main id="main-content" tabIndex={-1}>
      <section className="hero">
        <div className="hanging" aria-hidden="true">
          <span>
            <Truck />
          </span>
          <span>
            <Boxes />
          </span>
          <span>
            <CircleDollarSign />
          </span>
          <span>
            <ClipboardCheck />
          </span>
          <span>
            <RefreshCcw />
          </span>
        </div>
        <Badge>
          <img src="/stellar.svg" className="stellar-logo" alt="" /> Stellar
          testnet
        </Badge>
        <h1>
          Pay for what arrives.
          <br />
          <em>Protect what doesn’t.</em>
        </h1>
        <p>
          One clear place for buyers and suppliers to settle deliveries as
          they’re accepted.
        </p>
        <div className="actions">
          <Link reloadDocument className="button dark" to="/orders/new">
            Create an order <ArrowRight size={16} />
          </Link>
          <Link reloadDocument className="button soft" to="/demo">
            Explore the demo <ArrowRight size={16} />
          </Link>
        </div>
        <div className="hero-foot">
          A TESTNET EXPERIMENT <span aria-hidden="true">·</span> BUILT FOR
          PARTIAL DELIVERIES
        </div>
      </section>
      <section className="section lookup">
        <div>
          <span className="eyebrow">
            <span>01</span> ORDER LOOKUP
          </span>
          <h2>
            Every order,
            <br />
            <em>in the open.</em>
          </h2>
          <p>
            Have an order ID? Choose the contract used by the order and inspect
            its current settlement state. No wallet is needed to read it.
          </p>
        </div>
        <form className="lookup-card" onSubmit={find}>
          <div className="card-icon blue">
            <PackageCheck size={21} />
          </div>
          <h3>Find an order</h3>
          <p>Paste the 64-character order ID shared with you.</p>
          <label htmlFor="lookup-type">Order type</label>
          <select id="lookup-type" value={orderType} onChange={(e) => {setOrderType(e.target.value as "buyer" | "evidence");setError("");}}>
            <option value="buyer">Buyer-controlled order</option>
            <option value="evidence">Experimental evidence order</option>
          </select>
          {orderType === "evidence" && <p className="hint">On the next page, enter the delivery ID or generate a new one for a new claim.</p>}
          <label htmlFor="lookup">Order ID</label>
          <div className="inline-input">
            <input
              id="lookup"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setError("");
              }}
              placeholder="Enter order ID"
              autoComplete="off"
            />
            <button aria-label="Find order" type="submit">
              <ArrowRight size={20} />
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <Link reloadDocument className="text-link" to={`/orders/${DEMO_ORDER}`}>
            View the testnet example <ArrowUpRight size={15} />
          </Link>
        </form>
      </section>
      <section id="how-it-works" className="section how">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <span>02</span> HOW IT WORKS
            </span>
            <h2>
              One order.
              <br />
              <em>Clearer terms.</em>
            </h2>
          </div>
          <p>
            Fund once. Release the agreed price for each accepted unit. Keep the
            rest visible until it is accepted or refunded.
          </p>
        </div>
        <div className="feature-grid">
          <article>
            <span className="card-icon blue">
              <ArrowDownRight />
            </span>
            <small>01 / FUND</small>
            <h3>Agree, then fund.</h3>
            <p>
              The buyer locks the full amount, with the supplier, quantity,
              price and expiry fixed in the order.
            </p>
          </article>
          <article>
            <span className="card-icon lime">
              <Check />
            </span>
            <small>02 / ACCEPT</small>
            <h3>Pay for what arrived.</h3>
            <p>
              The buyer signs each acceptance. An optional experimental order
              can also trust a relayer to act on an evidence assessment.
            </p>
          </article>
          <article>
            <span className="card-icon violet">
              <ShieldCheck />
            </span>
            <small>03 / RECONCILE</small>
            <h3>Know what remains.</h3>
            <p>
              Anyone with the ID can check the order. After expiry, the buyer
              can sign to reclaim the remainder.
            </p>
          </article>
        </div>
        <div className="risk-note">
          <CircleHelp size={20} />
          <p>
            <strong>Agree before shipping.</strong> The default order lets the
            buyer withhold acceptance. Experimental evidence orders additionally
            trust a relayer, which can be wrong or unavailable. Neither option
            proves physical delivery or provides a guaranteed dispute service.
          </p>
        </div>
      </section>
      <section className="section explainer">
        <div className="section-head">
          <div>
            <span className="eyebrow">
              <span>03</span> SETTLEMENT RULES
            </span>
            <h2>
              The agreement,
              <br />
              <em>made visible.</em>
            </h2>
          </div>
          <p>
            Fulfill keeps a simple, shared record of the terms and each payment.
            The contract enforces the calculation.
          </p>
        </div>
        <div className="detail-cards">
          <article>
            <h3>Fixed from the start</h3>
            <p>
              Each order has one buyer, one supplier, a fixed quantity and a
              fixed price per unit. Funding transfers the full order value in
              the same transaction.
            </p>
          </article>
          <article>
            <h3>Incremental acceptance</h3>
            <p>
              The buyer may accept only units still outstanding. Each successful
              acceptance creates a delivery record and releases quantity
              multiplied by unit price.
            </p>
          </article>
          <article>
            <h3>What stays locked</h3>
            <p>
              Unaccepted value remains in the contract until another acceptance
              or a buyer-signed refund after expiry. Expiry itself does not move
              funds.
            </p>
          </article>
          <article>
            <h3>Public and verifiable</h3>
            <p>
              Anyone can use the order ID to read terms and balances. A delivery
              ID can be checked independently; recent events link to
              transactions.
            </p>
          </article>
        </div>
      </section>
      <section className="section faq-section">
        <div>
          <span className="eyebrow">
            <span>04</span> QUESTIONS
          </span>
          <h2>
            Know before
            <br />
            <em>you start.</em>
          </h2>
          <p>
            Understand the responsibilities and limits before agreeing to an
            order.
          </p>
        </div>
        <Questions
          items={[
            {
              question: "Who decides whether a delivery is accepted?",
              answer:
                "In a buyer-controlled order, the buyer signs acceptance and may withhold it. An experimental evidence order also authorizes a trusted relayer; its assessment can be wrong or unavailable and does not prove physical delivery.",
            },
            {
              question: "How does experimental evidence review work?",
              answer:
                "The supplier submits public links and the buyer may submit counterevidence during the review window. An operator-run worker can ask GenLayer to assess the sources and a trusted relayer may release payment. The worker is not guaranteed to be online, sources can be misleading, and links are publicly visible on chain.",
            },
            {
              question: "Which evidence links can the worker review?",
              answer:
                "The hosted testnet worker currently accepts public HTTPS links on example.org, example.net, raw.githubusercontent.com and fulfill-topaz.vercel.app. It supports up to six distinct links across both parties and up to two direct PNG, JPEG or WebP images of at most 1 MB each. It cannot access private sites, and there is no file uploader. Never publish confidential information in evidence.",
            },
            {
              question: "What if a transaction or evidence review is delayed?",
              answer:
                "Check the transaction status and contract state before trying again. An unknown result does not mean a transaction failed. Evidence reviews can also be delayed by worker availability, its daily case deployment limit or network finality; a worker report is not proof of payment.",
            },
            {
              question: "What happens if a delivery is submitted twice?",
              answer:
                "A previously used delivery ID is rejected for the same order. Each acceptance also uses the order's next sequence so a stale signed intent cannot be applied again.",
            },
            {
              question: "What happens when the order expires?",
              answer:
                "Acceptance stops at the expiry ledger time. The buyer may then sign a refund transaction for the unspent amount; the refund is not automatic.",
            },
            {
              question: "Is this real money?",
              answer:
                "No. Orders use testnet USDC with no real-world value. Testnet can reset.",
            },
            {
              question: "Can I inspect an order without a wallet?",
              answer:
                "Yes. Use the order ID to read its contract state and look up a delivery record. A wallet is needed only for authorized transactions.",
            },
          ]}
        />
      </section>
    </main>
  );
}
export function Faucet({ wallet, connect }: { wallet: string; connect: () => void }) {
  const [state, setState] = useState<{active: boolean; xlm: string; usdc: string | null} | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const request = useRef(0);
  async function refresh() {
    if (!wallet) return;
    const current = ++request.current;
    try {
      const next = await testnetFunds(wallet);
      if (current === request.current) { setState(next); setFailure(""); }
    } catch (error) {
      if (current === request.current) { setState(null); setFailure(err(error)); }
    }
  }
  useEffect(() => {
    setState(null);
    if (wallet) void refresh();
    return () => { request.current++; };
  }, [wallet]);
  async function copyAddress() {
    try { await navigator.clipboard.writeText(wallet); setMessage("Wallet address copied. Paste it into Circle Faucet."); setFailure(""); }
    catch { setFailure("Could not copy the address. Select and copy it from this page."); }
  }
  async function act(action: "xlm" | "trust") {
    setBusy(true); setFailure(""); setMessage("");
    try {
      if (action === "xlm") {
        await fundTestnetXlm(wallet);
        setMessage("Friendbot sent testnet XLM. Refresh your balance if it is not visible yet.");
      } else {
        const hash = await addUsdcTrustline(wallet);
        setMessage(`USDC trustline submitted: ${hash}. You can now request USDC from Circle.`);
      }
      await refresh();
    } catch (error) { setFailure(err(error)); }
    finally { setBusy(false); }
  }
  return <main id="main-content" tabIndex={-1} className="section">
    <span className="eyebrow">TESTNET SETUP</span>
    <h1>Get ready to <em>try Fulfill.</em></h1>
    <p className="muted">Use a dedicated Stellar testnet wallet. Testnet XLM and USDC have no real-world value.</p>
    {failure && <p className="faucet-feedback faucet-feedback-error" role="alert">{failure}</p>}
    {message && <p className="faucet-feedback" role="status">{message}</p>}
    <div className="detail-cards faucet-cards">
      <section className="panel small-panel">
        <h2>1. Connect your wallet</h2>
        <p>Connect Varial on Stellar testnet. The app attempts to restore a previously authorized connection when the page loads; your wallet may ask you to reconnect.</p>
        {wallet ? <p>Connected account: <code>{wallet}</code></p> : <button className="button dark" onClick={connect}>Connect wallet <ArrowRight size={16} /></button>}
        {wallet && <div className="faucet-actions"><button className="button soft" onClick={() => void copyAddress()}>Copy wallet address <Copy size={16} /></button><button className="button soft" disabled={busy} onClick={() => void refresh()}>Refresh balances <RefreshCcw size={16} /></button></div>}
        {state && <p>Account: {state.active ? "active" : "not active"} · XLM: {state.xlm} · USDC: {state.usdc ?? "trustline not established"}</p>}
      </section>
      <section className="panel small-panel">
        <h2>2. Get testnet XLM</h2>
        <p>Friendbot funds accounts with test XLM for reserves and transaction fees. Friendbot does not issue USDC and may rate-limit requests.</p>
        <button className="button dark" disabled={!wallet || busy} onClick={() => void act("xlm")}>Request XLM from Friendbot <ArrowRight size={16} /></button>
        {!wallet && <p className="hint">Connect your testnet wallet in step 1 before requesting XLM.</p>}
      </section>
      <section className="panel small-panel">
        <h2>3. Add the USDC trustline</h2>
        <p>A Stellar trustline lets this account hold Circle testnet USDC. Your wallet will show the transaction for approval, and it requires XLM for the reserve and network fee.</p>
        <p>Issuer: <code>{ISSUER}</code></p>
        {state?.usdc !== null && state?.usdc !== undefined ? (
          <p className="trustline-ready"><Check size={18} aria-hidden="true" /> USDC trustline already active. No signature is needed.</p>
        ) : (
          <>
            <button className="button dark" disabled={!wallet || busy || !state?.active || !!pending()} onClick={() => void act("trust")}>Sign USDC trustline <ArrowRight size={16} /></button>
            {!wallet ? <p className="hint">Connect your wallet first.</p> : !state && !failure ? <p className="hint">Checking the account before enabling signing.</p> : !state ? <p className="hint">Refresh balances after resolving the account lookup error.</p> : !state.active ? <p className="hint">Request testnet XLM in step 2 to activate this account first.</p> : pending() ? <p className="hint">Check the pending transaction status before signing another.</p> : null}
          </>
        )}
      </section>
      <section className="panel small-panel">
        <h2>4. Request testnet USDC</h2>
        <p>Open Circle Faucet, choose Stellar Testnet and USDC, enter the same public wallet address, and complete Circle's verification. Circle controls availability, request limits, and delivery.</p>
        <a className="button dark" href="https://faucet.circle.com/" target="_blank" rel="noreferrer">Open Circle Faucet <ExternalLink size={16} /></a>
        <p>After funds arrive, return here and refresh. Both buyer and supplier need the USDC trustline; the buyer needs enough USDC to fund the order.</p>
      </section>
    </div>
    <p><Link reloadDocument className="button soft" to="/orders/new">Create an order <ArrowRight size={16} /></Link></p>
  </main>;
}

function Demo() {
  return (
    <main id="main-content" tabIndex={-1} className="section demo">
      <Badge>Guided walkthrough</Badge>
      <h1>
        See settlement
        <br />
        <em>in action.</em>
      </h1>
      <p>These are real Stellar testnet USDC orders. Testnet USDC has no real-world value.</p>
      <div className="demo-grid">
        <article className="panel">
          <span className="card-icon blue"><PackageCheck /></span>
          <h3>Testnet USDC order</h3>
          <p>Ten units were funded at 1 USDC each. Seven were accepted, releasing 7 USDC and leaving 3 in escrow at the time of the test.</p>
          <Link reloadDocument className="button dark" to="/orders/4ee3cdd73b90a653f5a8cd313eae9574a1f93b3f0723e0c5b63a280d91479697">Inspect USDC order <ArrowRight size={16} /></Link>
        </article>
        <article className="panel">
          <span className="card-icon lime">
            <ShieldCheck />
          </span>
          <h3>Expiry and refund</h3>
          <p>
            A separate expired order shows the buyer-signed return of 2 testnet USDC.
          </p>
          <Link reloadDocument className="button soft" to={`/orders/${DEMO_REFUND}`}>
            Inspect order <ArrowRight size={16} />
          </Link>
        </article>
        <article className="panel">
          <span className="card-icon violet"><ClipboardCheck /></span>
          <h3>Experimental evidence review</h3>
          <p>A separate test claim used two neutral example pages. GenLayer fetched both and returned an inconclusive verdict; the relayer did not release payment.</p>
          <Link reloadDocument className="button soft" to={`/evidence?order=${SAMPLE_EVIDENCE_ORDER}&delivery=${SAMPLE_EVIDENCE_DELIVERY}&assessment=${SAMPLE_ASSESSMENT}`}>
            Inspect the evidence claim <ArrowRight size={16} />
          </Link>
        </article>
      </div>
      <div className="risk-note">
        <CircleHelp size={20} />
        <p>
          Testnet can reset, and on-chain data can be temporarily unavailable.
          Check transaction links and the latest order state rather than
          treating this text as a live balance.
        </p>
      </div>
      <div className="walkthrough">
        <div>
          <span className="eyebrow">
            <span>01</span> FOLLOW THE EVIDENCE
          </span>
          <h2>
            From order
            <br />
            <em>to outcome.</em>
          </h2>
          <p>
            Explore each state and reconcile the arithmetic yourself.
            Transactions below are confirmed on testnet; the duplicate check is
            a simulation.
          </p>
        </div>
        <ol>
          <li>
            <strong>Fund the order</strong>
            <p>Ten units at 1 USDC each create a deposit of 10 testnet USDC.</p>
            <a
              className="text-link"
              href={explorer(
                "tx",
                "0691c1c77a5b856feed0c5b49a420de538c8ce2faa501ed652b105e2394e62db",
              )}
              target="_blank"
              rel="noreferrer"
            >
              View funding transaction <ExternalLink size={14} />
            </a>
          </li>
          <li>
            <strong>Accept seven units</strong>
            <p>
              The supplier receives 7 USDC and 3 USDC remains in the order. The
              order remains open until completion or expiry.
            </p>
            <Link reloadDocument className="text-link" to={`/orders/${DEMO_ORDER}`}>
              Open the order and delivery timeline <ArrowRight size={14} />
            </Link>
          </li>
          <li>
            <strong>Attempt the same delivery again</strong>
            <p>
              A duplicate delivery ID is refused in simulation. A simulation is
              not a submitted or confirmed transaction.
            </p>
          </li>
          <li>
            <strong>Inspect the refund</strong>
            <p>
              A separate order demonstrates the buyer-signed refund of its
              remaining 2 USDC after expiry.
            </p>
            <Link reloadDocument className="text-link" to={`/orders/${DEMO_REFUND}`}>
              Open the refunded order <ArrowRight size={14} />
            </Link>
          </li>
        </ol>
      </div>
      <div className="demo-faq">
        <h2>
          What the demo
          <br />
          <em>does and does not prove.</em>
        </h2>
        <Questions
          items={[
            {
              question: "What is the test asset?",
              answer:
                "USDC on Stellar testnet has seven decimal places and no real-world value. Its issuer and contract address are shown on each order.",
            },
            {
              question: "Can I reproduce the calculation?",
              answer:
                "Yes. Open the contract state and verify that accepted quantity times unit price equals released amount. Deposit equals released plus refunded plus remaining.",
            },
            {
              question: "Does Fulfill verify the shipment?",
              answer:
                "No. The buyer-controlled demo records the buyer's acceptance. The optional evidence workflow uses a trusted relayer and a model assessment, which can be wrong. Neither proves physical delivery.",
            },
          ]}
        />
      </div>
    </main>
  );
}
export function Create({
  wallet,
  connect,
}: {
  wallet: string;
  connect: () => void;
}) {
  const [supplier, setSupplier] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [expiry, setExpiry] = useState("");
  const [id] = useState(randomId);
  const [deliveryId] = useState(randomId);
  const [oracleEnabled, setOracleEnabled] = useState(false);
  const [reviewSeconds, setReviewSeconds] = useState("3600");
  const [oracleConsent, setOracleConsent] = useState(false);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  useEffect(() => {
    setAgree(false);
    setOracleConsent(false);
    setReview(false);
  }, [wallet]);
  let total: bigint | undefined;
  try {
    if (quantity && price) total = BigInt(quantity) * parseAmount(price);
  } catch {}
  function validate() {
    if (!wallet) throw Error("Connect the buyer wallet first.");
    if (
      !StrKey.isValidEd25519PublicKey(supplier) &&
      !StrKey.isValidContract(supplier)
    )
      throw Error("Enter a valid Stellar supplier address.");
    if (supplier === wallet)
      throw Error("Buyer and supplier must be different addresses.");
    if (
      !/^\d+$/.test(quantity) ||
      BigInt(quantity) <= 0n ||
      BigInt(quantity) > 18446744073709551615n
    )
      throw Error("Enter a positive whole quantity within the u64 range.");
    const unit = parseAmount(price);
    if (unit <= 0n || unit * BigInt(quantity) > (1n << 127n) - 1n)
      throw Error(
        "Enter a positive unit price and total within the contract limit.",
      );
    const t = Math.floor(new Date(expiry).getTime() / 1000);
    if (!Number.isFinite(t) || t <= 0)
      throw Error("Choose a valid expiry date and time.");
    if (!agree) throw Error("Confirm that both parties understand the terms.");
    if (oracleEnabled) {
      if (
        !/^\d+$/.test(reviewSeconds) ||
        BigInt(reviewSeconds) < 60n ||
        BigInt(reviewSeconds) > 18446744073709551615n
      )
        throw Error("Choose a review period of at least 60 seconds.");
      if (!oracleConsent) throw Error("Confirm the trusted relayer terms.");
    }
    return { unit, t };
  }
  async function checkExpiry(t: number) {
    await networkCheck();
    const ledger = await server.getLatestLedger();
    if (expiredAtLedger(BigInt(t), ledger.closeTime))
      throw Error(
        "Choose an expiry later than the latest testnet ledger time.",
      );
    if (
      oracleEnabled &&
      BigInt(t) <= BigInt(ledger.closeTime) + BigInt(reviewSeconds)
    )
      throw Error("Expiry must be later than the minimum review period.");
  }
  async function reviewOrder() {
    setBusy(true);
    setError("");
    try {
      const { t } = validate();
      await checkExpiry(t);
      setReview(true);
    } catch (e) {
      setError(err(e));
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    setBusy(true);
    setError("");
    try {
      const { unit, t } = validate();
      await checkExpiry(t);
      const c = oracleEnabled ? oracleClient(wallet) : client(wallet);
      if ((await c.token()).result !== TOKEN)
        throw Error("Configured asset does not match the deployed contract.");
      const common = {
        id: Buffer.from(hexToBytes(id)),
        buyer: wallet,
        supplier,
        quantity: BigInt(quantity),
        unit_price: unit,
        expiry: BigInt(t),
      };
      const tx = oracleEnabled
        ? await oracleClient(wallet).create_order_with_oracle({
            ...common,
            oracle: TEST_ORACLE,
            min_review_seconds: BigInt(reviewSeconds),
          })
        : await client(wallet).create_order(common);
      const hash = await submit(tx, {
        orderId: id,
        kind: "create",
        ...(oracleEnabled ? { contractId: ORACLE_CONTRACT, deliveryId } : {}),
      });
      loadPage(
        oracleEnabled
          ? `/evidence?order=${id}&delivery=${deliveryId}&tx=${hash}`
          : `/orders/${id}?tx=${hash}`,
      );
    } catch (e) {
      setError(err(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main id="main-content" tabIndex={-1} className="section page">
      <div className="page-intro">
        <Badge>New order</Badge>
        <h1>
          Start with
          <br />
          <em>clear terms.</em>
        </h1>
        <p>
          Fund a single fixed-price order on Stellar testnet. Review every
          detail before signing.
        </p>
        <div className="risk-note">
          <ShieldCheck size={19} />
          <p>
            The default order is controlled by the buyer. The optional testnet
            evidence mode also trusts a relayer to release payment. Neither
            mode proves physical delivery.
          </p>
        </div>
        <div className="terms-guide">
          <h3>Before you fund</h3>
          <p>
            Check the commercial agreement with the supplier. The following
            details cannot be changed after the order is created.
          </p>
          <ul>
            <li>
              <strong>Supplier:</strong> receives payouts for accepted units.
            </li>
            <li>
              <strong>Quantity and price:</strong> determine the full deposit
              and every release.
            </li>
            <li>
              <strong>Expiry:</strong> acceptance ends at the ledger time; the
              buyer may then sign a refund.
            </li>
            <li>
              <strong>Test asset:</strong> both accounts need a testnet USDC trustline, and the buyer needs testnet USDC. Network fees may apply. <Link reloadDocument to="/faucet">Get test funds</Link>.
            </li>
          </ul>
          <p>
            No personal names, invoices, delivery addresses or medical details
            should be placed on chain.
          </p>
        </div>
      </div>
      <div className="panel form-panel">
        <div className="form-heading">
          <div>
            <span className="eyebrow">
              <span>01</span> ORDER DETAILS
            </span>
            <h2>Set up an order</h2>
          </div>
          <span className="network-pill">
            <span className="status-dot" /> Testnet
          </span>
        </div>
        <p className="muted">
          All amounts use {ASSET_CODE}, a test-only asset with 7 decimal places.
          Previously authorized wallets reconnect when the page loads. Confirm the wallet and network before signing.
        </p>
        <label htmlFor="supplier">Supplier address</label>
        <input
          id="supplier"
          disabled={busy}
          value={supplier}
          onChange={(e) => {
            setSupplier(e.target.value);
            setReview(false);
          }}
          placeholder="G… or C…"
        />
        <div className="form-row">
          <div>
            <label htmlFor="quantity">Quantity</label>
            <input
              id="quantity"
              disabled={busy}
              inputMode="numeric"
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value);
                setReview(false);
              }}
              placeholder="e.g. 100"
            />
          </div>
          <div>
            <label htmlFor="price">Price per unit</label>
            <input
              id="price"
              disabled={busy}
              inputMode="decimal"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                setReview(false);
              }}
              placeholder="e.g. 10.00"
            />
          </div>
        </div>
        <p className="hint">The grey values are examples. Enter your own quantity and price.</p>
        <label htmlFor="expiry">Expiry · local time</label>
        <input
          id="expiry"
          disabled={busy}
          type="datetime-local"
          value={expiry}
          onChange={(e) => {
            setExpiry(e.target.value);
            setReview(false);
          }}
        />
        <p className="hint">
          Acceptance ends at expiry. A refund requires a separate buyer-signed
          transaction.
        </p>
        <label className="check">
          <input
            type="checkbox"
            disabled={busy}
            checked={oracleEnabled}
            onChange={(e) => {
              setOracleEnabled(e.target.checked);
              setOracleConsent(false);
              setReview(false);
            }}
          />
          <span>Enable experimental evidence review for this testnet order</span>
        </label>
        {oracleEnabled && (
          <>
            <p className="hint">
              This uses a separate contract and a trusted relayer. The relayer
              can release funds without the buyer's signature, can be wrong or
              compromised, and may be offline. Frontend evidence hosts: {EVIDENCE_HOSTS.length ? EVIDENCE_HOSTS.join(", ") : "none configured"}.
              The worker must separately approve each host. Do not use real
              funds or private information. The hosted worker currently accepts
              example.org, example.net, raw.githubusercontent.com and
              fulfill-topaz.vercel.app. It has a limited daily case deployment
              budget. A supported verdict does
              not prove delivery or guarantee a payout.
            </p>
            <label htmlFor="review-seconds">Minimum review period in seconds</label>
            <input
              id="review-seconds"
              inputMode="numeric"
              disabled={busy}
              value={reviewSeconds}
              onChange={(e) => {
                setReviewSeconds(e.target.value);
                setReview(false);
              }}
            />
            <p className="hint">
              The supplier must leave at least this long for the buyer to submit
              counterevidence. Minimum 60 seconds for this testnet experiment.
            </p>
            <label className="check">
              <input
                type="checkbox"
                disabled={busy}
                checked={oracleConsent}
                onChange={(e) => {
                  setOracleConsent(e.target.checked);
                  setReview(false);
                }}
              />
              <span>
                I understand and accept the trusted relayer's authority and the
                limitations of this testnet experiment.
              </span>
            </label>
          </>
        )}
        <div className="summary-row">
          <span>Total to fund</span>
          <strong>
            {total !== undefined ? <>{formatAmount(total)} <small>{ASSET_CODE}</small></> : "Enter quantity and price"}
          </strong>
        </div>
        <label className="check">
          <input
            type="checkbox"
            disabled={busy}
            checked={agree}
            onChange={(e) => {
              setAgree(e.target.checked);
              setReview(false);
            }}
          />{" "}
          <span>
            I understand acceptance is irreversible and any remainder is
            refundable by the buyer after expiry.
          </span>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!wallet ? (
          <button className="button dark wide" onClick={connect}>
            Connect buyer wallet <ArrowRight size={16} />
          </button>
        ) : !review ? (
          <button
            className="button dark wide"
            disabled={busy}
            onClick={() => void reviewOrder()}
          >
            {busy ? "Checking testnet…" : "Review order"}{" "}
            <ArrowRight size={16} />
          </button>
        ) : (
          <>
            <div className="review">
              <strong>Review before signing</strong>
              <p>
                Buyer: <code>{wallet}</code>
              </p>
              <p>
                Supplier: <code>{supplier}</code>
              </p>
              <p>
                {quantity} units × {price} {ASSET_CODE} · expires{" "}
                {new Date(expiry).toUTCString()}
              </p>
              <p>
                Order ID: <code>{id}</code>
              </p>
              {oracleEnabled && <p>Trusted relayer: <code>{TEST_ORACLE}</code><br />Minimum review: {reviewSeconds} seconds<br />Sandbox contract: <code>{ORACLE_CONTRACT}</code></p>}
            </div>
            <button
              className="button blue-button wide"
              disabled={busy || !!pending()}
              onClick={send}
            >
              {busy ? "Waiting for wallet / network…" : "Sign and fund order"}{" "}
              <ArrowRight size={16} />
            </button>
          </>
        )}
      </div>
    </main>
  );
}
export function Detail({
  wallet,
  connect,
}: {
  wallet: string;
  connect: () => void;
}) {
  const { id = "" } = useParams();
  const selectedContract = CONTRACT;
  const selectedToken = TOKEN;
  const selectedIssuer = ISSUER;
  const selectedAsset = ASSET_CODE;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");
  const [qty, setQty] = useState("");
  const [delivery, setDelivery] = useState(() => randomId());
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hash, setHash] = useState(() => {
    const candidate = new URLSearchParams(location.search).get("tx") || "";
    return /^[0-9a-f]{64}$/i.test(candidate) ? candidate : "";
  });
  const [copyMessage, setCopyMessage] = useState("");
  const [deliveryRecord, setDeliveryRecord] = useState("");
  const [receiptId, setReceiptId] = useState("");
  const receiptRequest = useRef(0);
  const [events, setEvents] = useState<
    {
      id: string;
      quantity: bigint;
      amount: bigint;
      hash: string;
      time: string;
    }[]
  >([]);
  const [eventNotice, setEventNotice] = useState("");
  const [eventPage, setEventPage] = useState(1);
  const [eventState, setEventState] = useState<
    "idle" | "loading" | "ready" | "unavailable"
  >("idle");
  const eventRequest = useRef(0);
  const refreshRequest = useRef(0);
  const [stale, setStale] = useState(false);
  const [ledgerTime, setLedgerTime] = useState<string | null>(null);
  const [ledgerSequence, setLedgerSequence] = useState<number | null>(null);
  async function refresh() {
    const request = ++refreshRequest.current;
    eventRequest.current += 1;
    setEvents([]);
    setEventState("loading");
    setEventNotice("");
    setLoading(true);
    setConfirmed(false);
    try {
      const { fresh, latestLedger } = await withReadTimeout((async () => {
        await networkCheck();
        const reader = client(undefined, selectedContract);
        if ((await reader.token()).result !== selectedToken)
          throw Error("Configured asset does not match the deployed contract.");
        const result = await reader.get_order({ id: hexToBytes(id) });
        const fresh = result.result.unwrap();
        const latestLedger = await server.getLatestLedger();
        expiredAtLedger(fresh.expiry, latestLedger.closeTime);
        return { fresh, latestLedger };
      })());
      if (request !== refreshRequest.current) return;
      const time = new Date().toLocaleString();
      setOrder(fresh);
      setUpdated(time);
      setLedgerTime(latestLedger.closeTime);
      setLedgerSequence(latestLedger.sequence);
      try {
        sessionStorage.setItem(
          `fulfill.order.${selectedContract}.${id}`,
          JSON.stringify({ order: fresh, time }, (_key, value) =>
            typeof value === "bigint" ? value.toString() : value,
          ),
        );
      } catch {
        /* Cache is optional; the live read remains usable. */
      }
      setStale(false);
      setError("");
      void loadEvents();
    } catch (e) {
      if (request !== refreshRequest.current) return;
      eventRequest.current += 1;
      setEvents([]);
      setEventState("unavailable");
      setEventNotice(
        "Delivery event history is unavailable. Use receipt lookup to verify a delivery ID.",
      );
      setLedgerTime(null);
      setLedgerSequence(null);
      setStale(true);
      setError(
        `Unable to refresh from testnet. ${err(e)} Cached data, if shown, is stale and signing is disabled.`,
      );
      try {
        const saved = sessionStorage.getItem(`fulfill.order.${selectedContract}.${id}`);
        if (saved) {
          const cached = JSON.parse(saved);
          const data = cached.order;
          for (const field of [
            "deposited",
            "expiry",
            "quantity_accepted",
            "next_sequence",
            "quantity_total",
            "refunded",
            "released",
            "unit_price",
          ])
            data[field] = BigInt(data[field]);
          setOrder(data as Order);
          setUpdated(cached.time);
        }
      } catch {
        /* Ignore corrupt or unavailable cache. */
      }
    } finally {
      if (request === refreshRequest.current) setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
    const offline = () => {
      refreshRequest.current += 1;
      receiptRequest.current += 1;
      setDeliveryRecord("Delivery lookup is unavailable while offline.");
      setLoading(false);
      setStale(true);
      setConfirmed(false);
      setLedgerTime(null);
      setLedgerSequence(null);
      eventRequest.current += 1;
      setEvents([]);
      setEventState("unavailable");
      setEventNotice(
        "Delivery event history is unavailable while offline. Refresh when connected.",
      );
    };
    window.addEventListener("offline", offline);
    return () => {
      refreshRequest.current += 1;
      eventRequest.current += 1;
      receiptRequest.current += 1;
      window.removeEventListener("offline", offline);
    };
  }, [id]);
  async function act(kind: "accept" | "refund") {
    if (!order) return;
    if (stale || !navigator.onLine) {
      setError("Refresh the order from testnet before signing.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (wallet !== order.buyer)
        throw Error("Connect the buyer wallet to sign this action.");
      if (!confirmed) throw Error("Confirm the consequences before signing.");
      await networkCheck();
      const latestLedger = await server.getLatestLedger();
      const nowExpired = expiredAtLedger(order.expiry, latestLedger.closeTime);
      if ((kind === "refund") !== nowExpired) {
        await refresh();
        throw Error(
          "The ledger has crossed the expiry boundary. Review the refreshed order before signing.",
        );
      }
      const c = client(wallet, selectedContract);
      if ((await c.token()).result !== selectedToken)
        throw Error("Configured asset does not match the deployed contract.");
      let tx;
      if (kind === "accept") {
        if (
          !/^\d+$/.test(qty) ||
          BigInt(qty) <= 0n ||
          BigInt(qty) > order.quantity_total - order.quantity_accepted
        )
          throw Error("Enter a quantity within the remaining units.");
        hexToBytes(delivery);
        tx = await c.accept_delivery({
          id: hexToBytes(id),
          delivery_id: hexToBytes(delivery),
          sequence: order.next_sequence,
          quantity: BigInt(qty),
        });
      } else tx = await c.refund_expired({ id: hexToBytes(id) });
      const result = await submit(tx, {
        orderId: id,
        kind,
        contractId: selectedContract,
        deliveryId: kind === "accept" ? delivery : undefined,
        sequence:
          kind === "accept" ? order.next_sequence.toString() : undefined,
      });
      setHash(result);
      setConfirmed(false);
      setQty("");
      if (kind === "accept") setDelivery(randomId());
      await refresh();
    } catch (e) {
      setError(err(e));
    } finally {
      setBusy(false);
    }
  }
  async function loadEvents() {
    const request = ++eventRequest.current;
    setEventPage(1);
    setEventState("loading");
    setEvents([]);
    setEventNotice("");
    try {
      const c = client(undefined, selectedContract);
      const health = await server.getHealth();
      const response = await server.getEvents({
        startLedger: Math.max(health.oldestLedger, health.latestLedger - 1000),
        filters: [
          {
            type: "contract",
            contractIds: [selectedContract],
            topics: [c.acceptedEventFilter({ id: hexToBytes(id) })],
          },
        ],
        limit: 100,
      });
      if (request !== eventRequest.current) return;
      setEvents(
        response.events.flatMap((e) => {
          const parsed = c.parseEvent(e.topic, e.value);
          if (
            !parsed ||
            parsed.name !== "Accepted" ||
            parsed.data.quantity === undefined ||
            parsed.data.amount === undefined
          )
            return [];
          return [
            {
              id: Array.from(parsed.data.delivery_id, (b) =>
                b.toString(16).padStart(2, "0"),
              ).join(""),
              quantity: parsed.data.quantity,
              amount: parsed.data.amount,
              hash: e.txHash,
              time: e.ledgerClosedAt,
            },
          ];
        }),
      );
      setEventNotice(
        `Events from the last 1,000 ledgers, subject to RPC availability. ${response.events.length >= 100 ? "The 100-event limit was reached; additional results may be missing. " : ""}Older history may be missing; contract state is authoritative.`,
      );
      setEventState("ready");
    } catch {
      if (request !== eventRequest.current) return;
      setEvents([]);
      setEventState("unavailable");
      setEventNotice(
        "Delivery event history is unavailable. Use receipt lookup to verify a delivery ID.",
      );
    }
  }
  async function checkDelivery() {
    const request = ++receiptRequest.current;
    setDeliveryRecord("Checking delivery…");
    try {
      await networkCheck();
      if (request !== receiptRequest.current) return;
      const d = (
        await client(undefined, selectedContract).get_delivery({
          id: hexToBytes(id),
          delivery_id: hexToBytes(receiptId),
        })
      ).result.unwrap();
      if (request !== receiptRequest.current) return;
      setDeliveryRecord(
        `${d.quantity} units · ${formatAmount(d.amount)} ${selectedAsset}`,
      );
    } catch (e) {
      if (request !== receiptRequest.current) return;
      setDeliveryRecord(err(e));
    }
  }
  async function copyOrderId() {
    try {
      await navigator.clipboard.writeText(id);
      setCopyMessage("Order ID copied.");
    } catch {
      setCopyMessage(
        "Could not copy. Select the order ID to copy it manually.",
      );
    }
  }
  const remaining = order
    ? order.deposited - order.released - order.refunded
    : 0n;
  const expired =
    !!order && ledgerTime !== null && expiredAtLedger(order.expiry, ledgerTime);
  return (
    <main id="main-content" tabIndex={-1} className="section detail">
      <div className="detail-top">
        <div>
          <Badge>Order details</Badge>
          <h1>
            A clearer
            <br />
            <em>picture.</em>
          </h1>
          <p>Settlement state read from Stellar testnet.</p>
        </div>
        <Link reloadDocument className="button soft" to="/">
          <ArrowLeft size={16} /> Back to overview
        </Link>
      </div>
      {error && (
        <div className="error-box" role="alert">
          {error} <button onClick={refresh}>Refresh</button>
        </div>
      )}
      {loading && !order ? (
        <div className="panel" role="status">
          Loading order from testnet…
        </div>
      ) : (
        order && (
          <>
            <div className="order-head">
              <div>
                <span className="eyebrow">
                  <span>01</span> ORDER
                </span>
                <h2>
                  Order <code>{short(id)}</code>
                </h2>
                <p className="muted">
                  Updated {updated || "unknown"}
                  {ledgerSequence !== null
                    ? ` · ledger ${ledgerSequence}`
                    : ""}{" "}
                  ·{" "}
                  <button className="link-button" onClick={refresh}>
                    Refresh
                  </button>{" "}
                  ·{" "}
                  {stale || !navigator.onLine
                    ? "Stale: refresh before signing"
                    : "Online"}
                </p>
              </div>
              <span className="status">
                <span className="status-dot" aria-hidden="true" />{" "}
                {order.status.tag === "Open" && expired
                  ? "Expired · refundable"
                  : order.status.tag}
              </span>
            </div>
            <div className="detail-grid">
              <div>
                <div className="stat-grid">
                  <div className="stat">
                    <span>Deposited</span>
                    <strong>{formatAmount(order.deposited)}</strong>
                    <small>{selectedAsset}</small>
                  </div>
                  <div className="stat">
                    <span>Released</span>
                    <strong>{formatAmount(order.released)}</strong>
                    <small>{selectedAsset}</small>
                  </div>
                  <div className="stat">
                    <span>Remaining</span>
                    <strong>{formatAmount(remaining)}</strong>
                    <small>{selectedAsset}</small>
                  </div>
                  <div className="stat">
                    <span>Refunded</span>
                    <strong>{formatAmount(order.refunded)}</strong>
                    <small>{selectedAsset}</small>
                  </div>
                </div>
                <div className="panel progress-panel">
                  <div className="between">
                    <div>
                      <span className="eyebrow">
                        <span>02</span> FULFILLMENT
                      </span>
                      <h3>Progress, made clear.</h3>
                    </div>
                    <strong>
                      {order.quantity_accepted.toString()} /{" "}
                      {order.quantity_total.toString()}
                    </strong>
                  </div>
                  <div
                    className="progress"
                    role="progressbar"
                    aria-label="Accepted units"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Number(
                      (order.quantity_accepted * 100n) / order.quantity_total,
                    )}
                    aria-valuetext={`${order.quantity_accepted} of ${order.quantity_total} units accepted`}
                  >
                    <div
                      style={{
                        width: `${Number((order.quantity_accepted * 10000n) / order.quantity_total) / 100}%`,
                      }}
                    />
                  </div>
                  <div className="between muted">
                    <span>Accepted units</span>
                    <span>
                      {(
                        order.quantity_total - order.quantity_accepted
                      ).toString()}{" "}
                      {order.status.tag === "Refunded"
                        ? "units not accepted"
                        : "units remaining"}
                    </span>
                  </div>
                </div>
                <div className="panel terms">
                  <h3>Order terms</h3>
                  <dl>
                    <div>
                      <dt>Buyer</dt>
                      <dd>
                        <code>{order.buyer}</code>
                      </dd>
                    </div>
                    <div>
                      <dt>Supplier</dt>
                      <dd>
                        <code>{order.supplier}</code>
                      </dd>
                    </div>
                    <div>
                      <dt>Unit price</dt>
                      <dd>
                        {formatAmount(order.unit_price)} {selectedAsset}
                      </dd>
                    </div>
                    <div>
                      <dt>Next sequence</dt>
                      <dd>{order.next_sequence.toString()}</dd>
                    </div>
                    <div>
                      <dt>Expiry</dt>
                      <dd>
                        {new Date(Number(order.expiry) * 1000).toLocaleString()}
                        <br />
                        <span className="muted">
                          {new Date(Number(order.expiry) * 1000).toUTCString()}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Order ID</dt>
                      <dd>
                        <code>{id}</code>{" "}
                        <button
                          className="icon-button"
                          aria-label="Copy order ID"
                          onClick={() => void copyOrderId()}
                        >
                          <Copy size={15} />
                        </button>
                        <span className="hint" role="status">
                          {copyMessage}
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="panel">
                  <h3>Delivery timeline</h3>
                  <p className="hint" role="status">
                    {eventState === "loading"
                      ? "Loading recent delivery events…"
                      : eventNotice}
                  </p>
                  {eventState === "ready" && events.length === 0 ? (
                    <p className="muted">No recent delivery events found.</p>
                  ) : eventState === "ready" ? (
                    events.slice((eventPage - 1) * pageSize, eventPage * pageSize).map((e) => (
                      <div className="timeline-row" key={e.hash + e.id}>
                        <span className="timeline-dot">
                          <Check size={14} />
                        </span>
                        <div>
                          <strong>
                            {e.quantity.toString()} units accepted ·{" "}
                            {formatAmount(e.amount)} {selectedAsset}
                          </strong>
                          <p className="hint">
                            {new Date(e.time).toLocaleString()} · ID{" "}
                            <code>{short(e.id)}</code>
                          </p>
                        </div>
                        <a
                          href={explorer("tx", e.hash)}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="View delivery transaction"
                        >
                          <ExternalLink size={16} />
                        </a>
                      </div>
                    ))
                  ) : null}
                  {eventState === "ready" && <Pagination label="Delivery" page={eventPage} total={events.length} setPage={setEventPage} />}
                </div>
                <div className="panel">
                  <h3>Delivery receipt lookup</h3>
                  <p className="muted">
                    Enter a delivery ID to verify its quantity and amount
                    against contract state.
                  </p>
                  <form
                    className="inline-input"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void checkDelivery();
                    }}
                  >
                    <input
                      aria-label="Delivery ID"
                      value={receiptId}
                      onChange={(e) => {
                        receiptRequest.current += 1;
                        setDeliveryRecord("");
                        setReceiptId(e.target.value);
                      }}
                      placeholder="Enter delivery ID"
                    />
                    <button type="submit" aria-label="Find delivery">
                      <ArrowRight size={19} />
                    </button>
                  </form>
                  {deliveryRecord && <p role="status">{deliveryRecord}</p>}
                </div>
              </div>
              <aside>
                <div className="panel action-card">
                  <span className="eyebrow">
                    <span>03</span> BUYER ACTION
                  </span>
                  <h3>
                    {order.status.tag === "Completed"
                      ? "Order completed"
                      : order.status.tag === "Refunded"
                        ? "Order refunded"
                        : expired
                          ? "Refund remainder"
                          : "Accept a delivery"}
                  </h3>
                  <p className="muted">
                    {order.status.tag !== "Open"
                      ? "This order is in a terminal state and cannot be changed."
                      : expired
                        ? "After expiry, the buyer can sign to return the unspent amount. This does not happen automatically."
                        : "Each acceptance is irreversible and pays the supplier immediately."}
                  </p>
                  {!wallet && order.status.tag === "Open" && (
                    <p className="hint">Pages load separately. Connect your wallet here to review and sign a buyer action.</p>
                  )}
                  {order.status.tag !== "Open" ? null : !wallet ? (
                    <button className="button dark wide" onClick={connect}>
                      Connect wallet <ArrowRight size={16} />
                    </button>
                  ) : wallet !== order.buyer ? (
                    <p className="hint">
                      Connected as {short(wallet)}. Only the buyer may sign
                      actions.
                    </p>
                  ) : (
                    <>
                      {!expired && (
                        <>
                          <label htmlFor="accept-qty">Units to accept</label>
                          <input
                            id="accept-qty"
                            inputMode="numeric"
                            value={qty}
                            onChange={(e) => {
                              setQty(e.target.value);
                              setConfirmed(false);
                            }}
                            placeholder="0"
                          />
                          <label htmlFor="delivery-id">
                            Stable delivery ID
                          </label>
                          <input
                            id="delivery-id"
                            value={delivery}
                            onChange={(e) => {
                              setDelivery(e.target.value);
                              setConfirmed(false);
                            }}
                          />
                          <p className="hint">
                            Keep this ID if a transaction becomes pending. The
                            same ID cannot pay twice.
                          </p>
                          <div className="summary-row">
                            <span>Supplier receives</span>
                            <strong>
                              {/^\d+$/.test(qty)
                                ? formatAmount(BigInt(qty) * order.unit_price)
                                : "Enter units"}{" "}
                              {/^\d+$/.test(qty) && <small>{selectedAsset}</small>}
                            </strong>
                          </div>
                        </>
                      )}
                      <div className="review">
                        <strong>Transaction review</strong>
                        <p>
                          Signer: <code>{order.buyer}</code>
                        </p>
                        <p>
                          {expired ? "Refund recipient" : "Payout recipient"}:{" "}
                          <code>{expired ? order.buyer : order.supplier}</code>
                        </p>
                        {!expired && (
                          <p>
                            Acceptance sequence:{" "}
                            {order.next_sequence.toString()} · delivery ID:{" "}
                            <code>{delivery}</code>
                          </p>
                        )}
                        <p>Network: Stellar testnet · Asset: {selectedAsset}</p>
                      </div>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={confirmed}
                          onChange={(e) => setConfirmed(e.target.checked)}
                        />
                        <span>
                          {expired
                            ? `I understand ${formatAmount(remaining)} ${selectedAsset} will return to the buyer.`
                            : "I confirm these units were accepted and this payment is irreversible."}
                        </span>
                      </label>
                      <button
                        className="button blue-button wide"
                        disabled={
                          busy ||
                          loading ||
                          !!pending() ||
                          stale ||
                          !navigator.onLine
                        }
                        onClick={() => act(expired ? "refund" : "accept")}
                      >
                        {busy
                          ? "Waiting for wallet / network…"
                          : expired
                            ? "Sign refund"
                            : "Review and sign acceptance"}{" "}
                        <ArrowRight size={16} />
                      </button>
                    </>
                  )}
                </div>
                <div className="panel small-panel">
                  <h3>How to read this order</h3>
                  <p>
                    Deposited is the original funded value. Released is the
                    value of accepted units. Refunded is the amount returned
                    after expiry. Remaining is deposited minus released and
                    refunded.
                  </p>
                  <p>
                    Order and delivery IDs are public. A sequence number
                    protects against stale acceptance attempts; if a transaction
                    is uncertain, check its hash and order state before trying
                    again.
                  </p>
                  <p>
                    Expiry is based on the latest ledger time at refresh.
                    Refresh again near expiry; the next ledger may cross the
                    boundary before your transaction executes. A completed or
                    refunded order cannot be changed.
                  </p>
                </div>
                <div className="panel small-panel">
                  <h3>Verify independently</h3>
                  <p className="muted">
                    Contract state is authoritative. Events and explorer links
                    are supporting evidence.
                  </p>
                  <a
                    className="text-link"
                    href={explorer("contract", selectedContract)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Contract on Stellar Expert <ExternalLink size={15} />
                  </a>
                  {hash && (
                    <a
                      className="text-link"
                      href={explorer("tx", hash)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View transaction {short(hash)} <ExternalLink size={15} />
                    </a>
                  )}
                  <p className="tiny">
                    {selectedAsset} · test asset · 7 decimals
                    <br />
                    Issuer <code>{selectedIssuer}</code>
                    <br />
                    Token <code>{selectedToken}</code>
                  </p>
                </div>
              </aside>
            </div>
          </>
        )
      )}
    </main>
  );
}

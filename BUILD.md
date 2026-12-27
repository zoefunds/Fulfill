# Fulfill — Master build specification

**Pay for what arrives. Protect what doesn't.**

Original specification v1.0 | 26 December 2026. Retained requirements baseline, not a current status report. The user-approved addendum below and docs/DELIVERY-LEDGER.md describe the current scope; docs/EVIDENCE.md records actual deployments and tests.

## 1. Mission and scope

Build a quantity-aware purchase-order settlement application for small buyers and suppliers who accept deliveries in batches. A buyer prefunds a fixed-price order; each authorized acceptance releases exactly the value of newly accepted units. The remainder stays locked until further acceptance or the agreed expiry. Both parties can inspect the same settlement state and receipts without trusting the frontend's accounting.

Illustrative scenario: a clinic orders 100 boxes at 10 test dollars each. It receives 70, approves those units, and the supplier receives 700. The remaining 300 stays protected. A repeated delivery ID cannot trigger another payout. At expiry, the buyer can reclaim the unspent amount. No real medical records or real commerce are involved.

## 2. Competition and preflight gate

Organizer material supplied by the user establishes: submissions Dec 14–29, 2026; official DoraHacks countdown controls; public full-source repository; testnet or mainnet contract IDs/transaction hashes; reproducible setup or live link; optional video; only work during submission period scored. Rubric: working product 30, innovation 25, market fit 25, code quality 20; working product breaks ties. No misleading claims or judging manipulation. Eligibility and exact closing hour must be confirmed by entrant. Use testnet only; no paid services or mainnet transactions. Assume solo AI-assisted development and roughly 45 working hours, subject to actual remaining time.

Before implementation, spend at most 3 hours on a documented gate:

- Check Trustless Work (https://www.trustlesswork.com/), its current contracts and documentation, Stellar ecosystem DB (https://github.com/lumenloop/stellar-ecosystem-db), prior hackathon projects, accessible Full Orbit BUIDLs, and conventional procurement/partial receipt systems. Compare unit-price immutability, partial releases, replay protection, expiry, authorization and receipts. Record actual URLs, date, coverage and unknowns in docs/RESEARCH.md. Do not infer feature absence from silence. If equivalent functionality exists, stop and propose a meaningful differentiation for approval.
- Find credible operational sources for partial receipts, invoice discrepancies and credit notes; distinguish evidence from hypothetical use cases. If demand is unsupported, label it a hypothesis and propose validation. Do not fabricate interviews or metrics.
- Verify protocol, SDK, token, auth, TTL, wallet and RPC documentation; check installed tools and testnet connectivity without moving funds. Record commands and outcomes in docs/PREFLIGHT.md. If required dependencies fail, propose fallback or stop. Do not claim the current gallery was reviewed if inaccessible.
- Verify licenses and document AI assistance and reused dependencies. Confirm time budget. Do not submit on the user's behalf.

## 3. Product requirements and user journeys

P0 actors: buyer, supplier, public read-only observer. Buyer and supplier are distinct Stellar addresses. A receiving officer is P1 only. No registration server, marketplace, AI agent, credit, cross-chain bridge, private payments, automatic shipment verification or real-money use.

Buyer creates order with supplier address, token, quantity, price in atomic units, expiry, random order ID and optional off-chain label. Review total and explicit expiry terms; sign one atomic create-and-fund transaction. Supplier shares or views order via ID. Buyer records accepted delivery quantity and a stable random delivery ID, reviews exact payout and signs. Supplier can view payout and receipt. After expiry, buyer signs refund of all remaining funds. Observer opens order URL and inspects contract state and transaction links. All actions show network, signer, amount, status and consequences before signing.

Buyer acceptance is irrevocable once confirmed. Supplier must agree commercially to buyer-controlled acceptance and expiry before participating; P0 does not implement a supplier consent handshake or arbitration. Buyer can withhold acceptance even if goods arrive; supplier bears this risk. Explicitly display this limitation. Do not advertise mutual protection from all disputes. No unilateral early cancellation. A supplier who rejects terms should not ship. No on-chain personal names, addresses, invoices, medical details or photos.

## 4. Contract design (proposed interface; verify against SDK)

One Soroban contract supports multiple orders, using an allowlisted test asset configured at initialization. Prefer a documented testnet Stellar Asset Contract (SAC); if unavailable, use a clearly labeled locally issued test asset and document setup. No arbitrary token input. Immutable token configuration; no administrator withdrawal or upgrade backdoor. Use standard token client and checked integer arithmetic. Reject nonpositive amounts, same-party orders, invalid expiry and overflow. Use bounded inputs and constant-time lookups, not unbounded arrays.

Order fields: id (BytesN<32>), buyer, supplier, quantity_total (u64), unit_price (i128 atomic units), quantity_accepted, deposited, released, refunded, expiry (ledger time), status (Open, Completed, Refunded). Derive remaining = deposited - released - refunded. Optional display metadata lives off-chain; no trust in it. Store per-order delivery records keyed by (order_id, delivery_id), containing quantity and amount. Store persistent order and replay records, with explicit TTL maintenance/restore strategy. Never allow replay keys to expire while an order can still accept deliveries; verify archival behavior on current protocol. If this cannot be ensured, use a monotonic per-order sequence plus stable delivery ID and document replay semantics before proceeding.

Proposed methods:

- initialize(token): one-time configuration; deployment/initialization must not permit hostile takeover (use constructor if supported).
- create_order(id, buyer, supplier, quantity, unit_price, expiry): buyer.require_auth(); validate; ensure unused ID; calculate total checked; transfer buyer -> contract; persist order; emit OrderFunded. Atomic failure must leave no partial order or funds.
- accept_delivery(id, delivery_id, quantity): load order; buyer.require_auth(); require Open and now < expiry; reject duplicate ID and excess quantity; checked payout = quantity * unit_price; update state and record; transfer contract -> supplier using verified Soroban contract authorization semantics; emit DeliveryAccepted; mark Completed when accepted == total. Atomic rollback on any failure.
- refund_expired(id): buyer.require_auth(); require Open and now >= expiry; refund remaining to immutable buyer; set Refunded; emit OrderRefunded. No refund for Completed or Refunded.
- get_order(id), get_delivery(id, delivery_id): read-only state; typed errors for missing records.

Use verified ledger timestamp units; do not assume millisecond semantics from marketing. Define exact boundary: acceptance strictly before expiry, refund at or after expiry. No grace period in P0. Refund requires a transaction; it is not automatic. Do not promise scheduled execution.

### State machine and invariants

Nonexistent -> Open (funded) -> Open (partial acceptance) -> Completed (all units accepted) OR Refunded (expiry and remainder returned). Terminal states immutable. An expired Open order is logically refundable, not automatically refunded.

For every successful transition:

- deposited = total_quantity * unit_price; released = accepted_quantity * unit_price.
- deposited = released + refunded + remaining; all amounts nonnegative.
- 0 <= accepted_quantity <= total_quantity.
- Completed implies remaining == 0 and refunded == 0; Refunded implies remaining == 0.
- Each accepted delivery ID is used at most once per order. Same ID across distinct orders is permitted.
- Aggregate outstanding liabilities must not exceed actual contract token balance. Direct unsolicited transfers are surplus, never credited to orders. No sweep in P0; document stranded surplus risk.
- Failed transactions change neither settlement state nor balances. Network fees may still apply.

Events: compact versioned topics for funded, accepted, completed and refunded; include order ID, relevant delivery ID, quantities and atomic amounts. Confirm event limits and SDK syntax. Contract state is authoritative; events aid discovery only.

## 5. Architecture and stack

Proposed monorepo: Rust Soroban contract + React/TypeScript/Vite frontend, typed contract bindings generated by Stellar CLI where supported, Stellar JS SDK and Stellar Wallets Kit or one supported wallet adapter. Use CSS design tokens and accessible components. No backend required for P0. Local browser storage for non-sensitive order bookmarks and pending transaction hashes; no keys or authoritative balances. Public order lookup by ID; optional event indexing P1. Static hosting optional. Never expose private keys in browser, repo, logs or screenshots.

Organizer baseline: Protocol 30, CLI 30.0.1, Rust SDK 30.0.0, JS SDK 17.4.0, Node >=22.12. Verify current compatible versions and lock them; record any deviations. Use testnet network passphrase, RPC URL, contract ID, asset ID and explorer base as public configuration. Validate network on signing and read operations. Do not use mainnet fallback.

Flow: UI -> typed transaction builder -> RPC simulation -> wallet review/sign -> submit -> poll transaction status -> refresh authoritative contract state -> show receipt. Handle simulation errors, user cancellation, insufficient balance, expired auth, RPC timeouts, pending/unknown status and failed transactions. Never blindly resubmit a financial operation after timeout: query hash and order/delivery state first; reuse stable intent ID when retrying. Display stale data with last updated timestamp. Disable duplicate clicks but rely on contract for security.

Suggested tree:

```
contracts/fulfill/src/{lib,types,errors,test}.rs
web/src/{components,pages,stellar,domain,styles}/
scripts/{setup,deploy,demo,verify}/
docs/{RESEARCH,PREFLIGHT,ARCHITECTURE,SECURITY,EVIDENCE,DEMO}.md
README.md
AGENTS.md
BUILD.md
.env.example
```

Use exact file names as practical, not mandatory scaffolding. Provide one root command to run demo UI after documented prerequisites; provide separate deploy, test and verification commands. Do not invent commands in README before testing them.

## 6. UX specification

Visual identity: calm professional procurement tool; warm off-white background, ink text, teal for settled, amber for pending/expiry, red for errors; high contrast, readable typography, responsive layout. Avoid crypto casino aesthetics, excessive gradients and fake dashboards. Use plain language and show testnet prominently.

Routes: `/` product overview and order lookup; `/orders/new` creation; `/orders/:id` shared order detail; `/orders/:id/receipt/:deliveryId` receipt view if useful; `/demo` guided testnet walkthrough. Dashboard may be a local bookmark list, clearly labeled rather than falsely claiming all orders indexed.

Order detail: header with order ID/status, buyer/supplier addresses with copy, agreed quantity/unit price, expiry in local time plus UTC, deposited/released/refunded/remaining summary, segmented fulfillment bar with text equivalents, delivery timeline, authorized actions, explorer links. Accept form shows quantity remaining, exact payout, delivery reference and explicit irreversible confirmation. Refund action explains expiry and amount. Read-only users see no signing actions. Provide keyboard navigation, visible focus, screen-reader labels, non-color status indicators, mobile layout at 360px, reduced motion, loading/empty/error states. Use exact decimal parsing to atomic units with bigint; never JS floating point for money. Show asset issuer/contract and decimals; do not label test tokens as real USD.

Offline: read cached state only with stale warning; no offline signing queue or silent financial execution. Reconnect and refresh before enabling actions. No credentials required for read-only judge view.

## 7. Sponsor integration map

P0: Soroban contract enforces invariant and authorization; SAC transfers real testnet tokens; RPC simulates/submits/reads; contract events and transaction hashes prove settlement; ledger time enforces expiry. Evidence: deployed ID, funded/accepted/refunded hashes, actual state and token balance checks, tests.

P1 only after P0 passes: Protocol 30 muxed contract addresses for attribution, only if documented semantics support safe order funding without bypassing atomic creation. Otherwise omit. Protocol 27 delegated auth for a constrained receiving officer only if verified smart-account policy enforces order scope, amount, expiry and revocation; otherwise omit. Never substitute a UI role check for on-chain auth. No feature claim until verified.

References (provided by organizer; recheck before use):
- https://developers.stellar.org/docs/networks/software-versions
- https://developers.stellar.org/docs/build/smart-contracts/overview
- https://developers.stellar.org/docs/tokens/stellar-asset-contract
- https://developers.stellar.org/docs/data/apis/rpc
- https://developers.stellar.org/docs/tools/cli
- https://stellarwalletskit.dev
- https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide
- https://developers.stellar.org/docs/build/smart-contracts/example-contracts/delegate-auth
- https://developers.stellar.org/docs/build/guides/testing/fuzzing
- https://lab.stellar.org/network-limits
- https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail
- https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas

## 8. Threat model and test plan

Trust boundary: blockchain enforces financial rules; buyer attests acceptance; supplier decides whether to ship; wallet protects keys; RPC/frontend can be unavailable or misleading. No physical verification, independent arbitration, production audit or legal enforceability claims. No sensitive data on public chain. Protect against wrong-network signing, malicious inputs, spoofed assets, replay, integer overflow, unauthorized calls, storage archival, races and accidental duplicate submission. Validate all inputs on contract, not only UI. No blanket auth mocks in negative tests; use explicit signers and real authorization integration checks. Verify token transfer failures roll back state. Review dependency licenses and secret scanning.

Required automated cases:

| Case | Expected |
|---|---|
| Fund 100 x 10 | 1000 held; order Open |
| Accept 70 | 700 released, 300 remaining |
| Repeat same delivery ID | reject, no additional transfer |
| Accept 31 more | reject |
| Accept remaining 30 | Completed; 1000 total released |
| Separate order: accept 70 then expire | refund 300, terminal Refunded |
| Refund early / accept at expiry | reject |
| Refund exactly at expiry | succeed |
| Unauthorized acceptance/refund | reject |
| Duplicate order ID | reject |
| Zero/negative/overflow values | reject |
| Insufficient buyer funds | no order created |
| Transfer failure | rollback state |
| Multiple orders | isolated accounting and IDs |
| Terminal replay | reject |
| TTL/restore scenario | no replay or lost liability |
| Concurrent acceptances | no over-release; refresh stale UI |

Property tests: generate bounded sequences of accepts, time advances and refunds; assert invariants after each success and unchanged state after failure. Frontend tests: exact decimal conversion, validation, status rendering, wallet rejection, timeout recovery, mobile and keyboard. End-to-end testnet: actual funding, partial acceptance, duplicate refusal (simulation rejection acceptable if labeled), expiry refund on a separate order, balance verification and explorer links. Keep testnet keys local and use dedicated throwaway accounts; never request seed phrases. Do not run real-money transactions.

## 9. Execution plan and gates

45-hour estimate, not a promise. Confirm official countdown and reserve submission buffer.

| Hours | Milestone | Exit criterion |
|---|---|---|
| 0–3 | Preflight | evidence and dependency gate passed |
| 3–10 | Contract | compile, core state transitions |
| 10–15 | Tests | invariants and negative cases pass |
| 15–22 | UI | complete buyer/read-only flow |
| 22–27 | Testnet integration | real hashes and balances |
| 27–31 | Optional P1 | only if P0 complete |
| 31–35 | Polish | mobile, recovery, accessibility |
| 35–39 | Evidence and README | fresh-clone reproduction |
| 39–45 | Contingency | fixes and submission buffer |

P0 is mandatory. P1: supplier acceptance handshake, delegated receiving officer OR muxed attribution (choose one only if feasible), receipt export, optional event index. P2 after hackathon: arbitration with explicit consent, multi-line orders, ERP integration, privacy and regulated production deployment. Cut P1 first, then dashboards and optional styling; never cut authorization, accounting tests, honest evidence or run instructions. If time is short, prioritize contract + minimal usable UI + real testnet proof.

## 10. Acceptance criteria and evidence

Targets, not achieved metrics: a judge can understand and reproduce the primary route in under three minutes after setup; 100% of required invariant cases pass; duplicate payout equals zero; exact 700/300 split in illustrative scenario; fresh clone builds with documented commands; no secrets committed; mobile UI works. Baseline comparison is illustrative manual full-payment/refund workflow, not a measured customer study.

Create docs/EVIDENCE.md with network, deployment date, commit SHA, contract and token IDs, actual transaction hashes, before/after balances, test commands and real outputs, rejected attempts and limitations. Distinguish local tests, fixtures, testnet transactions, simulations and unimplemented features. Never fabricate hash or screenshot. Provide read-only verification script that queries contract state and reconciles amounts. Testnet may reset; document redeployment and evidence retention. README must include product, audience, architecture, sponsor-to-evidence table, prerequisites, env vars, one run command, test/deploy steps, demo link if available, security boundaries, licenses, AI assistance, known issues and exact reproduction path.

## 11. Judge demonstration and pitch

30-second pitch: Businesses should not chase refunds for goods they never received. Fulfill turns a funded purchase order into a quantity-aware payment commitment on Stellar. Accept 70 of 100 units and the supplier receives exactly 70% of the agreed value. The rest remains protected until further acceptance or expiry. Every settlement is independently inspectable, and replay cannot pay twice. We verify acceptance, not physical delivery.

2–3 minute demo: 0:00 show illustrative short shipment; 0:20 fund order on testnet or show previously funded order with real hash; 0:45 accept 70; 1:10 inspect 700/300 split and actual transaction; 1:30 repeat same ID and show rejection; 1:50 show separate already-expired partially fulfilled order and refund remaining 300; 2:15 show tests, contract ID and explorer. Label pre-funded or replayed steps. Do not fake fast expiry or claim a simulation is a confirmed transaction. Provide fallback recorded demo with original hashes if RPC fails.

Judging strategy: working product (30) reproducible core; innovation (25) quantity-aware invariant and replay prevention, bounded by competitor findings; market fit (25) evidence of short-delivery reconciliation and specific buyers; code quality (20) clear typed contract, tests, security and docs. No predicted score is a guarantee.

## 12. Release checklist and unresolved decisions

- [ ] Preflight and competitor differentiation verified or explicitly approved despite uncertainty.
- [ ] Entrant confirms eligibility and official countdown.
- [ ] Testnet contract deployed, verified IDs and hashes recorded.
- [ ] All P0 tests and fresh-clone run pass.
- [ ] No secrets, real personal data, mainnet operations or unsupported claims.
- [ ] Public repository and license; AI assistance disclosed; work within event period identified.
- [ ] README, demo and evidence consistent with actual implementation.
- [ ] User reviews final submission; agent does not submit or spend money without permission.

Open decisions: exact test asset, wallet adapter, expiry/TTL implementation, competitor overlap, actual available hours and hosting. Resolve by preflight; document decisions and evidence. This specification deliberately chooses buyer-controlled acceptance, one fixed-price line item, testnet and no arbitration for P0. These are proposed design choices, not user-confirmed commercial requirements.

## User-approved scope addendum: December 27, 2026

The current product category is **B2B payments and procurement reconciliation**. The approved extension adds supplier-recorded batches, buyer classifications (received, damaged, missing and awaiting), supplier responses, explicit buyer-authorized incremental payments, unresolved quantities and deadlines, immutable shared history, and downloadable reconciliation statements. The companion ledger binds the existing buyer-controlled settlement contract. It does not independently verify physical delivery or resolve disputes. See docs/DELIVERY-LEDGER.md for implemented limits and docs/EVIDENCE.md for actual testnet results. Removed experimental assessment infrastructure is outside the current product.


### Superseding agreed-order workflow

The owner subsequently approved a named agreed arbitrator and an explicitly agreed fallback split, supplier on-chain agreement before shipment, buyer receipt checklists, and replacement confirmation under fixed order/delivery IDs. These supersede the original buyer-only refund and no-arbitration rules for new orders. The current implementation is the schema-2 contract described in docs/SETTLEMENT-V2.md. Earlier funded records retain their original rules and are accessible only through the recovery workflow. Current routes, limitations and measured verification are documented in docs/AUDIT.md and docs/EVIDENCE.md; historical milestones above are not evidence of current completion.

# Fulfill

**B2B payments and procurement reconciliation.**

**What arrived, what do we owe, and what is still outstanding?** Fulfill gives small wholesalers and their business customers one shared record of an order, its deliveries, receipt discrepancies and payments. A buyer funds agreed terms on Stellar testnet. Payments follow the buyer's acceptance of usable units; damaged or missing units remain visible until replacement, mutual refund or the agreed dispute process resolves them.

[Open the application](https://fulfill-topaz.vercel.app) · [Guided testnet demo](https://fulfill-topaz.vercel.app/demo) · [Evidence](docs/EVIDENCE.md) · [User guide](docs/USER-GUIDE.md) · [Security boundaries](docs/SECURITY.md)

[Watch or download the 90-second narrated demo](https://raw.githubusercontent.com/zoefunds/Fulfill/main/docs/media/fulfill-demo-90s.mp4) · [Captions](docs/media/fulfill-demo-90s.srt). Recorded deployed-interface walkthrough, with synthetic ElevenLabs narration; no new transaction is signed in the video.

> Experimental Stellar testnet software. All demonstrated goods are fictional and all demonstrated tokens have no real-world value. Fulfill records authenticated participant declarations; it does not independently verify physical delivery. No mainnet deployment or hackathon submission has been made.

## Start here: the judge's verification path

No wallet or signing key is needed to inspect the confirmed example.

1. Open the [guided demo](https://fulfill-topaz.vercel.app/demo). It describes six previously confirmed transactions, with explorer links.
2. Open the [completed order](https://fulfill-topaz.vercel.app/orders/3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011). It funded **100 fictional units at 0.001 testnet USDC**, for **0.10 USDC** total.
3. Expand delivery revision history: supplier agreement and shipment were followed by the buyer's **80 usable / 20 damaged** report. The usable units paid **0.08 USDC**.
4. Inspect the replacement declaration and buyer confirmation. The original delivery ID stayed fixed and the remaining **0.02 USDC** was paid once.
5. Check the final totals: **0.10 deposited, 0.10 released, zero refunded and zero held**. Download the JSON or CSV current-state statement.
6. Compare the recorded hashes in [EVIDENCE.md](docs/EVIDENCE.md), or run the independent read-only verifier below.

These steps replay confirmed evidence rather than pretending that a shipment happened during the presentation. Testnet may reset; refresh live state before relying on any recorded ID. A timed presentation and live-test guidance are in [DEMO.md](docs/DEMO.md) and [BROWSER-TEST.md](docs/BROWSER-TEST.md).

## The business problem

A purchase order and a payment do not, by themselves, explain a short or damaged delivery. A buyer may receive only part of an order, accept some units, request replacement of others and disagree with the supplier about the remainder. Both parties need to reconcile quantities with money without losing the history of earlier decisions.

Fulfill focuses on a fixed-price, single-line order between a buyer and a supplier. It connects shipment declarations, buyer receipt reports, replacements and settlement under permanent identifiers. It makes the unsettled quantity and corresponding funds inspectable by both parties.

The intended audience is small wholesalers and their business customers. This is a product hypothesis, not a validated customer-demand claim. No customer interviews, adoption metrics, savings figures or commercial trials are claimed. [RESEARCH.md](docs/RESEARCH.md) compares relevant escrow and procurement products and records the limits of that research.

## What the product does

| Capability | Implemented behavior |
| --- | --- |
| Agreed order terms | Buyer funds immutable parties, quantity, unit price, deadlines, arbitrator and explicit fallback share. Supplier must accept before shipping. |
| Partial deliveries | Supplier allocates an order into delivery batches without exceeding its quantity. Each delivery gets a permanent ID. |
| Receipt checklist | Buyer classifies usable, damaged, missing and awaiting units. A signed report pays only newly accepted usable units. |
| Replacement tracking | Supplier records replacements against the original delivery. Buyer confirmation pays only the newly usable replacement units. |
| Shared history | Numbered delivery revisions retain the action, time and relevant author. Replacement attempts do not erase prior reports. |
| Mutual refund | Either trading party proposes a refund of eligible quantities; the counterparty approves the exact current proposal. |
| Dispute resolution | Buyer can dispute pending units during inspection. The agreed arbitrator can settle before the resolution deadline; afterward only the agreed fallback split applies. |
| Unshipped refund | Buyer can reclaim eligible unshipped units after the relevant deadline. Shipped or disputed balances are excluded. |
| Wallet profile | Shows balances, trustlines, recent transactions and orders whose contract state matches the wallet's buyer, supplier or arbitrator role. |
| Statements | Downloads JSON and CSV containing terms, current delivery states and settlement totals. Historical revisions are viewed separately. |
| Read-only access | Shared order pages and verification scripts can inspect state without connecting a wallet. |
| Existing-fund recovery | Earlier funded records remain accessible under their original contract rules, without an obsolete creation flow. |

## How an order works

### 1. Agree and fund

The buyer selects the supplier and a mutually chosen arbitrator, enters quantity and fixed unit price, and specifies acceptance, shipment, inspection and resolution timing. The supplier fallback share must be explicitly chosen; the app does not claim that any particular split is universally fair.

Funding is atomic: the contract receives the required testnet USDC and creates the order together, or the transaction fails. The supplier then signs acceptance of those immutable terms. Funding does not constitute supplier acceptance.

### 2. Declare a shipment

The supplier records a quantity and public reference. This allocates units from the order once and creates a stable delivery ID. The supplier's on-chain declaration starts the disclosed inspection period. It is a declaration, not proof that goods physically arrived.

### 3. Inspect and pay usable units

The buyer completes the receipt checklist. Categories must reconcile to the shipment's quantity, accounting for units already refunded or resolved. Previously paid units cannot be reclassified as unpaid damage.

The buyer reviews and signs the transaction. Only the increase in accepted usable units is paid:

```text
New payment = newly accepted units × immutable unit price
```

Supplier shipment declarations and replacement declarations do not, by themselves, release money.

### 4. Replace damaged or missing goods

The supplier records a replacement quantity and reference under the same delivery. The buyer confirms how many damaged or missing units became usable and signs the corresponding incremental payment. A replacement is not another payable allocation of the original order.

```text
100 shipped
  → buyer reports 80 usable + 20 damaged
  → payment for 80
  → supplier declares 20 replacements
  → buyer confirms 20 usable replacements
  → payment for the remaining 20
```

Order and delivery IDs stay fixed. Reports and replacement attempts have numbered revisions. Neither replacement declaration nor confirmation silently extends a deadline.

### 5. Resolve what remains

| Situation | Who acts | Financial effect |
| --- | --- | --- |
| Early mutually agreed refund | One party proposes; the counterparty approves | Refunds the eligible quantity to the buyer. Any intervening order mutation invalidates the old proposal. |
| Proposal never accepted | Buyer acts after acceptance deadline | Refunds eligible unshipped funds. |
| Accepted order has unshipped units | Buyer acts after shipment deadline | Refunds only unshipped funds, leaving shipped/disputed allocations untouched. |
| Buyer disputes during inspection | Buyer | Moves pending shipment units into dispute; no immediate payment. |
| Inspection expires with pending units | Anyone can submit timeout action | Moves pending units into dispute; no immediate payment. |
| Dispute before resolution deadline | Named arbitrator | Splits disputed funds according to its authorized decision. |
| Dispute at or after resolution deadline | Anyone can submit fallback action | Executes only the immutable fallback split agreed in the order. |

The supplier share rounds down to atomic token units; the buyer receives the exact remainder. Time passing alone does not execute a transaction. Issuer restrictions or missing trustlines can still prevent token transfers. Full boundary and replacement rules are documented in [SETTLEMENT-V2.md](docs/SETTLEMENT-V2.md).

## Why Stellar is part of the application

| Integration | Purpose | Evidence |
| --- | --- | --- |
| Soroban contract | Enforces party authorization, immutable terms, quantity conservation, revision guards and deadlines | Rust source and invariant tests in `contracts/settlement-v2` |
| Stellar Asset Contract | Transfers actual Circle testnet USDC between buyer, escrow and supplier | Confirmed transactions and before/after balances in [EVIDENCE.md](docs/EVIDENCE.md) |
| Stellar RPC | Network verification, simulation, submission, transaction status and authoritative state reads | Typed client, pending-status handling and read-only verifier |
| Ledger timestamps | Enforce acceptance, shipment, inspection and resolution boundaries | Native boundary tests and confirmed timeout/fallback example |
| Horizon | Account balances, trustlines and recent account transactions | Wallet profile and test-funding page |
| Varial | Participant-controlled testnet transaction signing | Separate buyer, supplier and arbitrator browser evidence |
| Persistent contract storage | Preserves order, delivery and revision records | Direct-ledger inspection; genuine archival restoration remains unverified |

The frontend does not authorize payments. The contract must reject invalid calls even if someone bypasses the website.

## Architecture

```mermaid
flowchart LR
  UI[React pages] --> Client[Typed contract client]
  Client --> RPC[Stellar testnet RPC]
  UI --> Wallet[Varial review and signing]
  Wallet --> Guard[Signer and transaction checks]
  Guard --> Pending[Pending hash and submission]
  Pending --> RPC
  RPC --> Contract[Soroban settlement contract]
  Contract --> Token[Circle testnet USDC SAC]
  RPC --> Refresh[Authoritative state refresh]
  Refresh --> UI
```

The frontend is hosted on Vercel. The current workflow requires no hosted payout worker, server-held signing key or application database. Each participant signs their own actions. The named arbitrator is an address selected by the parties, not a dispute-resolution service operated by the website.

| Location | Responsibility |
| --- | --- |
| `contracts/settlement-v2` | Current agreed-order, checklist, replacement and dispute contract |
| `contracts/fulfill` and `contracts/ledger` | Earlier settlement/reconciliation contracts retained for recovery and reproducibility |
| `web/src/Agreement.tsx` | Current creation and shared order interface |
| `web/src/components/ReceiptChecklist.tsx` | Receipt and replacement review forms |
| `web/src/v2-bindings` | Generated current-contract bindings |
| `web/src/stellar` | Network checks, wallet integration, typed clients and submission handling |
| `web/src/domain` | Exact amount conversion, statements and quantity summaries |
| `web/src/Profile.tsx` | Contract-verified wallet roles and account views |
| `web/scripts/verify-order.mjs` | Independent current-order accounting verification |
| `web/scripts/recovery-plan.mjs` | Read-only storage-key and unsigned restoration planning |
| `docs` | Rules, setup, audit, research, security, demonstration and evidence |

See [ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module map and storage boundaries.

## Pages and navigation

| Route | Purpose |
| --- | --- |
| `/` | Product overview and order lookup |
| `/orders/new` | The single current creation flow |
| `/orders/:id` | Shared terms, deliveries, receipt/replacement actions, settlement and history |
| `/profile` | Connected wallet account, verified orders and recent activity |
| `/faucet` | Friendbot XLM, USDC trustline action and Circle Faucet instructions |
| `/demo` | Clearly labelled confirmed testnet example |
| `/recovery` | Access to earlier funded records under their original rules |

Earlier agreement URLs redirect to current order routes. Historical contracts cannot be erased or silently migrated; recovery preserves the ability to inspect and settle existing records.

## Run locally

### Frontend prerequisites

- Node.js **22.12 or newer** and npm. Recorded clean-checkout verification used Node **26.0.0** and npm **11.12.1**.
- Network access for dependency installation and live Stellar reads.
- No wallet, secret or local environment file is needed for default read-only use.

From the repository root:

```sh
cd web
npm ci
npm run dev
```

Open the address printed by Vite. After dependencies are installed, the one-command root entry point is:

```sh
npm run dev --prefix web
```

The default configuration targets the recorded schema-2 testnet deployment. To override it, copy the root `.env.example` to `web/.env.local` and edit only public configuration:

| Variable | Purpose |
| --- | --- |
| `VITE_SETTLEMENT_V2_CONTRACT_ID` | Current schema-2 settlement deployment |
| `VITE_TOKEN_ID` | Matching Circle testnet USDC SAC |
| `VITE_ASSET_CODE` | Expected asset code, USDC |
| `VITE_ASSET_ISSUER` | Expected Circle testnet issuer |
| `VITE_CONTRACT_ID` | Earlier core contract, recovery only |
| `VITE_LEDGER_CONTRACT_ID` | Earlier companion contract, recovery only |

Never place secret keys in frontend environment variables or Vercel configuration. The adapter checks the network, contract schema and configured asset before actions.

### Wallet and test funds

1. Use a dedicated Varial account on **Stellar testnet**.
2. Open [Get test funds](https://fulfill-topaz.vercel.app/faucet) and connect the intended account.
3. Request Friendbot XLM if the account needs funding. XLM covers reserves and transaction fees; Friendbot does not issue USDC.
4. Add the configured Circle testnet USDC trustline if missing. Both buyer and supplier need the trustline.
5. Request USDC from Circle Faucet for the **buyer's public wallet address**, not the escrow contract address. Complete Circle's verification yourself.
6. Refresh balances, review the parties and confirm the testnet network before signing.

Previously authorized wallet connections reconnect when supported by the wallet; a locked wallet or changed permission may still require interaction. Connecting is not a blanket authorization to sign. The owner reports successful fresh-account browser USDC trustline signing; the matching transaction is independently confirmed in [trustline evidence](docs/evidence/browser-trustline.json).

## Build and test

Run these commands from the repository root:

```sh
npm test --prefix web
npm run build --prefix web
cargo test --workspace --locked
stellar contract build --package fulfill-settlement-v2 --locked
```

The recorded Rust toolchain is **Rust 1.95.0**, **Stellar CLI 30.0.1**, **Soroban SDK 30.0.0**, with the `wasm32v1-none` target. The frontend pins **Stellar JS SDK 17.4.0**. See [SETUP.md](docs/SETUP.md) for installation references and deployment commands.

```sh
rustc --version
stellar --version
rustup target add wasm32v1-none
```

The optional live frontend checks perform real reads without signing:

```sh
VITE_FULFILL_LIVE_TEST=1 npm test --prefix web -- --run src/live-agreement.test.tsx src/live-profile.test.tsx --no-file-parallelism
```

They depend on external RPC/Horizon availability and the recorded testnet data. They are jsdom integration checks, not substitutes for wallet-extension testing.

### Latest recorded validation, December 28, 2026

| Check | Actual result |
| --- | --- |
| Standard frontend/tooling suite | **106 passed**, 4 opt-in live checks skipped |
| Rust workspace suite | **40 passed**: 16 earlier core, 7 companion, 17 current settlement |
| TypeScript and Vite production build | Passed; existing large JavaScript bundle warning remains |
| Current live order/profile tests | Both passed sequentially; initial parallel run timed out on network requests |
| Independent current demo accounting | Verified 1,000,000 atomic units deposited and released, zero refunded/held |
| Clean-checkout frontend reproduction | Commit `6113eff`: `npm ci`, 105 then-current tests and production build passed |
| Clean-checkout Rust reproduction | Fresh target directory passed all 40 tests using the machine's existing toolchain/download cache |
| Production browser checks | Confirmed order balances/history, profile data, wallet reconnection and snapshot downloads; individual signing cases below |

The clean-checkout run predates the final discrepancy-reason presentation regression, which brought the standard suite to 106. A fresh clone is not a fresh operating-system installation. No clean-console claim is made because the test browser has installed-extension/provider errors.

### Confirmed browser transaction evidence

| Path | Evidence record |
| --- | --- |
| Buyer funds, reports usable/damaged goods and confirms replacements | [Buyer lifecycle](docs/evidence/browser-wallet-settlement.json) |
| Supplier agrees, ships and declares replacements | [Supplier lifecycle](docs/evidence/supplier-browser-settlement.json) |
| Supplier approves buyer-proposed unshipped refund | [Supplier refund approval](docs/evidence/browser-refund-settlement.json) |
| Buyer approves supplier-proposed refund and disputes before inspection expiry | [Buyer refund and dispute](docs/evidence/browser-buyer-dispute-refund.json) |
| Named arbitrator executes an award | [Arbitration](docs/evidence/browser-arbitration-settlement.json) |
| Nonparticipant submits timeout dispute and agreed fallback | [Timeout and fallback](docs/evidence/browser-fallback-settlement.json) |

Each record distinguishes browser-signed steps from CLI setup or cleanup. They include confirmed hashes and accounting observations. They do not claim every role/state combination or every possible wallet has been tested.

## Verify the demo independently

After installing web dependencies:

```sh
node web/scripts/verify-order.mjs 3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011
```

This read-only command checks the RPC's testnet passphrase, reads the order and current deliveries directly from ledger entries, verifies quantity and amount accounting, and fails if the order revision changes during the read. It requires no secret and submits no transaction.

Recorded expected amounts are:

```json
{
  "deposited": "1000000",
  "released": "1000000",
  "refunded": "0",
  "held": "0"
}
```

These are atomic USDC units with seven decimal places, not whole dollars. The verifier also reports observed ledgers and TTLs. It does not prove aggregate contract solvency, every historical revision, physical delivery or successful archival restoration.

## Deployment identifiers

| Item | Stellar testnet value |
| --- | --- |
| Current contract, schema 2 | `CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT` |
| Current Wasm hash | `489535197ab60ea9e7d221e718298bfc4674ae1b6a700345b404c7b579d1647c` |
| Circle testnet USDC SAC | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Circle testnet USDC issuer | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |

[Inspect the current contract](https://stellar.expert/explorer/testnet/contract/CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT). Actual deployment and transaction records are in [EVIDENCE.md](docs/EVIDENCE.md). A frontend deployment does not deploy or migrate a contract.

To deploy a separate testnet instance, follow [SETUP.md](docs/SETUP.md) using a funded dedicated CLI identity. A new contract needs its own configuration and confirmed demonstration; recorded order IDs do not migrate automatically. Mainnet deployment is outside this project's authorization.

## Accounting and authorization guarantees under test

The current contract uses checked integer arithmetic and expected order revisions. Tests exercise authorization, stale operations, quantity partitions, replacements, mutual-refund consent, exact deadline boundaries and rollback when a token transfer fails.

- Order parties, quantity, unit price and dispute terms are fixed at funding.
- The supplier cannot ship before agreement or allocate more than the remaining order quantity.
- A shipment's units cannot become a second payable allocation through replacement.
- Buyer payment covers only additional accepted units; paid units cannot be reclassified.
- Deposited funds reconcile to released, refunded and held amounts.
- Disputed funds cannot be consumed by the ordinary unshipped refund path.
- An old refund proposal cannot spend funds after an intervening mutation.
- Fallback uses the agreed split and conserves every atomic unit, including rounding.
- Failed token transfers roll back settlement changes.

The frontend is untrusted for these rules. UI validation, disabled buttons and local storage are conveniences, not the financial security boundary. Tests and engineering review are not an independent security audit.

## Failure handling and known limitations

**Unknown transactions:** the application retains a submitted hash and pauses signing while status is uncertain. A missing result does not establish failure. Check status and contract state before retrying; never blindly fund the same obligation again.

**Wallet identity:** the signing adapter binds the prepared source to the selected testnet account and checks the returned signer and transaction body. Switching accounts requires renewed review. Coordination across tabs is limited to cooperating same-origin tabs where Web Locks are available; separate devices are not coordinated by the browser.

**Archival:** persistent records and contract code can be archived. Read-only simulation does not commit TTL renewal. The recovery planner and unsigned restore simulation were checked, but a genuine public-network archive → restore → stale-payment rejection test remains unverified. Automatic SDK restoration is disabled. Follow [ARCHIVAL-RECOVERY.md](docs/ARCHIVAL-RECOVERY.md); do not interpret missing live data as permission to recreate an obligation.

**Trustlines and assets:** issuer controls, missing trustlines and external faucet limits may block transfers. Fresh-wallet browser trustline signing is user-reported successful and its transaction is independently confirmed. Some refund variants remain unverified. Testnet can reset.

**Physical delivery and disputes:** receipt conditions are participant declarations. The parties trust their selected arbitrator before its deadline and explicitly accept the fallback afterward. The app is not an oracle, arbitrator marketplace or legal adjudication service.

**Public information:** on-chain labels, references and history are public. Do not include names, addresses, invoices, medical information, photos or other private customer data. Use fictional test references.

**Discovery and exports:** profile discovery is bounded by recent retained events and 50 remembered IDs; it is not a complete cross-device index. JSON/CSV exports include the current snapshot, not every historical revision.

**Operational readiness:** the production build has a large-bundle warning. No performance, production readiness, comprehensive security, uniqueness or validated-demand claim is made. The app is testnet-only.

## Differentiation and research

Fulfill's focus is the operational connection between quantities and settlement: fixed delivery IDs, receipt classification, replacement confirmation, explicit unresolved quantities and a shared payment record. Escrow and partial payments already exist in other products; the project does not claim to have invented them.

Research covers Trustless Work and conventional procurement/receipt reconciliation, including Microsoft and Zoho documentation. [RESEARCH.md](docs/RESEARCH.md) provides sources, comparison scope and uncertainty. The proposal for small wholesalers still needs direct business validation. No fabricated interviews or market metrics are included.

## Documentation map

| Document | What it explains |
| --- | --- |
| [USER-GUIDE](docs/USER-GUIDE.md) | Using the pages and role-specific actions |
| [DEMO](docs/DEMO.md) | Judge walkthrough using confirmed records |
| [BROWSER-TEST](docs/BROWSER-TEST.md) | Dedicated testnet wallet steps and observed results |
| [SETUP](docs/SETUP.md) | Toolchains, installation, configuration and deployment |
| [SETTLEMENT-V2](docs/SETTLEMENT-V2.md) | Exact current settlement and replacement rules |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Modules, routes and trust boundaries |
| [EVIDENCE](docs/EVIDENCE.md) | Actual commands, transactions, balances, failures and releases |
| [AUDIT](docs/AUDIT.md) | Requirement alignment and remaining gaps |
| [SECURITY](docs/SECURITY.md) | Threat model, limitations and operational constraints |
| [ARCHIVAL-RECOVERY](docs/ARCHIVAL-RECOVERY.md) | Restore planning and unverified archival gate |
| [RESEARCH](docs/RESEARCH.md) | Competitors and procurement context |
| [SUBMISSION-CHECKLIST](docs/SUBMISSION-CHECKLIST.md) | Readiness and owner-controlled submission requirements |
| [DEPENDENCIES](docs/DEPENDENCIES.md) | Dependency license inventory |

## Submission package

[SUBMISSION.md](docs/SUBMISSION.md) contains a concise project description, judge links, verification summary and disclosure text. The owner approved finalizing today’s materials with genuine public-testnet archival recovery explicitly unverified. This is a disclosed limitation, not a passing recovery test.

## License, AI assistance and submission status

Fulfill source is licensed under [MIT](LICENSE). Dependencies retain their own licenses. Stellar SDK and Varial SDK declare Apache-2.0; React is MIT; Lucide is ISC. The Stellar logo sourced from Simple Icons is CC0-1.0 subject to the trademark owner's policy. See [frontend third-party notices](web/public/THIRD-PARTY-NOTICES.txt). A complete redistribution review remains open.

Codex AI assisted with research, implementation, testing and documentation. Evidence reflects actual commands and transactions rather than generated claims. Dedicated operator-controlled accounts and fictional goods were used for demonstrations.

**The source repository is public:** [zoefunds/Fulfill](https://github.com/zoefunds/Fulfill). The owner authorized publication after a repository/history credential scan on December 28; see [scan record](docs/PUBLICATION.md). The entrant must verify current eligibility and the official deadline and authorize any submission. No entry has been submitted on the owner's behalf.

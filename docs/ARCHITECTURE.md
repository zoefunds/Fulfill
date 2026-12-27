# Current application architecture

Fulfill implements B2B payments and procurement reconciliation on Stellar testnet. The current schema-2 contract is separate from earlier funded contracts. The browser is a presentation and transaction-preparation client, never the authority for balances, quantities, roles or deadlines.

## Components and data flow

```mermaid
flowchart LR
  UI[React pages] --> Bindings[Typed contract client]
  Bindings --> RPC[Stellar testnet RPC]
  UI --> Wallet[Varial wallet review and signing]
  Wallet --> Submit[Hash check and pending record]
  Submit --> RPC
  RPC --> Contract[Settlement v2 contract]
  Contract --> USDC[Circle testnet USDC SAC]
  RPC --> Read[Authoritative state refresh]
  Read --> UI
```

| Component | Responsibility |
| --- | --- |
| `contracts/settlement-v2/src/lib.rs` | Immutable terms, supplier agreement, shipments, receipt payments, replacements, mutual refunds, arbitration, fallback, persistent state and revision guards |
| `web/src/v2-bindings` | Generated typed interface for the matching contract schema |
| `web/src/stellar/settlementV2.ts` | Testnet/schema/token verification and contract client construction |
| `web/src/stellar/client.ts` | Wallet connection, test funds, signature-body checks, submission serialization and pending-status reconciliation |
| `web/src/Agreement.tsx` | Current order creation, state reads, reviewed role-specific actions and paginated delivery history |
| `web/src/components/ReceiptChecklist.tsx` | Receipt and replacement review forms |
| `web/src/Profile.tsx` | Contract-verified buyer/supplier/arbitrator discovery and account views |
| `web/src/domain/orderStatement.ts` | Exact current-state JSON/CSV data, with spreadsheet text escaping |
| `web/scripts/verify-order.mjs` | Independent read-only ledger accounting and live TTL inspection |

The frontend is statically hosted on Vercel. No server-held signing key, hosted payout worker or application database is required by the current workflow. Participants sign their own actions. The arbitrator is an address chosen in the order terms, not an arbitration service operated by the website.

## Current routes

- `/`: product explanation, current order lookup and navigation.
- `/orders/new`: the single current creation flow.
- `/orders/:id`: shared current order, deliveries, receipt/replacement actions, refunds, disputes and snapshots.
- `/profile`: current orders verified against the connected wallet and account information.
- `/faucet`: XLM funding, USDC trustline and external Circle faucet instructions.
- `/demo`: recorded, explicitly labelled testnet example with transaction links.
- `/agreements/new` and `/agreements/:id`: compatibility redirects to current order routes.
- `/recovery` and `/recovery/orders/:id`: earlier funded records under their original permissions. Earlier companion records remain accessible at `/orders/:id/deliveries`.

Existing funded records are not silently migrated. Recovery code does not authorize creating an old-style order from the primary interface.

## Settlement model

The buyer atomically funds fixed quantity times fixed unit price. Supplier acceptance precedes shipment. A shipment allocates units once and creates a permanent delivery ID under the permanent order ID. Reports conserve usable, damaged, missing and awaiting quantities, accounting for units already refunded or resolved. Buyer signatures pay only additional usable units. Supplier replacement declarations allocate no additional payable goods; buyer confirmation pays only additional confirmed replacements.

Every mutation requires the expected order revision. Batch revisions retain the author, action, timestamp and snapshot. The contract checks authorization, quantity bounds, checked arithmetic and deadlines. Token failures roll back the transaction. The frontend's review and disabled states help users but do not enforce these rules.

Either party can propose an early refund and the counterparty approves that exact revision. Disputed funds use the agreed arbitrator before the resolution deadline, then the explicit fallback split. Supplier share rounds down in atomic units; the buyer receives the remainder. Deadlines are measured by ledger time and do not extend when replacements are recorded. A transaction is required for all payouts and refunds.

## Recovery, storage and limitations

Pending transaction hashes are stored locally before sending. An uncertain result keeps signing paused until terminal status is found. Same-origin cooperating tabs use Web Locks when available; separate devices are not coordinated. On-chain revision and accounting checks remain authoritative.

Order and delivery state are persistent Soroban entries. Mutations extend relevant TTLs; read-only simulations do not commit TTL extensions. Archived entries and code may need restoration. Automatic SDK restoration is disabled, and public-network archive/restore/replay verification remains outstanding. A missing live entry must not be treated as proof that an order was never funded.

Profile discovery uses retained events and a bounded local list, not a complete cross-device index. Snapshots include current deliveries and totals, not all historical revisions. Public labels and references must not contain personal information. Neither party declarations nor the contract establish physical delivery. See SECURITY.md, AUDIT.md and EVIDENCE.md for actual verification and limits.

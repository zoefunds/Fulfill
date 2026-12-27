# Shared delivery and payment ledger

Fulfill's current focus is a shared ledger for small wholesalers and their business customers: what was sent, what arrived usable, what is disputed, what has been paid and what remains outstanding. It is testnet software, not a production service or a claim of market uniqueness.

## Workflow

1. Buyer creates and funds a single-line order with fixed supplier, quantity, USDC unit price and expiry. This uses the existing settlement contract unchanged.
2. Open **Delivery ledger** from the order or wallet profile. Share its URL with the supplier. Public reads require no wallet.
3. Supplier connects the order's supplier wallet, records a public goods/batch reference, units sent and expected receipt date. The reference is limited to 80 UTF-8 bytes. Batch quantities cannot exceed the order's total allocation. Each allocation is permanent; review before signing. Replacements relate to the original batch and do not create a second allocation for the same units.
4. Buyer classifies every batch unit into exactly one category: **received usable**, **damaged**, **missing**, or **awaiting delivery**. Their sum must equal sent units. Damaged/missing units require a reason. This separate signed record does not transfer tokens.
5. Buyer reviews **accepted-unit payment**, checks explicit consent and signs. The newly eligible quantity is `received usable - previously paid`. Its payout is that quantity times the original unit price. The companion invokes the existing settlement contract atomically; a failure rolls back ledger changes too.
6. Supplier can sign a response: replacement planned, investigation, revised delivery date, or agreement needed. Responses are proposals, not payment authority. The date cannot extend the order expiry. Buyer revises the same classifications when the issue is resolved and may release newly accepted units.
7. After expiry, no acceptance is possible. Buyer may sign a separate remainder refund on the settlement page. Unpaid and unresolved classifications remain visible. Buyer can update classifications after closure, but the ledger never promises a payment from a closed order.
8. Download CSV or JSON from the statement panel. Downloads contain all current batches, not just the current search/page. Print covers the currently visible page. CSV uses atomic amounts (7 USDC decimals); JSON encodes bigint values as decimal strings. Neither export is an invoice or proof of delivery.

## Records and controls

Each order supports up to 100 batches; each batch supports up to 500 revisions, including creation. Every revision records its author, ledger timestamp, action and full batch state. Batch labels and allocated quantities cannot be edited or deleted. No personal or confidential information should be entered.

Buyer classifications must conserve the sent quantity and cannot reduce received units below already-paid units. Payments require both the expected batch revision and current core sequence; stale requests fail. Supplier responses cannot change buyer classifications or release money. Direct payments through the original settlement page remain possible and are shown separately from batch-attributed payments.

Batch lists use pagination and search. Revision history is paginated separately. Exports include every current batch, regardless of the visible page or filter; they are public reconciliation records, not tax invoices or independent delivery evidence.

## Architecture and deployment

Core settlement: `CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL`.
Companion ledger: `CBYJMOLQV4YLSP5T466ACEFNQLHF7CTS6RB6PS4HG3M4LIUMVOTLUAJH`.
Ledger Wasm hash: `a3f3c4b61036e9c084b93ed246a0149edce6c0b88cce5147a4660402d5e9123a`.
[Deployment transaction](https://stellar.expert/explorer/testnet/tx/e28f945fcaeb729c4b90bf1a81ece4d787d9f5c6e5c17fb4795469985c5d0d64).

The ledger constructor fixes the core settlement address. It does not custody USDC or have an administrator/upgrade function. Supplier authorization gates batch creation/responses; buyer authorization gates reconciliation/payment. Payment uses the current batch revision and core sequence. The delivery ID is deterministically scoped to companion address, order ID, batch index and revision. Existing core authorization, amount, expiry, replay and rollback rules remain in force.

```sh
cargo test -p fulfill-ledger --locked
stellar contract build --package fulfill-ledger --locked
stellar contract deploy --wasm target/wasm32v1-none/release/fulfill_ledger.wasm --source YOUR_TESTNET_IDENTITY --network testnet -- --settlement YOUR_TESTNET_CORE_CONTRACT
```

For another deployment set `VITE_LEDGER_CONTRACT_ID` and the matching `VITE_CONTRACT_ID` in `web/.env.local`. The frontend verifies the ledger's immutable core address and that core's token before displaying mutable actions. Generated bindings in `web/src/ledger-bindings/index.ts` come from the compiled Wasm. No signing keys belong in frontend environment variables.

Persistent records extend TTL when accessed in submitted transactions. Read simulations do not persist extensions. Public-network archival/restore is not yet verified. Testnet reset, archive availability and network outages can prevent reads or writes. See SECURITY.md and AUDIT.md.

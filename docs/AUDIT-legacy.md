# Historical core/companion audit: December 27, 2026

Scope: repository implementation, current buyer-controlled testnet product, shared delivery ledger, primary frontend, deployment evidence and known release gaps. This is an engineering review, not an independent security audit. Original BUILD.md remains the baseline; user-approved scope changes supersede its earlier exclusion of shared operational records. Nothing here claims hackathon eligibility or uniqueness.

| Requirement | Current result |
| --- | --- |
| Immutable core terms, buyer authorization, partial payout and expiry refund | Existing deployed core retained; 16 core tests and confirmed USDC evidence |
| Supplier batches and responses | Companion contract authenticates supplier; public immutable allocations and revision history |
| Buyer classifications | Categories sum to sent quantity; paid units cannot be reclassified; buyer signature required |
| Incremental batch payment | Separate confirmation, atomic core call, scoped delivery ID and stale-sequence/revision rejection |
| Failed transfers and expiry | Tests show both core and companion roll back without partial payment |
| Shared views and statements | Contract-backed page, search, pagination, revision history, all-batch CSV/JSON export |
| Existing orders | Direct acceptance/refund retained; batch attribution limits explicitly displayed |
| Wallet profile | Verified recent core orders and balance/activity views; no exhaustive historical index |
| Responsive interface | Desktop and 390px shared-ledger inspection; no horizontal overflow observed |
| Removed experiment | Frontend route, source, dependencies, contract extensions and hosted worker removed |
| Testnet-only operation | Circle testnet USDC, no mainnet fallback or real funds |

## Remaining gaps and boundaries

- No independent security review, public-network archive/restore demonstration, or production operating procedures. Local TTL tests do not prove live restoration. Testnet may reset.
- The new ledger's wallet signatures were tested with dedicated CLI identities. A real Varial extension signing walkthrough for batch creation, reconciliation and nested payment remains to be performed. Mocked frontend tests and read-only browser checks are different evidence.
- Wallet profile discovery is bounded by retained RPC events and 50 remembered IDs. A complete cross-device historical index is not built; public order IDs still permit lookup.
- Ledger data is public and bounded to 100 batches and 500 revisions per batch. Allocations and labels are immutable. There is no private attachment storage, multi-line inventory, ERP integration, tax invoicing, business identity verification or independent delivery judgment. These are not advertised as available.
- Direct core payments can be made outside batch attribution. The UI discloses this; there is no automatic matching of an old payment to a shipment.
- The frontend bundle has a size warning. No performance claim is made.
- An attempt to cancel the old hosted-payout automation was denied by its tool. The hosted worker is deleted and the last funded positive-path test order is terminal; cancellation of that separate scheduler is not proven.
- Official hackathon countdown and eligibility require entrant confirmation. The owner approved MIT but explicitly chose to keep the repository private; the public-source submission requirement is therefore unmet. No entry submitted or mainnet deployment performed.
- Partial receipt and escrow competitors exist. “B2B payments and procurement reconciliation” is positioning, not a claim of uniqueness or validated customer demand.

## Verification for this change

- `cargo test --workspace --locked`: 16 core + 7 companion tests passed. Includes no-auth rejection, categories, revision conflicts, allocation, partial/repeated payment, supplier proposals, expiry rollback and blocked-token rollback across both contracts.
- Frontend normal and opt-in integration results are recorded in EVIDENCE.md after final execution.
- Browser desktop and 390px read-only page inspected with actual RPC data. Page width matched viewport. Console messages observed were from installed third-party extensions; this is not an exhaustive console audit of every app route.
- No new third-party runtime dependency was added. The companion uses the already pinned Soroban SDK and generated bindings.

### Follow-up settlement coverage

Added explicit unauthorized-funding and failed-refund rollback tests. A blocked buyer token balance causes refund failure without changing the order, prior delivery, contract liability or balances. Reauthorizing the test buyer permits exactly one refund; a repeated refund is rejected. All 23 workspace tests passed (16 core, 7 companion). These are native SDK tests, not new on-chain transactions. The local sequence-advance replay test was renamed to avoid implying that it proves public-network archival/restoration.

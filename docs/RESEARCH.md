# Research — 2026-12-26 UTC

Status: preliminary; not a claim of novelty or a complete competitor survey.

## Overlap

[Trustless Work escrow types](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-types) describes pre-funding, approval and multiple releases by milestone. Its text contains inconsistent availability language regarding per-milestone payouts, so current deployed behavior is unverified. [Escrow properties](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/what-does-a-smart-escrow-look-like) describes milestone amounts, release flags and receivers; [lifecycle](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-lifecycle) describes roles and dispute/refund paths. [Its GitHub organization](https://github.com/Trustless-Work) identifies a public Soroban contract repository, but the current contract implementation was not audited here. Fixed unit price, arbitrary partial-quantity conservation, stable delivery-ID replay protection, exact expiry and receipt semantics remain **unknown** for this competitor. Incremental escrow alone is not distinctive.

Proposed testable positioning: an on-chain single-line quantity-conserving ledger fixes price at creation and computes each payout from newly accepted units, rejects duplicate delivery IDs and returns the remainder at expiry. This is a proposed distinction, not proof that competitors lack equivalent functionality. Compare contract code and live interfaces before asserting novelty.

[Lumen Loop ecosystem database](https://github.com/lumenloop/stellar-ecosystem-db) project records were searched as described below, but were not exhaustively surveyed. The [DoraHacks event](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) was inaccessible to the research tool; Full Orbit BUIDLs and prior hackathon entries were not reviewed. Do not claim otherwise. Competitor coverage is incomplete.

## Procurement evidence

Updated December 28, 2026: [Microsoft's invoice-matching documentation](https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/accounts-payable-invoice-matching/) describes reconciling purchase orders, product receipts and vendor invoices, with discrepancies assessed against configured tolerances. [Zoho purchase receives](https://www.zoho.com/us/inventory/kb/purchase-order/po-receives.html) supports partial receipts and converting receipts to bills. [Zoho purchase returns](https://www.zoho.com/us/inventory/help/purchase-returns/create-purchase-return.html) explicitly covers damage, incorrect goods, excess quantities and quality issues. These primary product documents establish that receipt reconciliation and damaged-item returns are existing business workflows. They do not establish the size of Fulfill's market, customer willingness to pre-fund, or demand for blockchain settlement; those remain hypotheses requiring customer validation.

The P0 comparison below is historical. Current Fulfill also has supplier agreement, an agreed arbitrator and fallback, and replacement-linked receipt settlement. These features increase overlap with escrow and procurement products; they do not justify a uniqueness claim. The current focus and exact implementation are in SETTLEMENT-V2.md.

## Next checks

Inspect Trustless Work's current contract and release APIs for immutability, partial quantity, ID replay, expiry, authorization and receipts; review relevant ecosystem entries, prior hackathon projects and accessible current BUIDLs. Record URLs and unknowns. Obtain approval for any material change in differentiation where equivalent functionality is established. No third-party source code has been copied.

## Additional repository review — 2026-12-26

Cloned [Lumen Loop's dataset](https://github.com/lumenloop/stellar-ecosystem-db) at `c76be7d22b063feaccb8c73010f0a775c38c7643` into a temporary research directory and searched project records for escrow, procurement, purchase orders and invoices. The [Kutana record](https://github.com/lumenloop/stellar-ecosystem-db/blob/c76be7d22b063feaccb8c73010f0a775c38c7643/projects/kutana.yaml) describes B2B trade and milestone escrow; its exact settlement behavior remains unverified. Search is not a complete competitive assessment.

Inspected [Trustless Work multi-release v2 source](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/tree/d35c03ac0f6cb388b2621ed3530f6c883214081c) at `d35c03ac0f6cb388b2621ed3530f6c883214081c`: its contract exposes milestone release and combined approve-and-release; milestones carry amounts and released flags, and the combined operation requires a signer with both approver and release-signer roles. Milestone amounts can be updated through an API subject to validation; full conditions not analyzed. This confirms material overlap in partial payout and authorization. It does not establish equivalence to fixed unit-price accounting, stable delivery IDs or expiry. This was a focused source review, not a complete audit or test of the live product.

## Focused comparison follow-up — 2026-12-26

`git ls-remote --heads` reported `multi-release-main-v2` at the same `d35c03ac0f6cb388b2621ed3530f6c883214081c` revision. The default branch is different; this comparison concerns the named branch, not every Trustless Work product or a deployed instance. The [types](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/blob/d35c03ac0f6cb388b2621ed3530f6c883214081c/contracts/escrow/src/storage/types.rs), [release and milestone validators](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/blob/d35c03ac0f6cb388b2621ed3530f6c883214081c/contracts/escrow/src/core/validators/escrow.rs), [release implementation](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/blob/d35c03ac0f6cb388b2621ed3530f6c883214081c/contracts/escrow/src/core/escrow.rs), and [contract entry points](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/blob/d35c03ac0f6cb388b2621ed3530f6c883214081c/contracts/escrow/src/contract.rs) support the following scoped comparison:

| Concern | Reviewed multi-release source | Fulfill P0 |
| --- | --- | --- |
| Partial payment | Releases selected approved milestone amounts, potentially in a batch; fees are deducted. | Computes each release as accepted units × fixed unit price; no platform fee in the contract. |
| Repeat prevention | Rejects repeated indices in a release batch and milestones already marked released. | Rejects a reused delivery ID and stale per-order sequence. |
| Changes | Admin may update existing milestone amounts only when contract balance is zero, subject to other conditions; new milestones can be added subject to validation. | Quantity and unit price are fixed at order creation. |
| Authorization and dispute | Separate approver, release-signer and dispute-resolver roles; a combined operation requires the signer to be both approver and release signer. | Buyer authorizes acceptance and refund; no dispute resolver. |
| Quantity, expiry and receipts | The reviewed escrow and milestone structures are amount/milestone based; this focused review did not establish equivalent quantity accounting, expiry refund or delivery-ID receipt semantics elsewhere in the product. | Stores quantities and per-delivery records and permits buyer-signed remainder refund at expiry. |

Milestones can model installment payments, so incremental payout itself is shared functionality. The differences above describe observed interfaces and tradeoffs, not a claim of unique market position, exhaustive feature absence, or deployed behavior. Customer demand remains unvalidated. On this date an HTTP request to the official DoraHacks event page returned an AWS WAF CAPTCHA challenge (`HTTP 405`, `x-amzn-waf-action: captcha`); the official closing time and eligibility remain unconfirmed and the challenge was not bypassed.

## Approved product focus: December 27

The user approved a shared delivery-and-payment ledger for small wholesalers and business customers, positioned as **B2B payments and procurement reconciliation**. The focus combines supplier-recorded batches, buyer classification of usable/damaged/missing/awaited units, fixed-price accepted-unit settlement, supplier responses, visible unresolved quantities and downloadable reconciliation.

A follow-up search of primary sources confirmed [Zoho purchase receives](https://www.zoho.com/us/inventory/help/purchase-orders/purchase-receive.html) already records partial receipts and supports billing received items. [Trustless Work escrow types](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-types) describes phased escrow releases. These overlapping features are not claimed as inventions. Fulfill's implementation ties a shared quantity-classification history to atomic buyer-authorized Stellar settlement; this is a concrete product focus, not proof that no competitor does the same. No interviews, market demand measurements or exhaustive uniqueness study have been completed.

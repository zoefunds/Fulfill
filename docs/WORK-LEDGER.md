# Current status

The current schema-2 workflow is deployed, with supplier agreement, receipt-linked payment, replacement confirmation, mutual refund, arbitrator award and timeout fallback demonstrated on Stellar testnet. The latest three cases reconcile actual token balances; see EVIDENCE.md and evidence/settlement-v2-resolution.json. Buyer browser creation/report/replacement are now confirmed. Other role-specific wallet checks, actual archival/restoration and the remaining audit are still open. Goal remains active.

The entries below are chronological history, not current feature-status instructions.

# Release work

Current product: **B2B payments and procurement reconciliation**. Supplier batches, buyer classifications, supplier responses, shared history, incremental payments and exports are implemented. The companion contract is deployed; the real test order reached 80 paid units and 20 unresolved. See EVIDENCE.md and AUDIT.md.

Application commit `bbd7417` was pushed to GitHub main and deployed to https://fulfill-topaz.vercel.app. Vercel deployment `dpl_FrXzCk6oHKWV8qi2L4aFQpPckuj7` is the verified release. The served homepage returns HTTP 200 and its JavaScript includes the current product positioning and delivery-ledger routes. The removed provider name is absent from tracked repository content and the served main bundle. Production environment listing contains no variables; the retired worker setting is removed.

The production delivery page was previously inspected in Chrome with actual contract state. Browser access became unavailable during the final follow-up, so the subsequent verification used HTTP and served assets rather than claiming a new visual review. Existing open tabs need reloading to run the new application bundle.

Remaining verification and entrant decisions are listed in AUDIT.md. The goal is not marked complete: real extension signing for the new ledger, live archive/restoration and final submission requirements remain unresolved.

Latest frontend fix: commit `abea088`, production deployment `dpl_2v8DXVMZer8SZM3b78BsVUZb27u8`; corrected CSS verified over HTTP. MIT approved and committed in `cce76a7`; repository remains private. Clean checkout passed frontend build/74 tests and all 23 Rust tests. Settlement v2 is now authorized but not implemented; its dispute authority and fallback choices are pending. See SETTLEMENT-V2.md and SUBMISSION-CHECKLIST.md.

The owner approved an agreed arbitrator plus an explicitly agreed fallback split. Initial settlement-v2 contract implementation is underway in a separate workspace package. It is not deployed or exposed as a live frontend feature.


## December 27: active v2 integration and UI refinement

Progress: schema-2 contract deployed; real supplier agreement and 80/20 receipt/replacement sequence confirmed. Separate agreement creation/detail routes, receipt forms, review gates, revision history and JSON statements integrated. Empty SDK error messages fixed in the adapter; real frontend read test passes. Smaller typography applied across all pages while retaining current visual identity; inline notices separated from toast styling to prevent white text on pale backgrounds. Standard frontend suite: 83 passed, 4 skipped; build passed. Browser checks cover desktop/mobile/tablet views, not extension signing. Goal remains active: v2 profile discovery and real refund/dispute/browser-wallet validation remain. See EVIDENCE.md for hashes and limits.


Current-workflow consolidation: obsolete creation implementation removed. `/orders/new` uses agreed terms; `/agreements/new` redirects. `/orders/:id` uses the receipt/replacement workflow. Earlier records remain at `/recovery` and `/recovery/orders/:id`. Homepage rules, demo, profile discovery, setup, README and user guide now describe the current contract. Profile role checks include arbitrator, and saved IDs remain contract-scoped. Tests: 86 standard passes, 4 opt-in skips; both current live-read tests passed. Consolidation deployed as dpl_5CSX8Mt2oPkcdJ3GQPqNnQSFW9eY; live redirect and profile verified. Goal remains active; no full-completion claim.

## December 28: wallet and recovery release

Buyer production browser lifecycle is confirmed, 0.01 testnet USDC fully settled; supplier steps used CLI. Guarded wallet signing fixes reviewed-account binding across all clients. Recovery key planner and unsigned restore simulation passed; actual public-network archival is still unverified because known entries remain live. Validation: 96 frontend/tooling tests, 40 Rust tests, build and production dependency audit passed. See EVIDENCE.md and ARCHIVAL-RECOVERY.md. Goal remains active, not fully complete.

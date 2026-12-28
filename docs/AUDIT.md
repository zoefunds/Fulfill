# Current build alignment audit

Updated December 28, 2026. Scope: current agreed-order contract, website workflow, recovery of earlier funded records and actual test evidence. This is an engineering review, not an independent security audit. The user-approved supplier agreement, arbitrator/fallback and replacement workflow supersedes the original buyer-only product scope.

| Requirement | Evidence and status |
| --- | --- |
| One public creation flow | `/orders/new` creates current agreed terms; obsolete creation code removed; old agreement URL redirects |
| Supplier accepts before shipment | Contract authorization and deadline tests; confirmed CLI agreement and shipment in EVIDENCE.md |
| Permanent order and delivery IDs | Deterministic scoped delivery ID; confirmed same ID throughout 80/20 replacement sequence |
| Receipt checklist and incremental payment | Native category/replay tests; confirmed 80-unit report pays 0.08 USDC |
| Replacement declaration and buyer confirmation | Supplier declaration moves no funds; confirmed buyer confirmation pays the remaining 0.02 USDC |
| Mutual early refund | Counterparty and stale-revision native tests pass; confirmed mutual refund and exact token balance reconciliation in EVIDENCE.md |
| Arbitrator and fallback split | Native authorization/boundary/rollback tests; confirmed 60% arbitrator award and 25% timeout fallback with exact balance reconciliation |
| Unshipped refund isolation | Native test prevents unshipped refund touching disputed shipment funds |
| Current profile | Contract-verified buyer/supplier/arbitrator roles, bounded event discovery and manual lookup; real read-only profile test passes |
| Statements/history | Current order JSON and CSV snapshots include all current deliveries; production JSON/CSV downloads parsed and matched; numbered history is separately paginated in the UI, not included in this export |
| Recovery of existing funds | Earlier records retained under `/recovery`; original permissions remain unchanged; no obsolete creation option |
| Frontend | 106 tests passed, 4 opt-in skipped; two current read-only live tests passed; TypeScript/Vite build passed |
| Contract tests | Current workspace run: 40 passed, comprising 16 core, 7 companion, 17 current-contract tests |
| Responsive design | Existing visual identity retained; smaller typography, evenly spaced surfaces and readable inline notice colours reviewed in desktop/mobile/tablet browsers |
| Read-only accounting/TTL verifier | Direct-ledger script verified the checklist example and all three refund/resolution examples; absent records fail closed; does not prove restoration |
| Order usability | Exclusive quantity summary with text counts and segmented bar; IDs and participant addresses have copy controls; deposited/held/released/refunded amounts are visible; exact sub-hour inspection durations no longer truncate to zero |
| Wallet identity | Shared signer pins reviewed source, checks current wallet/testnet and returned signer, rejects changed envelopes; regression checks pass |
| Secrets/network | Testnet only; no keys in frontend; no mainnet deployment or submission |

Refund UI regression checks now cover counterparty-only consent, exact reviewed amount/revision, stale proposal exclusion, and invalidation after refresh. A refreshed resolution deadline also clears the old discretionary award review before offering the fixed fallback. These are mocked component checks, not additional extension-wallet transactions.

## Remaining requirements and uncertainty

- Mutual-refund, arbitration and fallback have both CLI setup evidence and confirmed role-specific Varial transactions, detailed below. These checks do not establish comprehensive adversarial coverage.
- Production Varial creation, receipt payment and replacement confirmation passed on a 0.01-USDC fictional order. A second 0.002-USDC test confirms supplier acceptance, shipment and replacement via Varial, with the buyer using CLI. Supplier browser approval of an unshipped mutual refund is also confirmed with exact buyer balance recovery (evidence/browser-refund-settlement.json). Arbitrator browser settlement also passed with an exact 60/40 split (evidence/browser-arbitration-settlement.json). Permissionless inspection-timeout dispute and fixed fallback execution also passed through Varial, including atomic-unit rounding (evidence/browser-fallback-settlement.json). Buyer dispute creation before inspection expiry and buyer approval of a supplier-proposed unshipped refund also passed (evidence/browser-buyer-dispute-refund.json). Other refund extension paths remain open. The owner reports successful fresh-account USDC trustline signing; the matching transaction is independently confirmed in evidence/browser-trustline.json. See evidence/browser-wallet-settlement.json and evidence/supplier-browser-settlement.json.
- Public-network archival/restoration remains open because known records are still live. The recovery planner, unsigned CLI envelope and RPC restore simulation passed; these do not prove archival. See ARCHIVAL-RECOVERY.md. Comprehensive adversarial testing and independent security review remain open. Reading contract state does not persist TTL extensions.
- Profile discovery is limited to retained recent events and 50 remembered IDs. It is not a full cross-device historical index.
- JSON and CSV exports contain the current snapshot, not every historical revision; history remains separately paginated in the UI.
- The build still has a large-bundle warning. No performance claim is made.
- Testnet can reset; issuer restrictions and missing trustlines can block transfers. Fulfill does not independently establish delivery or condition.
- Public source is now available after the owner's December 28 publication authorization and credential scan (PUBLICATION.md). No hackathon submission or uniqueness/customer-validation claim is made.

The historical core/companion review is in AUDIT-legacy.md. Current evidence and deployments are recorded in EVIDENCE.md. Submission preparation is finalized under the owner’s December 28 decision to disclose genuine archival restoration as unverified. The public repository, detailed README, demo instructions, transaction evidence and narrated 90-second video are available. This is completion of the agreed submission package, not a claim that every verification gate passed or that the application is production-ready. The entrant must verify eligibility and submit the entry themselves.

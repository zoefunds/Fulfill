# Fulfill product design

Design direction: **The delivery desk.** B2B payments and procurement reconciliation for wholesalers and business buyers. Every screen answers a concrete business question: what was agreed, what arrived, what can be paid, and what needs action. This document is an implementation specification; it does not claim every proposed screen is already live.

## Shared visual language

Use Fulfill's own mark, a warm off-white canvas, ink typography and cobalt for primary actions. Apply teal to confirmed settlement, amber to unresolved delivery issues, and burgundy to disputes/errors. Every status includes a text label; color alone conveys nothing. Lime is a small brand accent, not a success substitute.

Use one font family with a clear hierarchy: editorial headings for the overview, restrained 28–40px workspace headings, 16px reading text, and tabular numerals for quantities and money. Keep addresses and IDs in monospace, wrapped or deliberately shortened with copy controls. Never use oversized headlines where users are inspecting financial details.

Use an 8px spacing rhythm, 24px desktop gutters, 16px mobile gutters, 24–32px between major sections and 16px within groups. Border radius distinguishes page panels (24px), embedded rows (12px) and buttons (pill). All panels use a subtle visible border; selected or actionable panels may receive a restrained semantic glow. Avoid glowing every nested surface or making unresolved money look like a reward.

Navigation has an explicit current-page state and a compact network/account area. One primary action per task section. Put high-consequence controls beside their exact amount and recipient. Keep business labels visible; network details belong in a contextual transaction review. Use official service logos only for the corresponding service, never as generic action symbols. Use text labels for actions whose icon is not self-evident.

## Page identities and layout

| Page | Business question | Distinct structure | Essential content and actions |
| --- | --- | --- | --- |
| Overview | What does Fulfill solve? | Editorial story with a shipment-to-payment diagram and a wide order lookup strip | Product promise, buyer/supplier workflow, actual testnet demo links, clear limits. Any numerical example is explicitly illustrative. |
| New agreement | What exactly are both parties accepting? | Numbered agreement builder with a persistent terms summary | Parties, quantities, unit price, supplier acceptance deadline, shipment deadline, inspection period, arbitrator, fallback split, funding review and explicit consent. No arbitrary preselected fallback percentage. |
| Agreement detail | What is this order's next required action? | Order header, horizontal lifecycle, three money totals, split operational workspace | Agreement status, fixed parties, supplier acceptance, deliveries, pending approvals, deadlines, funds held/released/refunded, version, explorer and share link. Only the relevant role sees enabled signing actions. |
| Delivery inspection | What arrived in usable condition? | Delivery sheet with immutable identity header, prominent quantity checklist and adjacent payment review | Sent, usable, damaged, missing, awaiting, already paid, refunded/resolved. Exact incremental payment, discrepancy reason and buyer confirmation. No new delivery ID on each edit. |
| Replacement workflow | Has the outstanding problem been corrected? | Paired supplier declaration and buyer confirmation, connected by a revision timeline | Original delivery ID, unresolved units, replacement reference, declared units, usable replacements, remaining issue, unchanged deadline and exact payment. Supplier declaration is visibly nonfinancial. |
| Dispute review | Who can resolve which funds, by when? | Case-file layout: disputed quantities, factual revision chronology, deadline panel and resolution controls | Parties and agreed arbitrator, disputed amount, reason/history, supplier/buyer award preview, fallback percentage and activation time. No suggestion that Fulfill independently judges goods. |
| Wallet profile | What needs my attention across my orders? | Operational dashboard with role filters and an actionable order table | Verified balances, buyer/supplier/arbitrator roles, pending acceptance or receipt actions, unresolved quantities, recent transactions and older-order lookup. Discovery limits remain explicit. No fabricated revenue charts. |
| Test funds | What is missing before I can test? | Sequential readiness checklist | Wallet, XLM, trustline, Circle test USDC, refreshed balances. Complete steps collapse to compact verified rows; unavailable external services show a recovery path. |
| Guided demo | Can I follow a real settlement? | Chaptered walkthrough with transaction evidence beside each step | Fund, accept, inspect, replace, pay/refund/resolve. Separate pre-recorded confirmed transactions from actions a user is about to sign. |
| Reconciliation statement | Can both parties reconcile this order? | Print-friendly document view | Fixed IDs, agreed terms, shipment categories, releases, refunds, dispute awards, unresolved quantities, timestamps and contract references. CSV/JSON include the whole current order; print scope is stated. Not a tax invoice. |
| Missing/failed/offline states | How do I recover safely? | Focused recovery panel retaining the context of the original task | Explain missing configuration versus missing order versus unavailable network. Preserve drafts where safe, disable financial action on stale data and link uncertain transactions to recovery. Never interpret a timeout as failure. |

Replacement and dispute sections can live within the delivery/order workspace, with deep links, rather than forcing extra navigation. Dedicated pages should be added when their content merits a separate destination. Existing legacy orders keep their original rules and an explicit version label.

## Signature review

Every financial action follows input → review → explicit signature → pending → confirmed/failed/unknown. Show network, signing account, fixed order/delivery IDs, current revision, recipient(s), exact USDC amount and deadline consequences. For a checklist, clearly state that signing both records the report and pays accepted units. For replacement declarations, explicitly state that no funds move. For arbitration/fallback, show both awards and rounding, not just a percentage.

An unknown result keeps the transaction hash and blocks another submission. Recovery must navigate to the correct contract version. A successful wallet signature alone is not settlement confirmation.

## Responsive behavior

Desktop uses contextual split views; tablet moves financial review directly below the associated input; mobile becomes one ordered task column. Keep IDs wrapped, tables horizontally scrollable within their own labeled region where necessary, and dialogs within the viewport. Do not place a sticky financial action over fields, notices or navigation. Avoid fixed heights for text cards. Decorative hero elements get their own layout space and never overlap content.

## Interaction and accessibility

Use real labels, visible focus, keyboard-accessible disclosure controls, polite status announcements and explicit errors beside fields. Touch targets should be at least 44px high where practical. Motion is brief (120–180ms) and respects reduced-motion preferences. Focus remains stable during data refresh; confirm/review state resets when its underlying contract revision changes. Paginate deliveries, revisions and order lists independently. Search/filter labels say what data they cover. Exports identify whether they include filtered rows or the complete dataset.

## Implementation priorities and acceptance

1. Build and connect the agreement, receipt/replacement and dispute workflow with actual contract reads and signed mutations.
2. Rework the profile and funding pages around actionable states rather than repeating generic cards.
3. Refine the overview/demo as a concise, distinct product narrative with real evidence.
4. Inspect every route, role, empty/error/pending state and desktop/tablet/mobile width in a rendered browser. Test actual flows before describing them as live.

Current status: retain the current visual identity, with 28–40px page titles, 23–30px section headings, 20px card headings and 16px body text. V2 agreement routes and checklist deployment are integrated. Desktop and 390px mobile views were reviewed on December 27; full role-based signing checks remain pending; profile discovery now supports current orders for buyers, suppliers and arbitrators. This design specification is not evidence that every proposed enhancement is complete.

The public product uses one creation route, `/orders/new`, and one current detail route, `/orders/:id`. Obsolete agreement URLs redirect there. Earlier records are isolated under `/recovery`; they are not an alternate creation flow.

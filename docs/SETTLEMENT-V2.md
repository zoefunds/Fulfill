# Settlement v2 implementation plan

User authorized December 27, 2026. The initial contract implementation and local tests are in contracts/settlement-v2. An initial testnet deployment exists for integration tests; the public frontend is not connected to it. Existing funded orders retain their immutable buyer-controlled terms.

## Required behavior

- Buyer funds proposed terms: supplier, unit quantity, fixed price, acceptance deadline, shipment deadline and inspection duration. Supplier explicitly accepts those exact terms before shipment. Unaccepted proposals need a bounded cancellation path.
- Supplier records a delivery batch with an immutable quantity and reference. Its on-chain declaration starts a disclosed inspection clock; it is not proof of physical delivery. Buyer can classify and pay accepted units incrementally.
- Either party can propose an early refund for unsettled quantities. The counterparty must approve the exact proposal revision and quantities before any refund executes. A stale proposal cannot release funds after intervening payments or disputes.
- Buyer can dispute quantities during inspection with a bounded reason code and public reference. Those units cannot also be accepted, refunded or allocated to another dispute.
- Disputed funds remain segregated from undisputed balances. The original blanket expiry refund must not be available for disputed units.
- Resolution authority and unresolved-dispute fallback must be explicitly accepted in the original terms. The owner chose an agreed arbitrator plus an explicitly agreed fallback split. No operator authority is implied.

## Implementation and verification gates

1. Implement the approved arbitrator and fallback model with exact deadline boundaries.
2. Implement a separate versioned contract and model tests for quantity partitions, accounting, party authorization, stale approvals, duplicate actions, exact deadline boundaries, disputed-fund isolation and atomic token-transfer rollback.
3. Adapt shared shipment records and frontend actions to the new version. Clearly label legacy orders and retain their original acceptance/refund paths.
4. Deploy only on Stellar testnet and verify real funding, supplier acceptance, partial payment, mutual refund and dispute resolution using dedicated identities.
5. Update guides and run desktop/mobile and real wallet-signing checks. Do not advertise new protection until these paths are deployed and verified.

## Approved policy and implemented initial semantics

The buyer names an arbitrator distinct from both trading parties and specifies the supplier fallback share in basis points (0 through 10,000). Supplier acceptance authorizes these immutable terms. Inspection and arbitration durations are also fixed at funding. The implementation does not select a default split or operate an arbitrator service.

Supplier delivery declarations start inspection. The buyer may pay portions before the inspection deadline and dispute the entire remaining pending quantity of that batch. To accept some and dispute the rest, pay the accepted portion first. At or after the deadline, anyone can move unpaid pending units into dispute; this record change transfers no funds. A supplier declaration is not proof of arrival and its timestamp is publicly visible.

The arbitrator may split disputed funds before the resolution deadline (inspection end plus arbitration duration). At or after that deadline, anyone may execute only the agreed fallback split. Supplier share rounds down to atomic USDC units and buyer receives the exact remainder. Neither fallback nor inspection timeout runs automatically: transactions are required, and token restrictions can still prevent transfer.

The buyer can refund only unshipped units after the shipment deadline, or the full unaccepted proposal after its acceptance deadline. Shipped and disputed funds are excluded. Early refunds require a proposal and counterparty approval, bound to the current order revision. Any intervening mutation invalidates the old proposal. The initial proposal path covers unshipped or pending-inspection units; disputed balances use the agreed arbitrator/fallback process.

Existing v1 and companion-ledger orders retain their original interfaces and permissions. Version 2 needs new bindings, routes, operational reconciliation integration, public testnet evidence and browser validation before it can be presented as live functionality.

## Initial integration deployment

Contract `CCI7L564F5A4KDCVGCHCAXPQHJGHS5UBJ2FZYNDOZEXSGVZDB4THM4XB`, Stellar testnet. [Deployment transaction](https://stellar.expert/explorer/testnet/tx/821423a89debc82ef57bfafad5b846674116c33be052fdaa7a22f0e7e5fcef0f). Wasm hash `ae4df4b7fbbf97f352e6c9c83f009f8ddbb6862acdddfb3bd95c7db68a6be3a4`. Constructor token is the existing Circle testnet USDC SAC. This is a development deployment, not a completed product release. Typed bindings are in web/src/v2-bindings; the adapter requires explicit configuration and has no legacy fallback.

## Checklist and replacement extension

The newer local schema adds a deterministic, permanent delivery ID scoped to contract, order ID and batch index. Every shipment mutation stores an immutable numbered snapshot with action, timestamp and author where an authenticated party acts. Timeout/fallback actions have no attributed party because they are permissionless.

A buyer-signed `report` atomically records usable, damaged, missing and awaiting quantities and pays only `usable - already paid`. These quantities plus already refunded/resolved units must equal the original shipment. Paid units cannot be reclassified. Supplier `replace` records a public reference and replacement quantity against the same delivery without reallocating or paying units. A new declaration supersedes any unconfirmed declaration in the current view but retains its history. Buyer `confirm_replacement` explicitly identifies damaged and missing units replaced, pays only those newly usable units and reduces the corresponding unresolved balance.

Before inspection expiry, pending replacements can be confirmed directly. After inspection expiry, pending units must first enter dispute; buyer confirmation remains possible before the original resolution deadline. Neither replacement declaration nor confirmation extends deadlines. The remaining dispute follows arbitration/fallback. Mutual refunds consume awaiting, then missing, then damaged units and clear unconfirmed replacement quantities; these semantics must be disclosed in the approval review.

Local checklist schema version is 2, Wasm hash `489535197ab60ea9e7d221e718298bfc4674ae1b6a700345b404c7b579d1647c`. The first v2 test deployment above does not support this schema and must not be used with the new bindings. The explicit environment value has been cleared pending a matching deployment. The adapter checks schema and token before enabling actions. ReceiptChecklist.tsx is implemented but not yet wired into a live order route.

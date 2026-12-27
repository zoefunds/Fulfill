# Fulfill user guide

The current website has one creation flow: **Create order**. Use Stellar testnet only. Test USDC has no real-world value. The website is experimental and records participant declarations; it does not inspect goods.

## Prepare your wallet

Connect Varial on Stellar testnet. An already authorized wallet is restored when possible; the extension may require reconnection. Visit Get test funds for XLM, the Circle testnet USDC trustline and Circle Faucet. Buyer and supplier both need the trustline. The buyer funds the full order value; every signer needs XLM for network fees.

## Create and share the order

Enter the supplier and mutually selected arbitrator's public addresses. All three participants must be distinct accounts. Set a positive whole quantity, fixed unit price, supplier-acceptance deadline, later shipment deadline, inspection hours, arbitration hours and the supplier's fallback percentage. No split is assumed to be fair; agree it together before funding.

Review the exact deposit, parties, deadlines and fallback. Confirm and sign in the wallet. Funding proposes immutable terms; it does not count as the supplier's agreement. Share the resulting order URL with the supplier. No private addresses, names, invoices or sensitive evidence should be written on chain.

## Supplier acceptance and delivery

The supplier connects the matching wallet, reviews the terms and signs acceptance before its deadline. Only then can the supplier record a delivery. Each shipment receives a fixed delivery ID under the fixed order ID. The declaration starts that shipment's inspection clock. It is not proof of arrival. Shipment allocations cannot exceed the order quantity.

## Buyer receipt checklist

The buyer classifies every shipment unit as usable, damaged, missing or awaiting. Counts must conserve the original allocation, including any already refunded or resolved units. Paid units cannot be reclassified. Discrepancies require a reason. Review the incremental USDC payment and sign: this records the checklist and pays newly accepted usable units in the same transaction.

## Replacement workflow

The supplier declares replacement quantity and a public reference under the original delivery. No money moves. A new declaration can replace an unconfirmed declaration; history remains visible. The buyer confirms how many damaged and missing units are now usable and signs their payment. Previously paid units cannot be paid again. Neither party can use replacement attempts to extend inspection or resolution deadlines.

After inspection ends, remaining pending units must enter dispute before replacement confirmation. Buyer confirmation remains possible before the original resolution deadline. Remaining disputed units follow the agreed resolution process.

## Refunds and disputes

Either buyer or supplier can propose an early refund of eligible unsettled units. The other party must approve the exact proposal. Intervening order changes invalidate the old proposal. For a shipment refund, units are removed from awaiting, then missing, then damaged; unconfirmed replacement quantities are cleared. Disputed units use resolution instead.

Before inspection ends, the buyer may dispute the remaining pending units. After inspection ends, anyone may move them into dispute; that action does not pay either party. The named arbitrator may determine a split before the resolution deadline. At or after that deadline, anyone may execute only the agreed fallback percentage. Supplier share rounds down to atomic USDC units; the buyer receives the exact remainder. Every settlement requires a transaction.

The buyer may reclaim an unaccepted proposal after its acceptance deadline, or eligible unshipped units after the shipment deadline. Shipped/disputed funds do not become freely refundable by the buyer at that time. Already paid units cannot be reclaimed through this contract.

## Profile, lookup and statements

Use the profile to find verified buyer, supplier or arbitrator orders. It checks recent events and remembered IDs, not all historical activity. Use an order ID for older records. Read-only access does not require a wallet. Open the order to inspect terms, balances, deliveries, revision history and action availability. Download JSON or CSV for the current order snapshot; revision history is viewed separately on each delivery. CSV uses record/field/value rows, retaining all terms even before a shipment exists. Amounts are atomic testnet USDC integers (10,000,000 atomic units = 1 USDC). Spreadsheet-sensitive labels are escaped. The snapshot records the observed ledger time and export time; it is not a tax invoice or delivery certificate.

## Unknown transactions

If a submitted result is unknown, retain the transaction hash and use Check status. Do not resubmit or assume timeout means failure. Stale/offline data disables signing until a successful refresh. Transaction preparation, wallet approval and confirmed settlement are separate stages.

## Earlier funded records

The previous creation screen is retired. Existing-fund recovery remains available at `/recovery`, with direct records at `/recovery/orders/ORDER_ID`. These records retain their original buyer-controlled acceptance and expiry refund. They are not converted to the current dispute policy and cannot be migrated by changing a page URL.

## Validation limits

The 80-usable/20-replacement example is confirmed on testnet using CLI-controlled test identities. Real-network mutual refund/arbitration/fallback validation, v2 browser-wallet signing and archived-state restoration remain open. See EVIDENCE.md for actual results. Do not use real funds.

# Current wallet test: receipt and replacement

This is a manual test plan, not evidence that the steps passed. Use https://fulfill-topaz.vercel.app and dedicated Stellar testnet wallets only. Never share secret keys or recovery phrases.

1. Prepare three distinct public addresses: buyer, supplier and test arbitrator. The arbitrator need not sign this scenario. Buyer and supplier need testnet XLM and the Circle testnet USDC trustline. Fund the buyer with at least 0.10 testnet USDC using Get test funds.
2. Connect the buyer and create an order: 10 units at 0.01 USDC each. Enter supplier and arbitrator addresses, future acceptance and shipment deadlines (shipment later than acceptance), 24-hour inspection and 24-hour arbitration. Explicitly agree a fallback, such as 50% supplier, for this fictional test. Review the 0.10 USDC deposit and sign.
3. Keep the order URL and order ID. With the supplier wallet, open the same URL, accept the terms and record a delivery of 10 units. Record its delivery ID.
4. With the buyer wallet, report 8 usable, 2 damaged, 0 missing and 0 awaiting. Select the applicable damage reason. Review and sign. Expected: 0.08 USDC released and 0.02 held.
5. With the supplier wallet, declare 2 replacement units against that delivery. Use a fictional reference such as TEST-REPLACEMENT-1. Expected: no payment from this declaration.
6. With the buyer wallet, confirm 2 damaged units replaced and 0 missing units replaced. Review and sign. Expected: another 0.02 USDC released, bringing the total to 0.10 released and zero held. Order and delivery IDs must remain unchanged.
7. Refresh and check the revision history and JSON/CSV snapshots. Reload the page and check wallet reconnection. Both participants should find the order in Profile or by its ID.

Verify the address shown by Fulfill before each signature. Use Varial's account switcher; if the website still shows the prior account, reconnect and do not sign until it matches. If a result is unknown, use Check status instead of resubmitting. Report the last successful step, public transaction hashes if available, and exact error text. Do not report this as passed until each expected balance/state transition is observed.

## Recorded browser result, December 28

A separate smaller fictional case completed on production: 10 units × 0.001 USDC, 25% supplier fallback. Varial signed buyer creation, the 8-usable/2-damaged report (0.008 USDC), and replacement confirmation (0.002 USDC). Supplier acceptance, shipment and replacement declaration used dedicated CLI signing, not the browser. Final chain state: 10 paid, zero damaged, zero held; IDs and deadlines unchanged. All six hashes were independently checked as SUCCESS. See evidence/browser-wallet-settlement.json. This does not mark every role/action in the manual plan above as browser-tested.

Supplier follow-up on release ecd95a1: order `1ba173a394564257a79e8eba76f9d77b609f0ac82b67b4db4372715448ef644f`, 2 × 0.001 testnet USDC. Varial signed agreement, shipment and replacement declaration. The dedicated CLI buyer funded, reported 1 usable/1 damaged, and confirmed the replacement. All six hashes are SUCCESS and final held is zero. The production page rendered 2 paid and Settlement complete. See evidence/supplier-browser-settlement.json.

Supplier refund check: on order b7a6e3b631a7726e747300cc52099abd38fb89037d9329b3164ddfe5b8965344, CLI buyer funded and proposed a 0.001-USDC unshipped refund. Supplier approved through production Varial; RPC and balance reads confirmed the exact full refund and zero held. The page showed Settlement complete. See evidence/browser-refund-settlement.json. This does not establish all refund, dispute or arbitrator browser paths.

Arbitrator browser check: fictional order 114087617dca5e55171b68fd4233128d884078e12d9d74cc404bd388cc97cbec resolved through production Varial at 60% supplier. Exactly 0.0006 USDC reached the supplier and 0.0004 returned to the buyer; zero remains held. Setup and dispute creation used CLI. See evidence/browser-arbitration-settlement.json.

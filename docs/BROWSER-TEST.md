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

## Confirmed browser timeout and fallback

On production release a98d0b8, fictional order a0b06c0f547dead55c2604533e970f425470502b539f9cddd517a615878b3228 held 0.0010001 testnet USDC. Dedicated CLI signers created, accepted and shipped one unit. After its 10-second inspection and 30-second arbitration periods elapsed, a nonparticipant Varial wallet signed the permissionless timeout dispute and the immutable 25% supplier fallback. Both transactions independently returned RPC SUCCESS: dispute 43b5a5e65f2dc6e4d1b6138415e7c41b0ffdd009375bac68747e1b7e47d0387b at ledger 6485264; fallback 9438d11e92c5c6474dabf0da12e9e464415bb783cb446ef9142f907b4274793f at 6485269.

Supplier balance increased from 1.0173500 to 1.0176000 USDC; buyer from 23.7896499 to 23.7904000. Direct ledger reads confirm deposited=10001, released=2500, refunded=7501, held=0 atomic units. The buyer received the rounding remainder. Production rendered settlement complete, zero awaiting/disputed units and one resolved unit. The delivery ID and deadlines stayed fixed. All five transaction confirmations and final state are in evidence/browser-fallback-settlement.json. This does not establish buyer-before-deadline dispute signing or genuine archival restoration. No application code changed in this check.

## Buyer browser dispute and counterparty refund

Fictional order 8f9f58b02f77a00a96ce7221aa5ef0b76184bf1c6811414c14960f6440d9bfb5 was funded through production Varial with 2 units at 0.001 testnet USDC each. Dedicated CLI supplier accepted, shipped one unit and proposed refund of the other unshipped unit. The buyer approved through Varial: 6a53cef838ee84bf03edb09afadeb44ea9b66ae8bd0bc4bb6e7af8753bcda5d3, SUCCESS at ledger 6488465. Buyer balance increased from 33.4900000 to 33.4910000; supplier stayed 1.0176000. The shipped allocation remained held.

The buyer then selected Wrong goods and signed a dispute before inspection expiry: 864da791385238f9fd9c4dd91a36a9040ce962abe42d0cb783c8617e58869bc7, SUCCESS at 6488473. Direct reads confirmed reason=3, disputed=1, pending=0 and unchanged amounts. Dedicated CLI arbitrator closed the fictional dispute at 50% supplier: c68d8091e8b3baf7789774e9954714cd29d46267d351fddd97cc848a31cb9a7d, SUCCESS at 6488482. Final balances: buyer 33.4915000, supplier 1.0181000. Final deposited=20000, released=5000, refunded=15000, held=0 atomic units. All seven transactions are independently RPC-confirmed in evidence/browser-buyer-dispute-refund.json; signing methods are explicitly recorded.

The observed review omitted the selected reason from its confirmation text. Added the reason to the immutable review, current delivery and revision history. A component regression checks selected reason, invalidation after reason changes, renewed consent, and the exact reason/revision passed to the builder. 106 frontend tests passed, 4 opt-in skipped; TypeScript/Vite build passed with the existing bundle warning. The live buyer transactions used release 6113eff before this presentation change.

## User-reported fresh-wallet trustline result

On December 28, the owner explicitly confirmed that the fresh-wallet USDC trustline test worked. This is a user-reported browser result. No public account address or transaction hash has yet been supplied, so independent network verification, exact operation details and ledger confirmation remain pending. This report does not claim archived-record restoration succeeded; that separate gate remains open.

## Independently confirmed fresh-wallet trustline

The owner supplied public testnet account GAFMBATFALCTRGASYSM4NETRYBZ2GBDYTAUYWCBOLW6YPGCTKVLIVKAY after reporting successful signing and showing the active-trustline screenshot. Horizon independently confirms successful transaction 85b0d97c67591fad4027ca19badd9fcad7722f641024c9a6da0c78f44ca6c5a0 at ledger 6488913, December 28, 2026 14:30:26 UTC. Its single operation is change_trust for USDC with the configured Circle testnet issuer. The current trustline is authorized and has a zero USDC balance. Evidence: evidence/browser-trustline.json.

This closes the pending transaction verification for the owner's reported browser test. The agent did not directly observe the signing interaction. It does not prove archival restoration or broader trustline failure cases.

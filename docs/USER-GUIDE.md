# Fulfill testnet guide

Fulfill is a shared delivery-and-payment ledger for small wholesalers and their business customers. Use dedicated Stellar testnet accounts and test assets only. It records wallet-authored statements, not proof of physical delivery. Buyers control acceptance and may withhold it; parties must agree on commercial terms and discrepancies themselves.

## Prepare both parties

1. Use Varial on Stellar testnet. Each party connects their own wallet. Previously authorized connections are restored when supported by the wallet. A user reported successful reload reconnection; new signing flows still require extension testing.
2. Open [Get test funds](https://fulfill-topaz.vercel.app/faucet). Friendbot activates accounts with test XLM for fees and reserves. Both wallets need a Circle testnet USDC trustline; the page offers wallet-signed setup when absent and clearly identifies an existing trustline.
3. Fund the buyer's public wallet address through [Circle Faucet](https://faucet.circle.com/). Circle controls delivery, availability and verification. Refresh balances when funds arrive. The supplier needs the same trustline to receive payments.

Issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`.
USDC SAC: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.
Test USDC has no real-world value. Never share a secret key or recovery phrase.

## Fund, ship, reconcile and pay

Create an order with supplier address, quantity, fixed unit price and expiry. Enter actual values; placeholders do not create a total. Review the calculated deposit before signing. Save and share the order link. On the order page choose **Open delivery ledger**.

Follow the [complete delivery-ledger guide](DELIVERY-LEDGER.md) for supplier shipment recording, buyer receipt categories, discrepancy responses, separate payment approval, revision history and statement downloads. Classification alone never releases funds. Newly accepted usable units are paid at the original unit price; damaged, missing and awaited units remain unpaid unless the buyer later reclassifies them. Payment is irreversible.

A deadline is an expected receipt date, not an automatic payout or extension of the order expiry. At expiry, acceptance stops and the buyer may sign the remaining refund on the settlement page. Shared classifications remain visible after completion or refund.

## Recovery and history

When a transaction is unknown, use **Check status** and its explorer link. Do not create a replacement payment just because a timeout occurred. A confirmed result is distinct from a simulation or a wallet prompt. Refresh after confirmation. Offline or failed reads disable actions and exports on the delivery page.

The [wallet profile](https://fulfill-topaz.vercel.app/profile) shows balances, recent activity and verified discovered orders, with links to their ledgers. Discovery is limited by retained RPC events and locally remembered IDs; it is not a complete historical index. Use the order ID to find older orders. Connected wallet ownership is not verified business identity.

## Retired experiment

## Verification limits

See [test evidence](EVIDENCE.md), [delivery ledger](DELIVERY-LEDGER.md), [audit](AUDIT.md) and [security](SECURITY.md). CLI-signed testnet transactions do not establish browser-wallet signing. The new workflow is not production audited, independently verified physical delivery, legally binding dispute resolution, a tax invoice system, a full inventory/ERP system, or a private document store.

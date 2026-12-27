# Current demo

Category: **B2B payments and procurement reconciliation**.

Open [the guided demo](https://fulfill-topaz.vercel.app/demo). It links six confirmed testnet transactions for one current order:

1. Buyer funds 100 fictional units at 0.001 testnet USDC, a total of 0.10.
2. Supplier accepts the fixed terms, including arbitrator and fallback share.
3. Supplier declares a shipment and receives a permanent delivery ID.
4. Buyer signs a report of 80 usable and 20 damaged, paying 0.08 USDC.
5. Supplier declares 20 replacements under the same delivery ID, without payment.
6. Buyer confirms the 20 replacements usable and pays the remaining 0.02 USDC.

[Open the order](https://fulfill-topaz.vercel.app/orders/3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011), expand revision history and download the JSON or CSV current-state snapshot. The recorded final state is 0.10 deposited, 0.10 released, zero refunded and zero held. Refresh the contract before quoting current state because testnet can reset.

These are operator-controlled test identities and fictional goods, not a customer trial or independent delivery verification. CLI confirmation is not browser-wallet validation. Separate confirmed testnet examples cover mutual refund, arbitrator award and timeout fallback; their hashes and exact balances are recorded in EVIDENCE.md. They are not part of the six-step replacement example. EVIDENCE.md retains historical test evidence without putting obsolete demos in the primary website.

Do not submit or deploy mainnet without explicit owner authorization. The repository remains private, so the public-source submission requirement remains unsatisfied.

# Current demo

Category: **B2B payments and procurement reconciliation**.

## Finished submission video

[Watch or download the 90-second MP4](https://raw.githubusercontent.com/zoefunds/Fulfill/main/docs/media/fulfill-demo-90s.mp4) · [SRT captions](media/fulfill-demo-90s.srt).

Recorded December 28, 2026 from the deployed application. The edit combines the owner's two silent Chrome recordings, crops out the browser header and surrounding desktop, and adds synthetic ElevenLabs narration and visible captions. Export: exactly 90.00 seconds, 1920×1080, 30 fps, H.264 video and AAC audio. Full decoding passed; measured peak audio level was −1.5 dBFS. The video shows previously confirmed records rather than a newly signed transaction or physical shipment. It includes the explicit unverified-archival disclosure. Source recordings and API credentials are not included in the repository.

Open [the guided demo](https://fulfill-topaz.vercel.app/demo). It links six confirmed testnet transactions for one current order:

1. Buyer funds 100 fictional units at 0.001 testnet USDC, a total of 0.10.
2. Supplier accepts the fixed terms, including arbitrator and fallback share.
3. Supplier declares a shipment and receives a permanent delivery ID.
4. Buyer signs a report of 80 usable and 20 damaged, paying 0.08 USDC.
5. Supplier declares 20 replacements under the same delivery ID, without payment.
6. Buyer confirms the 20 replacements usable and pays the remaining 0.02 USDC.

[Open the order](https://fulfill-topaz.vercel.app/orders/3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011), expand revision history and download the JSON or CSV current-state snapshot. The recorded final state is 0.10 deposited, 0.10 released, zero refunded and zero held. Refresh the contract before quoting current state because testnet can reset.

These are operator-controlled test identities and fictional goods, not a customer trial or independent delivery verification. CLI confirmation is not browser-wallet validation. Separate confirmed testnet examples cover mutual refund, arbitrator award and timeout fallback; their hashes and exact balances are recorded in EVIDENCE.md. They are not part of the six-step replacement example. EVIDENCE.md retains historical test evidence without putting obsolete demos in the primary website.

Do not submit or deploy mainnet without explicit owner authorization. The source repository is public at https://github.com/zoefunds/Fulfill.

## Three-minute presentation using confirmed records

- **0:00–0:30:** Explain the business problem: a wholesaler and buyer need the same record of what arrived, what is payable and what remains unresolved. State that this is Stellar testnet and fictional goods.
- **0:30–1:20:** Open the guided demo and its completed order. Explain the recorded 80 usable / 20 damaged report and the exact 0.08-USDC payment. These are already confirmed transactions, not a live shipment or a newly signed demo.
- **1:20–2:00:** Expand delivery history. Show the supplier replacement declaration and buyer confirmation under the same delivery ID, then the final 0.02-USDC payment.
- **2:00–2:30:** Download a current JSON or CSV statement. Show the deposited, released, refunded and held totals. Use a transaction link for independent inspection.
- **2:30–3:00:** Explain supplier agreement, partial payments, mutual refunds and the agreed arbitrator/fallback. Disclose that physical delivery is declared by participants; genuine public archival recovery remains unverified. The owner-reported fresh-wallet trustline test has an independently confirmed transaction.

For a new live transaction demonstration, follow [BROWSER-TEST.md](BROWSER-TEST.md) with dedicated testnet accounts and funded trustlines. Do not rush a wallet approval or resubmit a transaction with unknown status to fit the presentation time.

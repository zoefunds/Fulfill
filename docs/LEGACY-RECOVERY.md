# Retired test deployment: funds recovery

The removed experimental service and frontend do not erase deployed Stellar contracts. Its known residual orders were read on December 27, 2026, before the final frontend release. No automatic service remains. Use the buyer's wallet/CLI identity to settle or refund under the original deployed rules; these orders do not belong to the current delivery ledger.

Contract: `CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6`.
Buyer of the three orders below: `GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF`.

| Order ID | Remaining testnet USDC at check | Expiry (Unix seconds) |
| --- | --- | --- |
| `28aeac2d65a8cdf4258c4d1d6411a95bdcf66299c4d5888a1142ddad0498a4dc` | 1.00 | 1798406709 |
| `109b03261f007947b09e2c9c3cc1d0dcc14a33e7a148b78024573f4ce27d1606` | 0.10 | 1798366093 |
| `2ea96acfe4d9e5a96fe206626c3121e2c44769087142e8887ece40da62c8fe99` | 0.10 | 1798368685 |

The separately funded positive-path test `ff3f0d5310273e48990766a5f94de8e0d7af21dc5f73a9a8f12e9a1e653c59fd` was already completed through [buyer acceptance](https://stellar.expert/explorer/testnet/tx/5da9fbfbf62c3c85a704cc032aa781826726e239719791833c1298ebd0c5ff75), releasing 0.1 USDC. Do not submit it again.

Read before acting:

```sh
VITE_CONTRACT_ID=CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6 node web/scripts/verify.mjs YOUR_ORDER_ID
```

Once the latest ledger time is at or beyond expiry, the original buyer can sign:

```sh
stellar contract invoke --id CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6 --source YOUR_BUYER_TESTNET_IDENTITY --network testnet -- refund_expired --id YOUR_ORDER_ID
```

Confirm the CLI identity's public address is the original buyer and check the transaction hash after submission. Do not retry an unknown transaction blindly. This document preserves a buyer-controlled recovery path, not the removed automation or assessment integration. Earlier test deployments may also exist; this is not an exhaustive network-wide inventory. Testnet can reset.

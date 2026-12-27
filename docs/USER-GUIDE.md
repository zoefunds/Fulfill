# Fulfill testnet guide

Fulfill is an unaudited experiment on Stellar testnet. Use dedicated test accounts and test assets only. Circle testnet USDC and Friendbot XLM have no cash value. There is no guarantee of service, physical-delivery verification, appeal, or production dispute resolution.

## Prepare both parties

1. Install Varial and select Stellar testnet. Each participant connects their own wallet. The app attempts to restore an existing connection after reload, subject to the wallet's permissions. One user reported a successful reload and reconnection with their testnet wallet; other extension states and signing flows are not fully verified.
2. Open [Get test funds](https://fulfill-topaz.vercel.app/faucet). Activate an unfunded account with Friendbot and retain XLM for reserves and fees. Both buyer and supplier need a trustline to the configured Circle testnet USDC issuer. Sign the trustline transaction if it is missing.
3. The buyer obtains testnet USDC from [Circle Faucet](https://faucet.circle.com/), which controls availability and verification. Refresh balances after it arrives. Testnet can reset, so previously funded accounts and deployed contracts can disappear.

The testnet USDC issuer is `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`; its Stellar Asset Contract is `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. Verify the network and transaction in your wallet before signing. Never share a secret key or recovery phrase.

## Create and manage an order

On [Create an order](https://fulfill-topaz.vercel.app/orders/new), enter the supplier's public address, quantity, price per unit and expiry. The deposit is quantity multiplied by unit price. Review the total, the account addresses and terms before signing; parties and price cannot be changed after creation. Save the order ID and share it with the other party. A transaction with an unknown status must be checked rather than submitted again blindly.

The default buyer-controlled order uses contract `CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL`. The buyer can sign incremental acceptance, paying the supplier for accepted units. The buyer can also withhold acceptance. After expiry, the buyer may sign a separate refund of the remainder; expiry alone does not send funds. The contract uses a delivery ID and sequence to reject duplicate or stale acceptance. An order's state on Stellar is authoritative.

The optional evidence-enabled order uses separate contract `CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6`. Selecting it authorizes a trusted testnet oracle to release payment without a buyer signature after its checks. This authority is a material difference: the operator can misrepresent a verdict, and the model or sources can be wrong. Existing standard orders cannot be converted. Buyer-signed acceptance and expiry refund remain available under the contract's rules.

## Submit and follow evidence

For an evidence-enabled order, open [Evidence lab](https://fulfill-topaz.vercel.app/evidence), enter the order and delivery IDs, and load the claim. The supplier signs a claim with the quantity, review deadline and public evidence links. The review period must satisfy the minimum set when the order was created and end before order expiry. The buyer can sign or replace counterevidence before the review closes. Both parties' links and commitments are public on chain and must not contain personal information, confidential documents or credentials.

The current hosted worker accepts only `example.org`, `example.net`, `raw.githubusercontent.com` and `fulfill-topaz.vercel.app`. It rejects credentials, query strings, fragments, IP literals and other hosts. A frontend host setting does not change the worker's separate policy. Use direct, publicly accessible HTTPS files; a commit-specific raw GitHub URL helps keep content stable. An assessment supports at most six distinct links across both parties and up to two direct PNG, JPEG or WebP images of at most 1 MB each. There is no file uploader, authenticated-site access or support for every document type. Fetch failure or an inconclusive assessment does not authorize a payment.

After the review window, the hosted worker can create a GenLayer Studio-dev case, wait for a finalized assessment and, if its checks pass for a supported verdict, submit a Stellar release. It has a limited daily case deployment budget and may be delayed, paused or unavailable. The evidence page shows the worker's reported phase and last check, plus public case and transaction references when available. This report is operator-provided progress, not proof of a verdict or payment. Use the contract receipt and Stellar transaction to verify a release. Model assessments, public links and images cannot establish that a physical delivery actually occurred.

## Profile and history

The [profile](https://fulfill-topaz.vercel.app/profile) shows the connected wallet's balances, recent account activity and discovered orders. Order discovery is bounded by available RPC events and local remembered IDs, so it is not a complete historical index. Use the order ID lookup for older orders. A connected wallet does not prove a counterparty's identity or the authenticity of evidence.

## Evidence and open verification

The [test evidence](EVIDENCE.md) records actual Stellar transactions and distinguishes confirmed submissions from simulations. A hosted negative-path test fetched two unrelated sources and made no payment; an isolated test harness produced a supported verdict and a 0.1 testnet USDC payment. A supported-verdict payment through the hosted worker's full event-to-settlement path has not yet been demonstrated. Browser wallet signing and reconnection, on-network archive and restore, and broader security review remain unverified. See [security limitations](SECURITY.md) and [GenLayer notes](../genlayer/README.md) before using any test workflow.

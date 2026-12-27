# Fulfill

**B2B payments and procurement reconciliation.** Fulfill is a shared delivery-and-payment ledger for small wholesalers and their business customers. It answers: **What arrived, what do we owe, and what is still outstanding?**

Suppliers record batches. Buyers classify usable, damaged, missing and awaited units. A separate buyer signature pays only newly accepted usable units at the fixed order price. Both parties see attributed revisions, supplier responses, unresolved quantities and downloadable statements. [Open the live site](https://fulfill-topaz.vercel.app) · [Delivery-ledger guide](docs/DELIVERY-LEDGER.md) · [Evidence](docs/EVIDENCE.md) · [Audit](docs/AUDIT.md)

See the [user guide](docs/USER-GUIDE.md) for wallet setup, order funding, shared shipment reconciliation, payment recovery and limitations.

Historical retired-test funds can be inspected and refunded through [the recovery guide](docs/LEGACY-RECOVERY.md). Deployed blockchain history cannot be erased by removing an integration.

## Try it

1. Open the [live order](https://fulfill-topaz.vercel.app/orders/4ee3cdd73b90a653f5a8cd313eae9574a1f93b3f0723e0c5b63a280d91479697): 10 funded units, 7 accepted, 7 testnet USDC released and 3 remaining at the time of the demonstration.
2. See the [separate refunded order](https://fulfill-topaz.vercel.app/orders/3dcbbabf2f7cdb5c11d7ca156e66b852256bdc37689e7c7584ef73d74c06330e) and [evidence](docs/EVIDENCE.md) for transaction hashes, the rejected duplicate simulation and balance reconciliation.
3. Testnet resets and order expiry may change live results. An expired order needs a signed transaction to refund; it is not automatic.

## Run locally

Requires Node.js >=22.12 and npm. From the repository root:

```sh
cd web
npm ci
npm run dev
```

Open the local URL printed by Vite. The frontend defaults to the USDC testnet deployment in `web/src/stellar/client.ts`. A Varial browser extension on Stellar testnet and USDC trustlines are required for buyer and supplier; the buyer also needs testnet USDC. Use the [test funds page](https://fulfill-topaz.vercel.app/faucet) for Friendbot, trustline setup, and Circle Faucet. No wallet is needed to read. To override the public deployment settings, copy `.env.example` to `web/.env.local` and set the matching testnet contract, token, asset code and issuer. The app derives the SAC address from the code and issuer and checks it against the configured token. There is no key in frontend configuration.

Return to the repository root (`cd ..`) for the following commands. See [setup](docs/SETUP.md) for the tested Rust and Stellar CLI versions.

```sh
npm run build --prefix web
npm run test --prefix web
npm run test:live --prefix web
cargo test --workspace --locked
stellar contract build --package fulfill-contract --locked
node web/scripts/verify.mjs
node web/scripts/ttl.mjs
```

`test:live` is an optional, read-only jsdom integration check against the recorded testnet order and requires network access. It does not exercise a real browser or wallet. It uses the default contract configuration; a testnet reset or different `web/.env.local` can make the recorded order unavailable. The normal `test` command skips this network-dependent check.

To deploy a new instance after preparing a dedicated funded testnet CLI identity and an issued testnet SAC:

```sh
FULFILL_SOURCE=your-testnet-identity FULFILL_TOKEN=YOUR_TESTNET_SAC_ID scripts/deploy-testnet.sh
```

Set `FULFILL_STELLAR_CONFIG` if the identity is in a non-default CLI configuration directory. This script only targets testnet. Update the public frontend configuration to the new contract and matching asset; the built-in demo IDs refer to the recorded deployment.

The read-only verification script checks the contract's token, simulates `get_order` and token `balance`, checks the selected order's arithmetic and status, and compares its remainder to the contract balance. It does **not** enumerate or audit aggregate liabilities. Pass a 64-character order ID as its first argument to inspect a different order; for another deployment set `VITE_CONTRACT_ID` and `VITE_TOKEN_ID` in the shell as shown in [setup](docs/SETUP.md).

The read-only TTL script reports ledger lifetime snapshots for the recorded order, delivery, contract instance and Wasm code. Pass an order ID and delivery ID to inspect another pair, and set `VITE_CONTRACT_ID` in the shell for another contract. It does not extend or restore entries or check the token or other records; an omitted entry is not proof that it was never created.

## Architecture and evidence

The companion delivery ledger fixes its settlement contract at deployment, stores bounded supplier batches and wallet-authored revisions, and atomically calls the existing core for accepted-unit payments. It does not custody tokens or require an operator service. See [delivery architecture and deployment](docs/DELIVERY-LEDGER.md).

The core Soroban contract stores each order and per-order delivery record in persistent storage. Buyer authorization gates creation, acceptance and refund; token transfers and state changes execute atomically. React/Vite uses generated typed bindings, Stellar RPC and Varial for simulation, signing and submission. Transaction hashes and uncertain submission status are stored locally to discourage blind retries. Events are supplementary; the contract state is authoritative.

| Stellar integration | Evidence |
| --- | --- |
| Soroban contract and authorization | [Contract and tests](contracts/fulfill/src/lib.rs), [testnet transactions](docs/EVIDENCE.md) |
| Stellar Asset Contract | [Test asset and balance reconciliation](docs/EVIDENCE.md) |
| RPC simulation, events and ledger time | [Demo evidence](docs/EVIDENCE.md), [frontend client](web/src/stellar/client.ts) |

See [preflight](docs/PREFLIGHT.md), [research](docs/RESEARCH.md), [design audit](docs/DESIGN.md), [independent testnet setup](docs/SETUP.md), and [demo notes](docs/DEMO.md). A fresh independent CLI setup, asset deployment and partial settlement were exercised using dedicated testnet keys; the newly configured browser wallet path was not verified. Current gaps include public-network archival/restore testing, complete frontend coverage, and an end-to-end Varial extension signing test. Testnet can reset. Do not use mainnet or actual funds.

## Testnet USDC

The [test funds page](https://fulfill-topaz.vercel.app/faucet) guides users through connecting a wallet, obtaining XLM from Friendbot, signing a trustline and requesting USDC from [Circle Faucet](https://faucet.circle.com/). Circle controls faucet availability and verification. The configured USDC issuer is `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` and its testnet asset contract is `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. The new Fulfill contract is `CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL`. [View the tested USDC order](https://fulfill-topaz.vercel.app/orders/4ee3cdd73b90a653f5a8cd313eae9574a1f93b3f0723e0c5b63a280d91479697). No real money is involved.

## License and assistance

Fulfill source is licensed under [MIT](LICENSE). The repository remains private by the owner’s instruction. Dependencies have their own licenses; `@stellar/stellar-sdk` and `@stellar/varial-sdk` declare Apache-2.0, React MIT, Lucide ISC, and the Stellar logo file from Simple Icons CC0-1.0 subject to the trademark owner's policy. See the [dependency inventory](docs/DEPENDENCIES.md) and [frontend third-party notices](web/public/THIRD-PARTY-NOTICES.txt); a complete redistribution review remains open. Codex AI assisted with research, implementation, testing and documentation; evidence reflects actual commands and transactions rather than AI-generated claims. No submission has been made.

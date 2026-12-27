# Current testnet setup

Use dedicated testnet wallets only. The default site is configured with the deployed buyer-controlled core and delivery ledger. Do not use real funds or commit credentials.

## Frontend

```sh
cd web
npm ci
npm run dev
```

Node.js >=22.12 is required. Open the URL printed by Vite. The default deployment needs no local environment file. For a different matching deployment, copy `.env.example` to `web/.env.local` and change only public configuration. `VITE_LEDGER_CONTRACT_ID` must have been constructed with `VITE_CONTRACT_ID`; the frontend verifies this before mutable actions.

After using the frontend commands above, return to the repository root with `cd ..` before running the commands below. Running `npm ci` inside `web` was verified in a fresh clone; an absolute `--prefix` invocation failed with npm 11.12.1, as recorded in EVIDENCE.md.

## Contract toolchain

The current contracts were built using Rust 1.95.0, Stellar CLI 30.0.1, and the `wasm32v1-none` target. Soroban SDK 30.0.0 is pinned in both manifests; commit and retain Cargo.lock. Install Rust through [rustup](https://rustup.rs/) and Stellar CLI using its [official installation guide](https://developers.stellar.org/docs/tools/cli). The following checks should succeed before building:

```sh
rustc --version
stellar --version
rustup target add wasm32v1-none
cargo test --workspace --locked
```

The clean-checkout frontend verification used Node 26.0.0 and npm 11.12.1. The Rust tests used a fresh target directory but the machine's existing Cargo download cache; this is not an isolated operating-system installation test. Neither building nor testing requires a signing key. Network access is needed for uncached dependencies and live testnet checks.

## Wallet and test funds

Use Varial on Stellar testnet. Open `/faucet`, connect the participant's wallet and request XLM from Friendbot if the account is unfunded. Sign the Circle testnet USDC trustline if missing. Both buyer and supplier need it. Send test USDC from Circle Faucet to the **buyer wallet's public address**, not to the escrow or ledger contract. Circle's verification and delivery limits are external to Fulfill. Refresh balances before creating the order.

USDC issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`.
USDC SAC: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.

Never share a seed phrase or secret key. Each party signs their own actions. The companion ledger does not need a hosted signer or database.

## Build and verify

```sh
npm test --prefix web
npm run build --prefix web
cargo test --workspace --locked
stellar contract build --package fulfill-contract --locked
stellar contract build --package fulfill-ledger --locked
node web/scripts/verify.mjs
VITE_FULFILL_LIVE_TEST=1 npm test --prefix web -- --run src/live-ledger.test.tsx
```

Normal frontend tests skip three live network checks. The opt-in test reads recorded data without signing; testnet reset or network failures can invalidate it. The verifier checks one order's arithmetic, not aggregate liabilities. Browser-extension signing requires separate verification.

## Deploy a matching pair

Prepare a funded dedicated Stellar testnet CLI identity first. The existing deployment script only targets testnet:

```sh
FULFILL_SOURCE=your-testnet-identity FULFILL_TOKEN=CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA scripts/deploy-testnet.sh
stellar contract deploy --wasm target/wasm32v1-none/release/fulfill_ledger.wasm --source your-testnet-identity --network testnet -- --settlement YOUR_NEW_CORE_CONTRACT
```

Use `FULFILL_STELLAR_CONFIG` for a non-default identity directory in the script, and `--config-dir` on the ledger CLI command. The core initializes its token in its constructor. Configure the frontend with the returned core and companion addresses, leaving the Circle testnet asset settings aligned. Recorded demo IDs belong to the recorded deployments and are not automatically recreated.

From the linked `web` Vercel project, `vercel --prod` deploys the frontend; it does not deploy contracts. Do not put signing keys in Vercel environment variables. See [DELIVERY-LEDGER.md](DELIVERY-LEDGER.md) for the full workflow and [EVIDENCE.md](EVIDENCE.md) for deployment IDs. Historical locally issued test-asset reproduction is isolated in [SETUP-history.md](SETUP-history.md) and is not the current application setup.

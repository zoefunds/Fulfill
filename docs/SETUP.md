# Current testnet setup

Use dedicated testnet wallets only. The default site is configured with the schema-2 agreed-order contract. Earlier contracts are used only for existing-fund recovery. Do not use real funds or commit credentials.

## Frontend

```sh
cd web
npm ci
npm run dev
```

Node.js >=22.12 is required. Open the URL printed by Vite. The default deployment needs no local environment file. For a different matching deployment, copy `.env.example` to `web/.env.local` and change only public configuration. Set `VITE_SETTLEMENT_V2_CONTRACT_ID` to a matching schema-2 contract initialized with the configured Circle testnet USDC SAC. The frontend checks network, schema and asset. Recovery-only settings are labelled in `.env.example`.

After using the frontend commands above, return to the repository root with `cd ..` before running the commands below. Running `npm ci` inside `web` was verified in a fresh clone; an absolute `--prefix` invocation failed with npm 11.12.1, as recorded in EVIDENCE.md.

## Contract toolchain

The current contracts were built using Rust 1.95.0, Stellar CLI 30.0.1, and the `wasm32v1-none` target. Soroban SDK 30.0.0 is pinned in the contract manifests; commit and retain Cargo.lock. Install Rust through [rustup](https://rustup.rs/) and Stellar CLI using its [official installation guide](https://developers.stellar.org/docs/tools/cli). The following checks should succeed before building:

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

Never share a seed phrase or secret key. Each party signs their own actions. The current order workflow needs no hosted signer or database; the named arbitrator signs only its authorized resolution actions.

## Build and verify

```sh
npm test --prefix web
npm run build --prefix web
cargo test --workspace --locked
stellar contract build --package fulfill-settlement-v2 --locked
VITE_FULFILL_LIVE_TEST=1 npm test --prefix web -- --run src/live-agreement.test.tsx src/live-profile.test.tsx --no-file-parallelism
```

Normal frontend tests skip four live network checks. The opt-in test reads recorded data without signing; testnet reset or network failures can invalidate it. Legacy verification scripts target earlier contracts and do not audit the current contract or aggregate liabilities. Browser-extension signing requires separate verification.

## Deploy the current contract

Prepare a funded dedicated Stellar testnet CLI identity. Build the current package first:

```sh
stellar contract build --package fulfill-settlement-v2 --locked
stellar contract deploy --wasm target/wasm32v1-none/release/fulfill_settlement_v2.wasm --source your-testnet-identity --network testnet -- --token CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
```

Use `--config-dir` for a non-default CLI identity directory. Set the returned address as `VITE_SETTLEMENT_V2_CONTRACT_ID`. Do not change an existing funded contract's identity or claim old orders migrated. Recorded demo IDs belong to the recorded deployment, so a new instance needs its own verified demonstration. The constructor and schema must match SETTLEMENT-V2.md.

From the linked `web` Vercel project, `vercel --prod` deploys the frontend; it does not deploy contracts. Never put signing keys in frontend or Vercel configuration. See EVIDENCE.md for actual deployment results. Earlier core/companion deployment scripts and SETUP-history.md are retained solely for historical reproduction and recovery, not as current setup instructions.


## Read-only order and storage verification

After installing the web dependencies, run from the repository root:

```sh
node web/scripts/verify-order.mjs 3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011
```

This requires no wallet or secret. It checks the RPC testnet passphrase, reads the current order and every current delivery directly from ledger entries, checks category conservation and exact payment/refund accounting, and rejects a revision change during the read. Output includes observed ledger numbers, live-until ledger numbers and ledger-key XDR for later diagnosis. It does not extend TTL, restore entries, send transactions, verify historical revisions or prove aggregate contract solvency.

An absent live entry may be archived, missing or associated with a different deployment. The script fails instead of interpreting absence as a new order or zero liability. Do not recreate or fund the same business obligation in response. The installed CLI exposes `stellar contract restore --help`, but a complete public-network archive/restore/replay test remains outstanding. Do not treat restoring a still-live entry as evidence of archival recovery. The frontend does not enable the SDK's automatic restoration option, which can sign and submit a separate transaction during simulation.

For correct storage-key encodings, unsigned restore commands and the separate review/confirmation procedure, see [ARCHIVAL-RECOVERY.md](ARCHIVAL-RECOVERY.md). The new planner is read-only and testnet-only.

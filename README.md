# Fulfill

**B2B payments and procurement reconciliation.** A shared order, delivery and payment record for small wholesalers and their business customers: **What arrived, what do we owe, and what is still outstanding?**

[Open Fulfill](https://fulfill-topaz.vercel.app) · [User guide](docs/USER-GUIDE.md) · [Contract rules](docs/SETTLEMENT-V2.md) · [Test evidence](docs/EVIDENCE.md)

## Current product

There is one order-creation flow at `/orders/new`. The buyer funds fixed terms, including supplier, arbitrator, quantity, price, deadlines and an explicit fallback split. The supplier accepts before declaring deliveries. Each delivery has a permanent ID under its permanent order ID.

The buyer signs a receipt checklist for usable, damaged, missing and awaiting units. The same transaction pays only newly accepted usable units. The supplier can declare replacements against the original delivery; buyer confirmation pays only the newly usable replacements. Reports and replacement attempts preserve numbered history. They do not independently establish physical condition or extend deadlines.

Either trading party may propose an early refund; the counterparty must approve the exact current proposal. Disputed funds follow the selected arbitrator before the resolution deadline, then only the explicitly agreed fallback split. The buyer can reclaim eligible unshipped units after the relevant deadline. Nothing pays or refunds merely because time passes.

The profile verifies buyer, supplier and arbitrator roles from contract state. Recent-event discovery is bounded by RPC retention and 100 events; remembered and manually entered IDs are rechecked. It is not a complete index. JSON and CSV snapshots include terms, current deliveries and settlement totals. Amounts are exact atomic testnet USDC integers; revision history is viewed separately.

## Confirmed example

[Open the completed order](https://fulfill-topaz.vercel.app/orders/3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011): 100 fictional units at 0.001 testnet USDC, 0.10 deposited. Supplier agreed and recorded delivery; buyer paid 0.08 for 80 usable units and later 0.02 for 20 confirmed replacements. All identities were operator-controlled. [Transaction evidence](docs/EVIDENCE.md) records confirmed CLI results separately from browser and local tests.

## Run and test

Requires Node.js >=22.12 and npm. Use the locked dependencies:

```sh
cd web
npm ci
npm run dev
```

After installing dependencies, start the UI from the repository root with `npm run dev --prefix web`. The same command was checked on port 5174 using `-- --port 5174`.

From the repository root:

```sh
npm run build --prefix web
npm test --prefix web
VITE_FULFILL_LIVE_TEST=1 npm test --prefix web -- --run src/live-agreement.test.tsx src/live-profile.test.tsx --no-file-parallelism
cargo test --workspace --locked
stellar contract build --package fulfill-settlement-v2 --locked
```

The opt-in live tests are read-only jsdom checks, not wallet-signing tests. Recorded IDs may become unavailable after testnet resets. See [setup](docs/SETUP.md) for the tested toolchain. No secret belongs in frontend configuration. Public deployment overrides belong in `web/.env.local`, using `.env.example` as a template.

## Testnet deployment

Current order contract: `CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT`, schema 2. Source: `contracts/settlement-v2`. The client checks testnet, schema and asset before actions.

USDC asset contract: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. Issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. Buyer and supplier need this testnet trustline; buyer needs test USDC. [Get test funds](https://fulfill-topaz.vercel.app/faucet) provides Friendbot XLM, wallet-signed trustline setup and Circle Faucet instructions. Testnet assets have no real-world value.

## Existing funds and limits

The obsolete creation form and earlier public demos are removed. Existing funded contracts cannot be erased or changed retroactively. [Recovery](https://fulfill-topaz.vercel.app/recovery) preserves access to earlier orders under their original rules; these are not an alternative creation flow. Historical deployment scripts and verifiers target those earlier contracts and are not current-order deployment instructions.

This is experimental, unaudited testnet software. Dedicated CLI testnet examples confirm mutual refund, arbitration and fallback with exact balance reconciliation. Production Varial creation, receipt payment and replacement confirmation are now confirmed; a second test confirms supplier agreement, shipment and replacement declaration through Varial on the guarded release. Separate Varial tests also confirm buyer dispute creation, buyer and supplier counterparty refund approval, arbitrator settlement and timeout fallback. Genuine public-network archival restoration, fresh-account trustline signing and other refund variants remain unverified. See the [recovery runbook](docs/ARCHIVAL-RECOVERY.md). [Security](docs/SECURITY.md), [evidence](docs/EVIDENCE.md), [research](docs/RESEARCH.md) and [submission checklist](docs/SUBMISSION-CHECKLIST.md) distinguish implemented behavior from proof and remaining work. No mainnet use, real commerce readiness or independently verified physical delivery is claimed.

## License and assistance

Fulfill source is licensed under [MIT](LICENSE). The repository remains private by the owner’s instruction. Dependencies have their own licenses; `@stellar/stellar-sdk` and `@stellar/varial-sdk` declare Apache-2.0, React MIT, Lucide ISC, and the Stellar logo file from Simple Icons CC0-1.0 subject to the trademark owner's policy. See the [dependency inventory](docs/DEPENDENCIES.md) and [frontend third-party notices](web/public/THIRD-PARTY-NOTICES.txt); a complete redistribution review remains open. Codex AI assisted with research, implementation, testing and documentation; evidence reflects actual commands and transactions rather than AI-generated claims. No submission has been made.

Implementation details: [Architecture](docs/ARCHITECTURE.md). Manual validation: [Browser wallet test](docs/BROWSER-TEST.md).

# Testnet setup and redeployment

The hosted demo's asset is controlled by a dedicated local issuer and is not a public faucet. Anyone can inspect existing orders without a wallet. To create and fund new orders independently, use a dedicated testnet asset and a new contract instance as below. These are testnet-only steps; FULUSD or any locally issued token is not real money. Do not use personal keys or commit the CLI configuration. Never paste a secret into a webpage or shell history.

Prerequisites: Node >=22.12, npm, Rust, `wasm32v1-none`, Stellar CLI 30.0.1, OpenSSL, and network access to Stellar testnet/Friendbot. The commands below follow the same CLI operations exercised for the recorded deployment; account creation and signing use new local credentials. Choose unique identity names and a private local configuration directory. `stellar keys generate` must not use `--overwrite` unless you intend to replace an existing identity.

```sh
export FULFILL_STELLAR_CONFIG="$HOME/.local/share/fulfill-testnet-example"
mkdir -p "$FULFILL_STELLAR_CONFIG"
chmod 700 "$FULFILL_STELLAR_CONFIG"
stellar keys generate example-issuer --fund --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
stellar keys generate example-buyer --fund --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
stellar keys generate example-supplier --fund --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
ISSUER=$(stellar keys address example-issuer --config-dir "$FULFILL_STELLAR_CONFIG")
BUYER=$(stellar keys address example-buyer --config-dir "$FULFILL_STELLAR_CONFIG")
SUPPLIER=$(stellar keys address example-supplier --config-dir "$FULFILL_STELLAR_CONFIG")
```

Friendbot funding and all commands must succeed before proceeding. Verify network and account state independently. The public addresses above are not secrets. Use a distinct asset code such as `TESTFUL`; the asset is identified by both code and issuer. Create trustlines for buyer and supplier before transferring the issued asset:

```sh
ASSET="TESTFUL:$ISSUER"
stellar tx new change-trust --line "$ASSET" --source example-buyer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
stellar tx new change-trust --line "$ASSET" --source example-supplier --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
TOKEN=$(stellar contract asset deploy --asset "$ASSET" --source example-issuer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG")
stellar token mint --id "$TOKEN" --to "$BUYER" --amount 20000000000 --source example-issuer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
FULFILL_SOURCE=example-issuer FULFILL_TOKEN="$TOKEN" scripts/deploy-testnet.sh
```

The last command prints the newly deployed contract ID. Set `VITE_CONTRACT_ID`, `VITE_TOKEN_ID`, `VITE_ASSET_CODE=TESTFUL`, and `VITE_ASSET_ISSUER` in `web/.env.local` using those public values; start the UI with `npm run dev --prefix web`. The recorded demo order IDs point to the original deployment and will not exist in a newly deployed contract. Import or connect only the dedicated buyer testnet account in a supported Varial extension. The UI verifies the configured SAC address derives from the asset code and issuer and checks the contract token before signing.

For an independent CLI proof, use the new contract ID as `CONTRACT` and generate a random 32-byte order ID. The example uses atomic amounts (10 test units = 100,000,000 atomic units) and a one-hour expiry. The sequence starts at zero. Read `next_sequence` from the order before each later acceptance. Save both the ID and sequence for an uncertain intent; query the hash and state before any retry.

```sh
CONTRACT=YOUR_NEW_TESTNET_CONTRACT_ID
ORDER=$(openssl rand -hex 32)
DELIVERY=$(openssl rand -hex 32)
EXPIRY=$(( $(date -u +%s) + 3600 ))
stellar contract invoke --id "$CONTRACT" --source example-buyer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG" -- create_order --id "$ORDER" --buyer "$BUYER" --supplier "$SUPPLIER" --quantity 100 --unit_price 100000000 --expiry "$EXPIRY"
stellar contract invoke --id "$CONTRACT" --source example-buyer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG" -- accept_delivery --id "$ORDER" --delivery_id "$DELIVERY" --sequence 0 --quantity 70
stellar contract invoke --id "$CONTRACT" --source example-buyer --network testnet --send no --config-dir "$FULFILL_STELLAR_CONFIG" -- accept_delivery --id "$ORDER" --delivery_id "$DELIVERY" --sequence 1 --quantity 1
```

The final command is a simulation expected to reject a duplicate; it is not a confirmed transaction. To exercise expiry refund, create a separate order with a future expiry, accept fewer than all units, wait for ledger time to reach expiry, then call `refund_expired --id "$ORDER"` through `stellar contract invoke` signed by its buyer. Do not speed up or fabricate time. Retain real transaction hashes and independently query balances. Restore archived entries when required; the full public-network archival scenario remains unverified.

To check the new order without signing, pass the public contract and token IDs explicitly to the verifier:

```sh
VITE_CONTRACT_ID="$CONTRACT" VITE_TOKEN_ID="$TOKEN" node web/scripts/verify.mjs "$ORDER"
```

This command reads environment variables from the shell; it does not load `web/.env.local`. It checks that the contract's configured token matches, checks the selected order's arithmetic and status, and compares its remaining amount with the contract token balance. It cannot enumerate all orders or prove aggregate solvency.

# Historical setup log

Archived on December 27, 2026. Entries below describe their original observation time, not current configuration, balances, service availability or required next steps. Use [SETUP.md](SETUP.md) for current information.

# Testnet setup and redeployment

New hosted orders use Circle testnet USDC. Open the hosted `/faucet` page to obtain testnet XLM, establish a USDC trustline and visit Circle Faucet. Both buyer and supplier need a USDC trustline; the buyer needs testnet USDC. Anyone can inspect existing orders without a wallet. The alternate self-issued asset procedure below is optional. These are testnet-only steps; testnet USDC and locally issued tokens are not real money. Do not use personal keys or commit the CLI configuration. Never paste a secret into a webpage or shell history.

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

For a live order and delivery, inspect their current TTL and obtain the public storage keys before explicitly extending them. The commands below submit two testnet transactions and charge testnet XLM fees; they do not extend the contract instance, code, token, or any other delivery. Replace the IDs and identity with your own testnet values. An archived or unreturned entry requires a separate restoration procedure; do not treat it as unused or try to extend it blindly.

```sh
TTL_SNAPSHOT=$(VITE_CONTRACT_ID="$CONTRACT" node web/scripts/ttl.mjs "$ORDER" "$DELIVERY")
ORDER_KEY=$(printf '%s' "$TTL_SNAPSHOT" | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{let e=JSON.parse(s).entries.order;if(e.status!=="live")throw Error("order entry not confirmed live");console.log(e.keyXdr)})')
DELIVERY_KEY=$(printf '%s' "$TTL_SNAPSHOT" | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{let e=JSON.parse(s).entries.delivery;if(e.status!=="live")throw Error("delivery entry not confirmed live");console.log(e.keyXdr)})')
stellar contract extend --id "$CONTRACT" --key-xdr "$ORDER_KEY" --durability persistent --ledgers-to-extend 500000 --source example-buyer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
stellar contract extend --id "$CONTRACT" --key-xdr "$DELIVERY_KEY" --durability persistent --ledgers-to-extend 500000 --source example-buyer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
VITE_CONTRACT_ID="$CONTRACT" node web/scripts/ttl.mjs "$ORDER" "$DELIVERY"
```

The recorded example's order and delivery were extended and checked as described in [EVIDENCE.md](EVIDENCE.md). The requested lifetime must fit the network's current limits, and the TTL snapshot can change between inspection and submission. Viewing an order in the UI is a simulation and does not commit TTL changes. Archival and restoration on public testnet remain unverified.

The TTL report also reads the Fulfill contract instance and its Wasm code, in separate RPC snapshots. To extend those live entries, use the public Wasm hash reported under `code.wasmHash` and a dedicated testnet fee payer:

```sh
stellar contract extend --id "$CONTRACT" --ledgers-to-extend 500000 --source example-buyer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
stellar contract extend --wasm-hash YOUR_WASM_HASH --ledgers-to-extend 500000 --source example-buyer --network testnet --config-dir "$FULFILL_STELLAR_CONFIG"
```

These are separate transactions. Verify the instance and Wasm hash against the deployment before submitting and check the TTL report afterward. The token contract and all other data entries still require independent monitoring.

## Shared delivery ledger
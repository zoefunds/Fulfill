#!/usr/bin/env bash
set -euo pipefail
: "${FULFILL_SOURCE:?Set FULFILL_SOURCE to a dedicated, funded Stellar CLI identity}"
: "${FULFILL_TOKEN:?Set FULFILL_TOKEN to the testnet SAC contract ID}"
stellar_bin="${STELLAR_BIN:-stellar}"
config_args=()
if [[ -n "${FULFILL_STELLAR_CONFIG:-}" ]]; then config_args=(--config-dir "$FULFILL_STELLAR_CONFIG"); fi
"$stellar_bin" contract build --package fulfill-contract --locked
"$stellar_bin" contract deploy --wasm target/wasm32v1-none/release/fulfill_contract.wasm --source "$FULFILL_SOURCE" --rpc-url https://soroban-testnet.stellar.org --network-passphrase "Test SDF Network ; September 2015" "${config_args[@]}" -- --token "$FULFILL_TOKEN"

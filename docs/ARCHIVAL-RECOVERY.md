# Testnet archival recovery

Updated December 28, 2026. Restoration preserves existing contract data. It does not create another order, change payment authority, extend delivery deadlines, or reverse an earlier payment. A missing RPC record is not proof that an order never existed.

## Diagnose without signing

Keep the contract address, order ID, delivery index or earlier delivery ID, and exported statements. From the repository root:

```sh
node web/scripts/recovery-plan.mjs current ORDER_ID PUBLIC_FEE_PAYER 0 4
node web/scripts/recovery-plan.mjs legacy ORDER_ID PUBLIC_FEE_PAYER DELIVERY_ID
```

Replace the uppercase placeholders with public identifiers. The optional current arguments select a zero-based batch index and its numbered history revision. The tool checks the testnet passphrase and reads instance, order, selected delivery/history and deployed code TTL. It requires no secret. Each output entry includes both the full ledger key and the storage key: these are different encodings. The CLI `--key-xdr` takes the **storage ScVal key**, not the full ledger key from the accounting verifier.

An absent entry is reported as “missing versus archived is unknown”. A missing instance prevents discovery of its Wasm hash; use the recorded deployment hash in SETTLEMENT-V2.md or the earlier release evidence, not an unverified replacement. This bounded plan does not enumerate every shipment/history revision, refund proposal, token account or token-contract dependency. Repeat for each required record and inspect the actual failed operation's simulation footprint.

## Review a restoration separately

The plan's `buildOnly` fields are structured command arguments for installed Stellar CLI 30.0.1. They always pin the testnet RPC and passphrase and use a public fee-payer address. They create **unsigned** envelopes only. No key is read and no transaction is submitted by the planner.

1. Run the appropriate `stellar` command with exactly the displayed arguments. Keep `--build-only`. Restore code/instance first if required, then the affected persistent data. Do not pass arbitrary third-party keys or contract addresses.
2. Decode the envelope and verify the testnet source, a single `restoreFootprint` operation, and the exact intended read-write footprint. Simulate it to estimate the restoration fee. Build-only's initial fee is not the final fee estimate.
3. If the record is genuinely archived, use the CLI's normal reviewed signing workflow with a dedicated testnet fee-payer alias after checking the fee and footprint. Record its transaction hash immediately. Do not blindly repeat an uncertain submission; query that hash through RPC or testnet Horizon first.
4. Require a confirmed SUCCESS and re-read the restored entries. For current orders run `node web/scripts/verify-order.mjs ORDER_ID`, compare IDs, revision, quantities and amounts with the preserved snapshot, and check all required history records. For earlier contracts compare their original order/delivery state using the earlier bindings.
5. Retry an intended settlement only after confirming the original attempt's status and refreshing its expected revision. Old accepted quantities and paid totals must still prevent duplicate payment. Restoration itself is not authorization to transfer USDC.

The website intentionally does not enable SDK `restore: true`: that option can sign and submit while simulating, outside Fulfill's normal reviewed pending-transaction flow. Browser restoration is not yet implemented; use the separately reviewed operational procedure above.

## Actual evidence and remaining gate

The planner generated the current order, batch and revision-4 history keys for the confirmed browser-wallet example. Installed CLI successfully built an unsigned order restoration envelope; it decoded to one `restoreFootprint` operation and zero signatures. RPC simulation succeeded at ledger 6480802 with minimum resource fee 5844 stroops. **No restoration was submitted.** The entry was still live, so this checks command compatibility and simulation only.

A genuine public-network archive → restore → stale-payment rejection test remains open. Known current and earlier test records remain live for many more ledgers; the public network cannot be fast-forwarded and these TTLs cannot be shortened by this app. Do not describe a live-entry restoration or a native host simulation as that test. Testnet resets can remove data entirely and are not recoverable archival events. The application remains experimental testnet software.

Official reference checked December 28: [Stellar operation documentation](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations) specifies that RestoreFootprint restores archived entries in the read-write footprint and requires a single-operation Soroban transaction. Installed CLI `stellar contract restore --help` and the actual unsigned-envelope/RPC simulation above verify the command form used here.

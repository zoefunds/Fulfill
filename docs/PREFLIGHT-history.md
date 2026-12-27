# Historical preflight log

Archived on December 27, 2026. Entries below describe their original observation time, not current configuration, balances, service availability or required next steps. Use [PREFLIGHT.md](PREFLIGHT.md) for current information.

# Preflight — 2026-12-26 UTC

Current status: the initial dependency blocker was resolved, implementation and a testnet demonstration followed, and the current deployment and open verification gaps are recorded in [EVIDENCE.md](EVIDENCE.md) and [SECURITY.md](SECURITY.md). The entries below preserve the preflight chronology; statements that work was pending describe the time of those entries, not the current release status.

## Ledger and budget

- Workspace initially empty; not a Git repository. No repository AGENTS.md found. BUILD.md read from `/Users/macbook/Downloads/BUILD.md`.
- Preflight started 2026-12-26 14:52 UTC. The supplied estimate is 45 working hours; actual available working hours and entrant eligibility are unconfirmed. Third-party [Lumen Loop event listing](https://lumenloop.com/events/stellar-hacks-full-orbit) says 2026-12-29 20:00 UTC, about 77 hours after preflight; official [DoraHacks page](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) was inaccessible to the research tool. Entrant must confirm the official countdown and eligibility.
- Initial gate: CLI installation and remaining technical and competitor checks were pending. The separate crates.io API hostname was unresolvable, but package downloads and an offline SDK compile had succeeded. At that point product implementation, contract tests, deployment and the demo had not yet been completed.

## Commands and observations

- `date -u`: Sat Dec 26 14:52:01 UTC 2026.
- `command -v stellar`: no result. `cargo --version`: 1.95.0; `rustc --version`: 1.95.0; `node --version`: v26.0.0; `npm --version`: 11.12.1.
- `rustup target list --installed`: aarch64-apple-darwin, wasm32-unknown-unknown, wasm32v1-none.
- `cargo search soroban-sdk --limit 2`: failed, `Could not resolve host: crates.io`. `curl -m 12 https://crates.io/api/v1/crates/soroban-sdk/30.0.0`: DNS failure, HTTP 000. A Cargo cache directory exists; completeness and versions were not established. `curl` to npm registry returned HTTP 200; that does not establish Rust dependency availability.
- JSON-RPC `getNetwork` POST to `https://soroban-testnet.stellar.org` returned passphrase `Test SDF Network ; September 2015` and protocolVersion 30; no transaction submitted. GET returned HTTP 405, which is not an RPC health test.
- [Stellar software versions](https://developers.stellar.org/docs/networks/software-versions) lists testnet protocol 30, Rust SDK 30.0.0, CLI 30.0.1 and JS SDK 17.3.0 for its testnet release; its protocol 30 mainnet table lists JS 17.4.0. Actual package installation and compatibility have not been tested.

## Initial technical gate

The official [storage guidance](https://developers.stellar.org/docs/build/guides/storage/choosing-the-right-storage) describes distinct persistent archival behavior. Replay records, order records, contract instance/code and token storage need an explicit tested restoration and TTL plan; do not treat absent/archived records as unused IDs. Constructor, token transfer auth, exact ledger-time units, wallet, asset ID, event syntax and JS signatures remain to be verified against installed SDK and official examples. No asset availability, wallet integration, SDK compilation or licenses have been validated. No implication of security approval.

## Initial proposed recovery

Restore DNS/network access to crates.io and the Cargo registry, or supply a verified local Cargo registry/cache and compatible Stellar CLI 30.0.1. Re-run the failed command, install/verify the CLI and pinned dependencies, and complete remaining technical preflight before implementation. Do not use mainnet or real funds. The preflight's competitor coverage is incomplete; see RESEARCH.md.

## Follow-up — 2026-12-26 14:55 UTC

The earlier conclusion that Rust dependencies were unavailable was too broad: `https://index.crates.io/config.json` and `https://static.crates.io/crates/soroban-sdk/soroban-sdk-30.0.0.crate` returned HTTP 200, despite DNS failure for the separate `crates.io` search/API hostname. A temporary project pinned to `soroban-sdk = "=30.0.0"` succeeded with `cargo check --offline` (37.54 seconds); that verifies this dependency set, not the complete project. `cargo install stellar-cli --version 30.0.1 --locked --root /tmp/fulfill-tools` successfully downloaded the package and dependencies and is compiling; final installation is pending. Cargo warned that chacha20 0.10.1 and pin-project-lite 0.2.16 in the CLI lockfile are yanked; investigate before relying on that binary. The earlier blocker is not proven to prevent builds.

Official documentation says [contract ledger timestamps are whole seconds](https://developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/ledgers), even on protocol 30. The [authorization guide](https://developers.stellar.org/docs/learn/fundamentals/contract-development/authorization) describes caller `require_auth` and subcall authorization. [Cross-contract guidance](https://developers.stellar.org/docs/learn/fundamentals/contract-development/contract-interactions/cross-contract) describes deployment-only `__constructor` and direct contract caller authorization. [Persistent storage guidance](https://developers.stellar.org/docs/build/guides/storage/choosing-the-right-storage) says archived persistent entries are restored before contract execution or the transaction fails; simulation typically populates the restore list. This supports persistent order and delivery keys, but restoration, replay, fee handling and the actual client path still require tests. Never silently treat a failed restore as an absent entry.

[Stellar's testnet asset reference](https://developers.stellar.org/docs/build/agentic-payments/x402) identifies testnet USDC issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` and SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. It is a candidate; account funding, trustlines, actual token availability and transfer have not been tested. [SAC documentation](https://developers.stellar.org/docs/tokens/stellar-asset-contract) explains issued-asset account balances use trustlines and contract balances use contract data. No asset movement performed.

## Follow-up — CLI and frontend package verification

- Official [CLI v30.0.1 release](https://github.com/stellar/stellar-cli/releases/tag/v30.0.1): downloaded the macOS arm64 archive, verified its SHA-256 `53e126c7be4ec096809a44cececdc7dee5131f261f3c8b85bdafb98053556d55` against GitHub release metadata, installed to `~/.local/bin/stellar`, and `stellar --version` returned 30.0.1. The source installation was intentionally interrupted after the verified official binary succeeded; the previous Cargo warnings applied to that source build, not a vulnerability determination about the release binary.
- `npm install` in a temporary directory succeeded for `@stellar/stellar-sdk@17.4.0` and `@stellar/varial-sdk@7.0.0` (both packages declare Apache-2.0). Installed Varial declarations expose `requestAccess`, `getNetworkDetails`, and `signTransaction` with network passphrase and address; an actual wallet session has not been tested. The older Freighter API package warns it is deprecated.
- Horizon asset lookup returned the documented USDC test issuer and SAC ID. The first request timed out; retry succeeded. Horizon root returned 200; Friendbot root returned 400 without an address (endpoint reachable, funding not tested). A source of transferable testnet USDC for newly created test accounts remains unverified. If the faucet is unavailable, issue an explicitly named test-only SAC using locally generated dedicated test accounts as specified by BUILD.md; record issuer, asset ID and all transactions.
- SDK test mode starts with auth checks failing; use explicit auth fixtures and unmocked negative tests. Local mock tests are not a substitute for signed network transactions. See [test environment](https://developers.stellar.org/docs/build/guides/testing/test-environment).

Preflight no longer establishes a missing build dependency. Remaining validation is part of implementation and the release gate: wallet signing, asset funding, deployment, restoration behavior, event limits and complete dependency licenses. The official event countdown, eligibility, and exhaustive competitive equivalence remain unconfirmed; no equivalent quantity-conserving contract was established in the reviewed sources. No uniqueness claim is made.

Implementation started after the above tool checks. `cargo check -p fulfill-contract` passed with SDK 30.0.0, and `cargo test -p fulfill-contract --locked` passed 5 tests after correcting a test-client return type. These are initial local tests only, not the complete required test plan, nor signed network authorization, archival, deployment or UI evidence.

## Replay fallback — 2026-12-26

Delivery records use persistent storage and can archive while an order remains open, so passive TTL renewal cannot guarantee that every replay key remains live for the entire acceptance window. Following BUILD.md's prescribed fallback, each order now stores a monotonically increasing `next_sequence`; an acceptance must supply exactly that number and increments it atomically. Clients retain the same sequence and delivery ID for an uncertain intent, and must refresh before creating a later intent. A repeated old sequence is rejected; reusing a delivery ID with a current sequence still checks the persistent delivery key and is rejected if previously used. An archived persistent entry must be restored before execution or the host rejects the transaction. This fallback does not claim automatic restoration has been verified on the public network, and an unavailable archive/restore path can block progress. A test host advancing beyond TTL still returned `DeliveryExists`; this is not an on-network archival/restore test. The updated interface was subsequently deployed and demonstrated; see [EVIDENCE.md](EVIDENCE.md). Earlier deployment evidence remains historical.

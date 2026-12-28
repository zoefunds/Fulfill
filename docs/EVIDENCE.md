# Current testnet evidence

Updated December 27, 2026. Category: **B2B payments and procurement reconciliation**. Confirmed transactions below were signed with dedicated operator-controlled test identities. Fictional batch declarations do not establish physical delivery, independent customer use or business demand. No real funds were used.

## Deployed contracts

| Component | Stellar testnet address |
| --- | --- |
| Existing buyer-controlled settlement | `CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL` |
| Shared delivery ledger | `CBYJMOLQV4YLSP5T466ACEFNQLHF7CTS6RB6PS4HG3M4LIUMVOTLUAJH` |
| Circle testnet USDC SAC | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |

The companion's [deployment](https://stellar.expert/explorer/testnet/tx/e28f945fcaeb729c4b90bf1a81ece4d787d9f5c6e5c17fb4795469985c5d0d64) binds the existing core address. Wasm hash `a3f3c4b61036e9c084b93ed246a0149edce6c0b88cce5147a4660402d5e9123a`. The deployed buyer-only core was not upgraded or replaced. Unused experimental extension source and its tests were removed; the existing deployed buyer-only interface remains supported.

## Shared shipment and incremental payment

Order `f02e1925186f696cb4db97bac2b5186a38614bf429284f1e5a7af77c0be1d0e3`: 100 units at 0.01 USDC, total 1 testnet USDC. Buyer `GBA5ZPQYNQYVJS7D56MCRZJKMAUXLSGXO2MZMEZNHWWEZWQYGRHH5R3I`; supplier `GDHHWNMKHZJOXFUHYK3LWWG5LG4WZUZE4IBNGMJOCOEUK4IDRL2M24VU`. Expiry Unix `1798452711`. Both identities are controlled by the test operator.

| Step | Confirmed transaction | Observed result |
| --- | --- | --- |
| Fund | [c35755dd](https://stellar.expert/explorer/testnet/tx/c35755dd241473e1b7a593c7b2e33a0c21dac07a3c3b13543f5879f0e983e22a) | 1 USDC deposited; 100 units open |
| Supplier batch | [2f871c64](https://stellar.expert/explorer/testnet/tx/2f871c6418e2145599855c555cc89df411a6c6b533536c466f865be3f4d939f6) | Revision 1: 100 fictional cartons, initially awaiting |
| Buyer reconciliation | [d6556fad](https://stellar.expert/explorer/testnet/tx/d6556fad5b8c7cb6bf86466c7eb88a4453a384821e5bd9961ab134b942c16bf9) | Revision 2: 70 usable, 10 damaged, 5 missing, 15 awaiting; no payout |
| Buyer payment | [29a0c4f1](https://stellar.expert/explorer/testnet/tx/29a0c4f167edf6223ce6a1fb808b5192781e957697efe46c5e05e216f4ac0635) | Revision 3: 70 paid, 0.70 USDC transferred to supplier; 0.30 remains |
| Supplier response | [223a864b](https://stellar.expert/explorer/testnet/tx/223a864b627946855d7df0257ce91e451ba96d81c23cb1a51bc4d5db933d2149) | Revision 4: replacement proposed; no payout or classification change |
| Buyer resolution | [7773c29d](https://stellar.expert/explorer/testnet/tx/7773c29d5f6dea777632759232abd9d5415ba00337ca370e41a08f28eddc53a2) | Revision 5: 80 usable, 0 damaged, 5 missing, 15 awaiting; paid still 70 |
| Incremental payment | [fb7a7061](https://stellar.expert/explorer/testnet/tx/fb7a70618a45bc126b2b0c01656199ab22312962348ecbbd2f81ece54f1aacd7) | Revision 6: only 10 more units paid, 0.10 USDC transfer |

The first payment's core delivery ID is `176180178344e9eb7dcec08898860c624ab281fdee93ae450129b28ee5d7e95c`; the second is `7b6c8c29c508c6d1f32d9d857139b115509d9e2e878e76886e6cc3fe34c4809d`. Repeating the first revision/sequence with `--send=no` failed simulation with companion error 3 (Stale); no duplicate transaction was submitted.

`node web/scripts/verify.mjs f02e1925186f696cb4db97bac2b5186a38614bf429284f1e5a7af77c0be1d0e3` independently read 80 accepted, 8,000,000 atomic USDC released, 2,000,000 remaining, sequence 2 and Open. The reported core token balance was 32,000,000 atomic units including other orders; this verifier checks one order's arithmetic, not aggregate liabilities. These are observations at the recorded read, not perpetual balances.

## Earlier core USDC evidence retained

The original USDC order `4ee3cdd73b90a653f5a8cd313eae9574a1f93b3f0723e0c5b63a280d91479697` was [funded with 10 USDC](https://stellar.expert/explorer/testnet/tx/0691c1c77a5b856feed0c5b49a420de538c8ce2faa501ed652b105e2394e62db) and [paid seven units / 7 USDC](https://stellar.expert/explorer/testnet/tx/3ae34338f44fe0c72647869a754163a7bf48ac857430560656faba02177b6bca). A separate order `3dcbbabf2f7cdb5c11d7ca156e66b852256bdc37689e7c7584ef73d74c06330e` [refunded 2 USDC after expiry](https://stellar.expert/explorer/testnet/tx/392d773592ddee640710dfd40683a42b7e8ff66bbb650611e3ef72c5e71d76cc).

The original 100 × 10 / 70-unit 700-and-300 proof used an earlier locally issued test asset, not Circle USDC. Its original IDs, race test, TTL observations and fresh-checkout logs are preserved in [EVIDENCE-history.md](EVIDENCE-history.md) and [EVIDENCE-v1.md](EVIDENCE-v1.md). Do not present historical asset totals as current USDC totals.

## Validation for the delivery-ledger change

- `cargo test --workspace --locked`: 21 passed (14 core, 7 companion). Explicit authorization, quantity conservation, paid-unit floor, stale revision, duplicate payment, allocation, supplier response, expiry and token-transfer rollback are covered locally.
- `npm test --prefix web`: 74 passed, three opt-in live tests skipped.
- `npm run build --prefix web`: passed TypeScript and Vite; existing large-bundle warning remains.
- Opt-in `src/live-ledger.test.tsx`: passed after normalizing legacy generated Buffer argument annotations to the current SDK's Uint8Array. Initial jsdom integration failed on the cross-realm Buffer representation; the browser had loaded the same deployed data successfully. This test is read-only, not wallet signing.
- Real Chrome inspection: desktop and 390px mobile page rendered actual records, navigation, batch cards, revision disclosure and statement controls. Mobile document width was 390px. Console errors observed were attributable to installed extensions; no exhaustive all-route console claim is made.
- User previously reported Varial reconnection after reload. The attempted new-trustline browser test used an account that already had a trustline, so that signature flow remains unverified. New batch/reconciliation/payment browser-extension signing remains distinct from successful CLI signatures and mocked UI tests.

See [AUDIT.md](AUDIT.md) for remaining verification gaps. Testnet can reset; neither local tests nor confirmed testnet payments establish production readiness.

## Frontend release verification

Application commit `bbd7417` was pushed to `origin/main` and deployed as Vercel deployment `dpl_FrXzCk6oHKWV8qi2L4aFQpPckuj7`, aliased to https://fulfill-topaz.vercel.app. The production delivery page displayed the confirmed 80 paid units, 0.80 USDC released and 0.20 remaining. The browser restored the connected wallet for a read-only observer view. A CSV download event was observed; its saved file contents were not independently inspected.

A subsequent HTTP check returned 200 for the homepage. Served asset `/assets/main-BEecFo19.js` contains the current B2B positioning and delivery routes and no removed provider reference. Root `git grep` found no removed provider references. `vercel env ls production`, run from `web`, reported no environment variables, confirming removal of the retired worker status setting. Browser access was unavailable for that final follow-up; these checks are not an additional rendered-page audit.

Final follow-up: `VITE_FULFILL_LIVE_TEST=1 npm test -- --run src/live-profile.test.tsx src/live-ledger.test.tsx` from `web` passed both tests against testnet (2 files, 2 tests). These verify account/order discovery and shared-ledger reads, not browser wallet signatures.

Follow-up settlement audit: `cargo test --workspace --locked` passed 23 tests (16 core, 7 companion) after adding unauthorized-funding and failed-refund rollback/retry coverage. No deployed contract logic changed. The native sequence-advance replay test does not exercise public-network archival or restoration; its name and comment now state that scope.

## Clean checkout and hero layout follow-up

A separate clone of commit `29093e7` in `/tmp/fulfill-release-check.0s6WxT/repo` installed dependencies with `npm ci` run from its `web` directory (201 packages, zero audit vulnerabilities), built successfully and passed 74 frontend tests with three opt-in network tests skipped. Node 26.0.0 and npm 11.12.1 were used. The first attempt using an absolute `npm ci --prefix` from the original repository failed with “Missing: web@0.1.0 from lock file”; running inside the cloned web directory succeeded without changing the lockfile. This verifies the directory-based command and does not establish why that npm prefix invocation failed.

User screenshot exposed overlapping homepage decorations. Commit `abea088` reserves a normal-flow decoration area (365px desktop, 225px mobile), allows the product badge to wrap and moves the footer caption into normal flow. TypeScript/Vite build passed. Browser access is currently unavailable, so rendered visual verification of this fix remains pending.

Hero fix deployment `dpl_2v8DXVMZer8SZM3b78BsVUZb27u8` returned READY and was aliased to the live site. HTTP verification confirms the homepage references the corrected `main-1TjFwOxj.css` asset.

The clean checkout of `29093e7` also passed all 23 Rust workspace tests (16 core, 7 companion), compiling into its own fresh target directory. Current contract builds passed with Stellar CLI 30.0.1 and Rust 1.95.0. The companion Wasm hash remains `a3f3c4b61036e9c084b93ed246a0149edce6c0b88cce5147a4660402d5e9123a`; the rebuilt core hash is `349a6f93880a6874e763a8035cd1eba41994769d9cb094f999478c2d3d464153`. These are local build results, not new deployments.

## Settlement v2 development evidence

After the owner approved an agreed arbitrator and an explicitly agreed fallback split, a separate `fulfill-settlement-v2` package was implemented. `cargo test --workspace --locked` passed 33 tests: 16 legacy core, 7 companion and 10 v2. V2 tests use explicit SDK authorization mocks and cover supplier agreement, partial payment/arbitration, inspection and acceptance boundaries, fallback rounding, counterparty-only refund approval, stale proposals, unshipped-only refund and two-transfer rollback. These are local tests, not new confirmed transactions or a security audit.

`stellar contract build --package fulfill-settlement-v2 --locked` succeeded: optimized Wasm 17,486 bytes, hash `ae4df4b7fbbf97f352e6c9c83f009f8ddbb6862acdddfb3bd95c7db68a6be3a4`. This initial version is not deployed or frontend-connected. Existing funded contracts were not changed. Additional input, accounting-sequence, event, wallet and real-network checks remain before rollout.

The MIT notice frontend release completed as Vercel deployment `dpl_48EqhGfnFAjT5jXZyX58JLv6FNtk` and was aliased to the live site. This deployment did not include settlement v2.

V2 follow-up: 12 v2 tests passed after adding invalid-term/overflow/no-auth checks and a multi-batch payment/refund/resolution sequence. Existing contract code was unchanged. Frontend TypeScript/Vite build passed with the generated v2 bindings and explicit-config adapter. Initial testnet v2 upload transaction: `ea2c9bb689a72f220c8b759598108e637751bad069e723336b5130d7125d420a`; deployment: `821423a89debc82ef57bfafad5b846674116c33be052fdaa7a22f0e7e5fcef0f`; address: `CCI7L564F5A4KDCVGCHCAXPQHJGHS5UBJ2FZYNDOZEXSGVZDB4THM4XB`. CLI returned Deployed. No v2 purchase, payout or refund has yet been confirmed; the main frontend remains on v1.

A read-only CLI invocation of v2 `token` with `--send=no` returned `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`, matching the configured Circle testnet USDC SAC.

Checklist extension: all 15 v2 local tests passed, including 80 usable/20 damaged then replacement confirmation, fixed IDs and history, paid-unit regression rejection, partial replacement during dispute and original-deadline fallback. Shared test assertions check category conservation and replacement bounds. Checklist Wasm built successfully with hash `489535197ab60ea9e7d221e718298bfc4674ae1b6a700345b404c7b579d1647c`. Updated bindings and reusable forms compile; routes and a matching deployment are not yet integrated. These are local results, not confirmed payment evidence.


## Checklist v2 integration and typography release, December 27

Schema-2 testnet address: `CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT`. Wasm `489535197ab60ea9e7d221e718298bfc4674ae1b6a700345b404c7b579d1647c`. Upload transaction `f7d6da30d2886625a3e309f13baa56bd85291a7c5428d7335e0a1c09c4abf8cb`; deployment transaction `0b2a5840a298620b71996ea08339765e29706637ef63d6478ebad6b75ae97e61`. This supersedes the earlier incompatible integration address for new checklist orders, without changing legacy orders.

A real testnet test used dedicated operator-controlled accounts and fictional goods: 100 units at 0.001 USDC, 0.10 USDC deposited. Order `3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011`. Confirmed CLI results:

| Step | Transaction |
| --- | --- |
| create | [b26b259249de643e40755d14211d42b13b9516de7ebe7520c7e8ceca4ab4bcc0](https://stellar.expert/explorer/testnet/tx/b26b259249de643e40755d14211d42b13b9516de7ebe7520c7e8ceca4ab4bcc0) |
| agree | [e7abb167ce7dd8326cc419b295a86333d3f0c47fc86a5f59b46837c6a3bd8ae7](https://stellar.expert/explorer/testnet/tx/e7abb167ce7dd8326cc419b295a86333d3f0c47fc86a5f59b46837c6a3bd8ae7) |
| deliver | [2b4669e0c5591e6bfa4cbe7d6fa0fe584dc2ae6854fa332e19a154f5856e066c](https://stellar.expert/explorer/testnet/tx/2b4669e0c5591e6bfa4cbe7d6fa0fe584dc2ae6854fa332e19a154f5856e066c) |
| report | [f074f1e9b31dcaab3c8b517d9d3fe858034a3ea5081059471ee34957ec82bc35](https://stellar.expert/explorer/testnet/tx/f074f1e9b31dcaab3c8b517d9d3fe858034a3ea5081059471ee34957ec82bc35) |
| replace | [314553221cf6fa57b67c1a54e87242c3fba0f73aa76320ee651e5b9c9969d658](https://stellar.expert/explorer/testnet/tx/314553221cf6fa57b67c1a54e87242c3fba0f73aa76320ee651e5b9c9969d658) |
| confirm_replacement | [0791e31410777b54efeb79f9ec82e93d28cbab987b42fe57952003199dba440d](https://stellar.expert/explorer/testnet/tx/0791e31410777b54efeb79f9ec82e93d28cbab987b42fe57952003199dba440d) |

The receipt reported 80 usable and 20 damaged, paying 0.08 USDC. Replacement confirmation paid the remaining 0.02. The same delivery ID was preserved; the final batch has paid=100, pending=0, damaged=0. These are confirmed CLI transactions, not browser-wallet tests. The frontend's opt-in live integration test read this order successfully after fixing an SDK empty-error-message issue for missing refund proposals.

Frontend validation: 83 tests passed, 4 opt-in tests skipped in the standard run. The dedicated live agreement read test passed separately. TypeScript and Vite build passed, with the existing large-bundle warning. Browser review covered desktop homepage/agreement and 390px mobile agreement, creation, profile, faucet, legacy creation and demo; no wallet actions were signed in that browser review. Typography was reduced globally while preserving existing colours, cards, borders and navigation. Remaining v2 refund/dispute network checks, v2 profile discovery, wallet signing and archival restoration must not be reported as complete.


UI/integration release `2313e45` pushed to the private repository. Vercel deployment `dpl_6ftiuz5ru7AC7d4wSbrrfd31uuUH` returned READY and aliased `https://fulfill-topaz.vercel.app`. Live homepage, agreement creation, faucet and profile returned HTTP 200. The deployed delivery notice was checked in Chrome: foreground rgb(38,62,121), background rgb(237,241,255), static layout. Local browser checks also covered the legacy settlement/ledger at tablet width. Browser logs included injected wallet-extension/provider errors, so a globally clean console is not claimed. Final read-only CLI order check returned deposited=1000000, released=1000000, refunded=0, revision=5 for the checklist test order, consistent with zero remaining liability for that order.


## Single current workflow release

Removed the obsolete buyer-controlled creation component and its three screen-specific tests; replaced coverage with three current-form review/validation tests. Added three current-profile role/read tests. Standard frontend run: 86 passed, 4 opt-in tests skipped. Separate real-network `live-agreement` and `live-profile` tests both passed. The profile checked the confirmed schema-2 order, not a legacy substitute. Browser review confirmed the old `/agreements/new` URL redirects to `/orders/new`, the current order route reads the completed checklist order, and the six-step demo displays the current confirmed transactions. TypeScript/Vite build passed with the existing bundle-size warning. No new fund-moving transactions were sent during this routing cleanup.


Consolidated workflow deployment: `dpl_5CSX8Mt2oPkcdJ3GQPqNnQSFW9eY`, commit `30cc336`, READY and aliased to the live site. A subsequent full `cargo test --workspace --locked` run passed all 38 tests: 16 core, 7 companion and 15 current settlement tests. These are native tests. Export documentation was corrected to describe current-state JSON, with revision history separately available in the UI.

Final copy correction deployed from `c812bcd` as `dpl_8vUhUpFrdk9xprCJAxEagzaeBP5C` (READY, production alias). This clarifies that JSON statements contain current deliveries and totals, while history is viewed separately.


## Current-contract refund and resolution verification

Three dedicated-account, fictional-goods cases completed on Stellar testnet using the deployed schema-2 contract. The CLI returned confirmed transaction hashes, followed by authoritative order, batch and USDC balance reads. These were CLI-signed tests, not browser-wallet tests. A separate Stellar JS SDK RPC lookup returned SUCCESS for all 14 transaction hashes; their ledger numbers are recorded. Public inputs, all 14 transaction hashes and before/after balances are retained in [the resolution evidence JSON](evidence/settlement-v2-resolution.json). Atomic amounts use seven decimal places.

| Case | Deposit | Supplier received | Buyer refunded | Final transaction |
| --- | --- | --- | --- | --- |
| Mutual early refund, buyer proposes and supplier approves | 0.0100000 USDC | 0 | 0.0100000 USDC | [10d5ee47](https://stellar.expert/explorer/testnet/tx/10d5ee47b84c565c388be82d676a80505b41b62a4bcb3cae012c8cdc8fc0a679) |
| Agreed arbitrator awards 60% of disputed funds | 0.0100000 USDC | 0.0060000 USDC | 0.0040000 USDC | [c4fcffbe](https://stellar.expert/explorer/testnet/tx/c4fcffbe79cd8a69400173db9b872400e23add97b676c1d180951f6edff42ceb) |
| Buyer invokes agreed 25% fallback after resolution deadline | 0.0030003 USDC | 0.0007500 USDC | 0.0022503 USDC | [f2d94d13](https://stellar.expert/explorer/testnet/tx/f2d94d13063f1b0d7350d121fed59704436234cde8e4a04a2416ad18b4d807bf) |

For each case, deposited equaled released plus refunded, buyer balance decreased by exactly the supplier payout, supplier balance increased by that payout, and the contract token balance returned to zero. The fallback rounded the supplier share down to atomic units and assigned the remainder to the buyer. Its short inspection period elapsed before the dispute transaction, so the contract recorded the timeout reason (5), rather than the submitted reason (1); this is an actual deadline-path observation.

The initial ledger-time query using Python urllib returned HTTP 403 before any order was created. Replacing that read with the installed Stellar JS SDK succeeded. No uncertain financial operation was retried. This completes these three network examples, not the outstanding browser-signing, archival/restoration or comprehensive audit requirements.


## Snapshot export and wallet-switch correction

Current order pages now offer JSON and CSV snapshots with exact atomic amounts, immutable terms, all currently loaded deliveries, observed ledger time and export time. CSV uses record/field/value rows and escapes spreadsheet formulas in public text. The labels explicitly say snapshot; immutable revision history remains separately paginated and is not included. Switching the connected buyer clears the creation total and reviewed action along with the form fields. Recovery lookup wording now identifies the earlier settlement contract accurately.

Validation: 90 frontend tests passed, 4 opt-in skipped. New tests exercise integer precision beyond JavaScript safe-number range, CSV formula/quote/newline handling, orders without shipments and wallet-switch review/total reset. TypeScript/Vite build passed with the existing large-bundle warning. Browser inspection was attempted but the browser tool returned “Local browser access is unavailable for this chat”; no new visual or browser-download verification is claimed. No contract logic or settlement authority changed.

Export release `fce8c91` deployed as `dpl_8Ctms8cRmVmWvMh6x2oyNZvLZAW5`, READY and aliased to https://fulfill-topaz.vercel.app. Production order route returned HTTP 200; served asset main-Bgf2pslm.js contains both snapshot controls and no old “Download full statement” label. This is HTTP/asset verification, not a rendered download test.


## Bounded multi-delivery sequence audit

`cargo test --workspace --locked` passed 40 tests: 16 original core, 7 recovery companion and 17 current settlement. Added a deterministic 12-case sequence test, each with two deliveries, varied usable/damaged/missing quantities, partial replacement confirmation, alternating refund proposers, stale-confirmation rejection and final full reconciliation. At each transition the checks conserve categories, reconcile all three token balances, preserve fixed IDs/deadlines and prevent replayed confirmation from changing state. This is bounded native sequence coverage, not exhaustive fuzzing.

A separate native test revokes supplier token authorization before receipt payment and verifies the failed payment preserves the order, batch, history and balances. The first test compilation failed because an equality assertion required traits absent from BatchRevision; the assertion was corrected to match the expected Missing error without changing production types. Both the focused 17-test run and full 40-test workspace run then passed. No production contract logic, deployed Wasm or frontend changed in this audit step. Browser signing and public-network archival/restoration remain unverified.


## Direct-ledger accounting and TTL inspection

Added `node web/scripts/verify-order.mjs <order-id>`, a read-only testnet verifier using installed JS SDK 17.4.0. It independently reads order/batch ledger entries and reconciles category conservation, replacement bounds, unique delivery IDs, resolution awards, unshipped refunds and total deposited/released/refunded/held amounts. It rejects revision changes during a multi-request read. No simulation, signature or transaction is used.

The completed checklist example verified deposited=1000000, released=1000000, refunded=0, held=0 atomic USDC. Observed ledger 6476342: order live-until 6593378 and batch live-until 6593386. These observed TTL values are not a retention guarantee or evidence of restoration. The three recorded refund/resolution orders also verified against their recorded amounts. Invalid input and an absent all-zero order ID both failed without a success report.

Initial execution failed on old-style XDR accessors; inspection of the installed SDK declarations showed enum and struct properties, and the script was corrected before successful reads. Installed SDK `assembled_transaction.js` shows that `restore: true` may call `restoreFootprint` and `signAndSend` while simulating. That option remains disabled; a fully tracked restoration flow and real archival/replay test remain outstanding. This verifier checks one live order, not aggregate contract solvency or every historical revision.


## Current clean-checkout reproduction

Cloned commit `900ce35` with `git clone --no-hardlinks` into `/tmp/fulfill-current-release.ayfWTE/repo`. From its `web` directory, `npm ci` installed 201 packages and reported zero audit vulnerabilities; `npm test` passed 90 tests with 4 opt-in skips; `npm run build` passed TypeScript and Vite with the existing large-bundle warning. `cargo test --workspace --locked` built into the clone's fresh target directory and passed all 40 tests (16 core, 7 companion, 17 current settlement). Existing machine toolchains and Cargo download cache were used; this is not a clean operating-system installation.

Added ARCHITECTURE.md describing the actual current modules, routes, signing boundaries and storage limits. Added BROWSER-TEST.md with a 0.10-USDC, 10-unit receipt/replacement test plan after the owner requested step-by-step instructions. Those manual steps are pending, not recorded as successful transactions.


## Production snapshot download verification

The browser-tab connector remained unavailable, but native Chrome controls allowed a limited production check. The current completed order page rendered 0.10 USDC released and zero held, with JSON and CSV snapshot buttons. Chrome reported both downloads complete (JSON 1,727 bytes, CSV 1,955 bytes). The actual downloaded files were located in the browser's configured download folder and parsed: all 43 CSV field records were readable, and JSON/CSV agreed on released atomic amount 1000000, the fixed delivery ID and 100 paid units; JSON showed zero damaged units. This verifies real button-to-file downloads, beyond unit or asset checks.

The active browser tab subsequently changed, so further native interaction stopped. No wallet signature or new transaction was performed. The history-expansion attempt did not yield verified rendered revision rows and is not counted as a new history check.


## Release consistency follow-up

Regenerated frontend third-party notices with the documented script; the tracked notice file did not change. The current lockfile still has 55 production/shared entries (48 MIT, 3 Apache-2.0, 2 BSD-3-Clause, 2 ISC) and 196 development entries. This confirms inventory consistency, not legal clearance of every redistribution obligation. README and DEMO now correctly distinguish the confirmed refund/resolution cases from pending browser-signing and archival checks.

Read-only `node web/scripts/ttl.mjs` checked the earlier recorded core order at ledger 6476414. Order and delivery entries remained live through ledgers 6578983 and 6578986; instance through 6578941, code through 6957595. Because none were archived, no restoration was submitted or represented as a successful archival test. These values are observations, not a promise that future access will renew TTL.

## December 28: production wallet lifecycle and recovery audit

Native Chrome access unblocked the buyer wallet check. Production Varial signed creation, the receipt checklist and replacement confirmation for fictional order `910d9321794b286e034161439b0e8407ad668928d4421526c3535051b10f3cb6`. Ten units at 0.001 USDC funded 0.01 USDC. Eight usable/two damaged paid 0.008; two confirmed replacements paid 0.002. The production page rendered Settlement complete, 10 paid, zero damaged and zero held. The fixed delivery ID and both deadlines remained unchanged. Supplier agreement, shipment and replacement declaration used the dedicated CLI signer. All six transactions were independently queried as SUCCESS; exact hashes, ledgers and final direct-ledger accounting are in evidence/browser-wallet-settlement.json. No claim that supplier or arbitrator extension signing was tested.

The audit found that SDK 17's transaction signer does not automatically bind its `publicKey` option to the wallet's requested address. All current, legacy and companion clients now use a shared guarded signer that compares the prepared source, selected testnet wallet, returned signer and unchanged transaction hash. The USDC trustline uses the same guard. Tests cover account switching, mismatched signer, unchanged envelope and forwarding only documented wallet-signing options. Transaction submission remains in the existing serialized pending-hash workflow. The browser lifecycle above predates this guard change; the change has regression/build coverage, not a second funded browser lifecycle claim.

The read-only recovery planner emits the correct ScVal storage keys and separately reviewed unsigned CLI commands for current/legacy orders, selected deliveries/history, instance and discovered code. The actual current order command built with CLI 30.0.1; decoding showed one restoreFootprint operation and no signatures. RPC simulation succeeded at ledger 6480802 with minimum resource fee 5844 stroops. The record was live and nothing was submitted. This is not archival recovery proof. ARCHIVAL-RECOVERY.md describes the exact scope, procedure and remaining archive/restore/replay gate.

Release validation: 96 frontend/tooling tests passed, 4 opt-in skipped; all 40 Rust workspace tests passed; TypeScript/Vite build passed. `npm audit --omit=dev` reported zero vulnerabilities. The existing 1.07 MB bundle warning remains. Initial new-test runs exposed an unsupported Uint8Array `.equals` call and an incompatible Node test-runner import; both were corrected before the final passing run. No contract code or financial authority changed. Repository visibility remains PRIVATE.


## December 28: guarded release and supplier browser follow-up

Commit ecd95a1 pushed to private GitHub main and deployed as dpl_HrTGqpyFxaJUNKPZ3u48zZw6nQvW, READY, alias https://fulfill-topaz.vercel.app. HTTP smoke checks returned 200 for home, creation, profile, faucet, demo, recovery and current order detail; the served main-nITHXKJs.js contained the new account-switch guard. These route checks alone are not visual checks.

A second fictional order, `1ba173a394564257a79e8eba76f9d77b609f0ac82b67b4db4372715448ef644f`, funded 2 units × 0.001 USDC. The supplier used the actual production Varial flow for agreement, shipment and a one-unit replacement declaration on the guarded release. The buyer used its dedicated CLI key for funding, a 1-usable/1-damaged report and replacement confirmation. All six hashes were independently checked SUCCESS; final direct-ledger verification and the rendered production page show 2 paid, zero damaged and zero held, with unchanged IDs/deadlines. Evidence: evidence/supplier-browser-settlement.json. Browser interaction paused when another Chrome window became active and resumed after the owner confirmed availability. No mainnet or real-value payment occurred.

The full UI audit found missing participant/ID copy controls and truncated sub-hour duration labels. Added shared copy feedback/failure handling, exact day/hour/minute/second formatting, a deposited-total card alongside held/released/refunded, and a confirmed-transaction explorer link. The root command `npm run dev --prefix web -- --port 5174` started Vite successfully. Updated suite: 97 tests passed, 4 opt-in skipped; build passed with the existing bundle-size warning. Contract code is unchanged from the 40-test passing run.

Desktop browser review confirmed the deposited/held/released/refunded totals, working order-ID copy feedback and all four shipment/receipt/replacement revisions. A 360px responsive preview showed wrapped participant addresses and usable copy controls; it exposed a missing space before “after inspection”, now corrected. Browser console inspection showed multiple installed-extension/provider conflicts; this is not a clean-console claim. No extension settings were changed.

Release f102155 was committed and pushed to private GitHub main, then deployed to Vercel production as dpl_XvqfVP923hhLdGJmXhbcVJeBchVx (READY), aliased to https://fulfill-topaz.vercel.app. Post-deploy HTTP checks returned 200 with current main-CaDjwH3q.js on home, new order, profile, faucet, recovery and the completed supplier-test order. The published bundle contains the copy controls. Final validation: 97 tests passed, 4 opt-in skipped; TypeScript/Vite build passed. Public archival restoration and remaining refund/dispute/arbitrator browser checks are still outstanding.

## Deadline display audit follow-up

The current order and delivery detail views previously showed UTC only. Added a shared deadline display showing the viewer’s local date/time with timezone and the same UTC timestamp for acceptance, shipment, inspection and resolution deadlines. Machine-readable time elements preserve the absolute instant; out-of-range timestamps display their raw Unix seconds instead of crashing. This changes presentation only, not contract deadlines or authority. Standard suite: 97 passed, 4 opt-in skipped. TypeScript/Vite build passed with the existing bundle warning. Corrected a stale SECURITY.md sentence to reference the confirmed guarded supplier browser test.

Deadline release 7761a71 pushed and deployed READY as dpl_4rd97V9WjDJ1pAysf6tWpxm6GD8v, production alias verified serving main-D6rXDoun.js with the new deadline component. This is asset verification, not a new rendered-browser check. A fresh read-only TTL check at ledger 6481047 found the earlier order still live through 6578983 (97,936 ledgers remaining), its delivery through 6578986 and instance through 6578941. No archival or restoration transaction was claimed or submitted.

## Refund and dispute review audit

Added four component regression cases: counterparty approval with explicit consent and exact revision/amount; proposer self-approval and stale-proposal exclusion; removal of an already reviewed refund after revision refresh; and an arbitrator review crossing into fallback at the exact refreshed resolution deadline. The last case exposed a review-state lifecycle gap: the same Action component could retain a discretionary split review after its visible action changed to fallback. Dispute/resolution forms now remount when their deadline phase changes, clearing the review and consent. Expected-revision contract guards remain unchanged. Tests use mocked reads/signing and fictional state; they are not new network or browser-wallet evidence. Standard suite: 101 passed, 4 opt-in skipped. TypeScript/Vite build passed; existing bundle warning remains.

Review-state release 74a6424 pushed to private main and deployed READY as dpl_WyLyTfD8TaUcopC1gwDx2FK2mNK4. Production order route returned 200 and serves main-BPM_3GKt.js. No new wallet or contract transactions were submitted in this regression-test pass.

## Live refund allocation-label correction

Prepared a dedicated 0.001-USDC unshipped refund case, order b7a6e3b631a7726e747300cc52099abd38fb89037d9329b3164ddfe5b8965344. Funding and buyer proposal are independently RPC-confirmed SUCCESS (evidence/browser-refund-settlement.json). The supplier browser view exposed an SDK Option decoding mismatch: absent batch is null, while the display checked undefined and incorrectly labeled it delivery 1. Corrected null/undefined handling and made the approval review distinguish unshipped funds from delivery refunds. The component test now uses the observed null representation. 101 tests passed, 4 skipped; build passed. Approval is pending at this record, not claimed complete.

Refund correction a98d0b8 deployed READY as dpl_5t8tygw9dPCL4WnQRFD4hzqbGi6c. The production browser then displayed the corrected unshipped allocation and exact 0.001-USDC review. Supplier Varial signed approval 37fe6ee8156d23e32de141266eeb3b3aafd47925e2e77d25f2a20da7a76ec8e0, independently RPC-confirmed SUCCESS at ledger 6482878. Buyer USDC rose from 23.7902500 to 23.7912500; supplier stayed 33.4920000. Direct ledger verification returned deposited=10000, refunded=10000, released=0, held=0 atomic units. The page rendered Settlement complete, zero held, 0.001 refunded and the confirmed explorer link. All three transaction hashes and final state are in evidence/browser-refund-settlement.json. Funding and proposal used CLI, approval used the actual supplier browser wallet. Dispute/arbitrator and genuine archival checks remain open.

## Confirmed arbitrator browser settlement

Fictional order 114087617dca5e55171b68fd4233128d884078e12d9d74cc404bd388cc97cbec deposited 0.001 testnet USDC. Dedicated CLI buyer/supplier signed creation, agreement, shipment and dispute. The named arbitrator reviewed a 60% supplier split on production and signed through Varial Test Net. Transaction fc7e3b95f9f500ceb9fe820100e1f56381bd78b106ba520a153442648f420d0b is independently RPC SUCCESS at ledger 6482912; all four setup hashes also independently confirmed. Supplier USDC rose from 1.0167500 to 1.0173500, buyer from 23.7902500 to 23.7906500. Direct-ledger verification gives deposited=10000, released=6000, refunded=4000, held=0 atomic units; the fixed delivery ID and deadlines remain unchanged. Production rendered Settlement complete, one resolved unit, exact awards, zero disputed and zero held. Full evidence: evidence/browser-arbitration-settlement.json. This verifies arbitrator extension settlement, not buyer extension dispute creation, fallback extension execution or genuine public archival restoration. No code change was required by this case.

## Confirmed browser timeout and fallback

On production release a98d0b8, fictional order a0b06c0f547dead55c2604533e970f425470502b539f9cddd517a615878b3228 held 0.0010001 testnet USDC. Dedicated CLI signers created, accepted and shipped one unit. After its 10-second inspection and 30-second arbitration periods elapsed, a nonparticipant Varial wallet signed the permissionless timeout dispute and the immutable 25% supplier fallback. Both transactions independently returned RPC SUCCESS: dispute 43b5a5e65f2dc6e4d1b6138415e7c41b0ffdd009375bac68747e1b7e47d0387b at ledger 6485264; fallback 9438d11e92c5c6474dabf0da12e9e464415bb783cb446ef9142f907b4274793f at 6485269.

Supplier balance increased from 1.0173500 to 1.0176000 USDC; buyer from 23.7896499 to 23.7904000. Direct ledger reads confirm deposited=10001, released=2500, refunded=7501, held=0 atomic units. The buyer received the rounding remainder. Production rendered settlement complete, zero awaiting/disputed units and one resolved unit. The delivery ID and deadlines stayed fixed. All five transaction confirmations and final state are in evidence/browser-fallback-settlement.json. This does not establish buyer-before-deadline dispute signing or genuine archival restoration. No application code changed in this check.

## Quantity-summary requirement follow-up

Added the specified segmented order quantity summary with exact text counts. Categories are exclusive: accepted/paid, refunded (including unshipped refunds), closed by award, disputed, unresolved delivery, and not yet shipped. Condition counts are not added again to disputed quantities. All arithmetic stays bigint; only bounded visual percentages are converted to Number. Four new local tests cover mixed settlement, unshipped refunds, award-versus-acceptance semantics, large counts and inconsistent snapshots. These are display tests, not new financial transactions.

Corrected the no-shipment message for completed and expired orders. Standard suite: 105 passed, 4 opt-in skipped. TypeScript/Vite build passed with the existing large-bundle warning. Actual local browser reads of the confirmed fallback order showed one unit closed by award and zero accepted, with exact settlement amounts above. Desktop and 360px responsive screenshots showed the summary within its card and readable wrapped labels. The console continues to show installed-extension/provider errors; no clean-console claim is made. Submission checklist now reflects the confirmed refund, arbitration and fallback browser evidence.

Release 6113eff pushed to private main and deployed READY as dpl_9D1D8QbykCNHjiTpF8vYLQTf7GGR, aliased to https://fulfill-topaz.vercel.app. Production browser verification of the completed unshipped refund showed exactly one refunded unit, zero held, automatic wallet reconnection, and the corrected completed-order message. Fresh independent checkout of 6113eff passed npm ci (zero reported vulnerabilities), all 105 frontend tests (4 opt-in skipped) and TypeScript/Vite build. The existing bundle-size warning remains.

Read-only archival recheck at ledger 6485312 found the earlier order still live through ledger 6578983 (93,671 ledgers remaining), delivery through 6578986 and instance through 6578941. No genuine archived record was available and no restore transaction was submitted.

## Buyer browser dispute and counterparty refund

Fictional order 8f9f58b02f77a00a96ce7221aa5ef0b76184bf1c6811414c14960f6440d9bfb5 was funded through production Varial with 2 units at 0.001 testnet USDC each. Dedicated CLI supplier accepted, shipped one unit and proposed refund of the other unshipped unit. The buyer approved through Varial: 6a53cef838ee84bf03edb09afadeb44ea9b66ae8bd0bc4bb6e7af8753bcda5d3, SUCCESS at ledger 6488465. Buyer balance increased from 33.4900000 to 33.4910000; supplier stayed 1.0176000. The shipped allocation remained held.

The buyer then selected Wrong goods and signed a dispute before inspection expiry: 864da791385238f9fd9c4dd91a36a9040ce962abe42d0cb783c8617e58869bc7, SUCCESS at 6488473. Direct reads confirmed reason=3, disputed=1, pending=0 and unchanged amounts. Dedicated CLI arbitrator closed the fictional dispute at 50% supplier: c68d8091e8b3baf7789774e9954714cd29d46267d351fddd97cc848a31cb9a7d, SUCCESS at 6488482. Final balances: buyer 33.4915000, supplier 1.0181000. Final deposited=20000, released=5000, refunded=15000, held=0 atomic units. All seven transactions are independently RPC-confirmed in evidence/browser-buyer-dispute-refund.json; signing methods are explicitly recorded.

The observed review omitted the selected reason from its confirmation text. Added the reason to the immutable review, current delivery and revision history. A component regression checks selected reason, invalidation after reason changes, renewed consent, and the exact reason/revision passed to the builder. 106 frontend tests passed, 4 opt-in skipped; TypeScript/Vite build passed with the existing bundle warning. The live buyer transactions used release 6113eff before this presentation change.

## Final dispute-display deployment verification

Release 2a32efa was pushed to private GitHub main and deployed to production as dpl_2vzWoRDRCMUp1pXBKZq17NcSWXz5. The deploy CLI timed out during status observation; inspecting that same deployment subsequently returned READY with the fulfill-topaz.vercel.app alias. No duplicate deployment was started. HTTP verification returned 200 and the expected main-_f8SNKjI.js asset.

Production Chrome rendered the completed buyer-dispute order above with 0.002 USDC deposited, 0.0005 released, 0.0015 refunded and zero held. Its exclusive quantity summary showed one refunded unit and one closed by award, with every other category zero. The fixed delivery ID remained unchanged. Opening revision history loaded all three records; both the dispute and resolution retained “Wrong goods”, also visible on the current delivery. This was a read-only browser check with no additional payment.

## Feature-freeze release checks, December 28

No new features were added. Final standard run passed 106 frontend tests (4 opt-in skips), all 40 Rust workspace tests, and TypeScript/Vite production build. The existing 1.074 MB JavaScript bundle warning remains. The two optional live jsdom tests initially timed out on testnet requests when run together; both passed in 14.91 seconds when rerun with `--no-file-parallelism`. README and SETUP now document that tested sequential command. This successful rerun does not erase the initial network failure or guarantee RPC availability.

The direct-ledger verifier rechecked the main demo order at ledger 6488679: deposited=1000000, released=1000000, refunded=0, held=0 atomic testnet USDC, with 100 paid units and zero remaining damage. Production Chrome also loaded the connected wallet profile, exact 33.4915000-USDC balance, five verified linked orders and recent successful transactions. No new signature or transfer occurred.

README now reflects the confirmed buyer dispute, counterparty refund, arbitrator and fallback browser coverage. DEMO includes a timed three-minute walkthrough explicitly using previously confirmed fictional records. Genuine archived-record restoration, fresh-wallet trustline signing and remaining refund variants are still unverified. Repository visibility remains private; eligibility/deadline and public-source requirements remain owner-controlled submission gates.

## Final release and judge documentation

Frontend deployment dpl_FmvLh8mHUda5n3RHQE8MyB63Q9x5 completed READY and was aliased to https://fulfill-topaz.vercel.app. The production demo returned HTTP success and serves main-_f8SNKjI.js and main-YOniLghL.css, matching the checked application build. Deployment used repository commit 2522652; subsequent commit 82410db changes README and settlement documentation only, not application code.

The judge-facing README now documents the complete current workflow, verified transaction records, exact setup and test commands, architecture, deployment identifiers and remaining limitations. Its local Markdown links were checked and all resolved. No new feature, contract deployment, financial transaction, visibility change or submission was made in this documentation pass.

## User-reported fresh-wallet trustline result

On December 28, the owner explicitly confirmed that the fresh-wallet USDC trustline test worked. This is a user-reported browser result. No public account address or transaction hash has yet been supplied, so independent network verification, exact operation details and ledger confirmation remain pending. This report does not claim archived-record restoration succeeded; that separate gate remains open.

## Independently confirmed fresh-wallet trustline

The owner supplied public testnet account GAFMBATFALCTRGASYSM4NETRYBZ2GBDYTAUYWCBOLW6YPGCTKVLIVKAY after reporting successful signing and showing the active-trustline screenshot. Horizon independently confirms successful transaction 85b0d97c67591fad4027ca19badd9fcad7722f641024c9a6da0c78f44ca6c5a0 at ledger 6488913, December 28, 2026 14:30:26 UTC. Its single operation is change_trust for USDC with the configured Circle testnet issuer. The current trustline is authorized and has a zero USDC balance. Evidence: evidence/browser-trustline.json.

This closes the pending transaction verification for the owner's reported browser test. The agent did not directly observe the signing interaction. It does not prove archival restoration or broader trustline failure cases.

## Submission packaging decision, December 28

The owner explicitly directed finalization with genuine archival recovery disclosed as unverified. Final diagnostic reads at ledger 6489044 found the current instance, code, order, batch and revision-4 history live; the earlier order remained live for 89,939 ledgers. No restoration was submitted and no archival pass is claimed. Fresh-wallet trustline transaction verification is confirmed in the preceding section and supersedes earlier pending status entries.

Final changes are documentation only: README submission-package link, corrected demo trustline status, explicit archival disclosure, readiness checklist and copy-ready submission text. The application remains the previously verified production build. Repository visibility remains private under the owner's instruction; no submission or mainnet deployment was performed.

## Public source publication

The owner authorized making zoefunds/Fulfill public after scanning source and Git history. Gitleaks 8.30.1 scanned 134 reachable commits and the tracked current tree; all seven reported matches were reviewed public Stellar contract addresses. Additional checks across 729 historical blobs detected no Stellar secret seeds, private-key PEM blocks or assigned hex private keys. GitHub confirmed PUBLIC. See PUBLICATION.md for scope and limitations. Current README, demo and submission documents now reflect public access. No submission was made.

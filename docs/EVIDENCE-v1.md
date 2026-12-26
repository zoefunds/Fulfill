# Evidence — Stellar testnet, 2026-12-26

This is an unaudited testnet demonstration. The earlier test asset was locally issued, not US dollars; 1 unit = 10,000,000 atomic units. Testnet state can be reset. Asset issuance was used because transferable testnet USDC for new demo accounts was not established during preflight. The issuer can administer the asset; this is not a production trust model. No physical delivery was verified.

- Source at deployment: `0627bfd` (contract source unchanged after build); Wasm SHA-256 `80dbfd5a12fe12b855ee96a192bc060f6a0ed5ede040ec6b64dddf4bfc322370`.
- Fulfill contract: [`CBNT5PMKH7BBWENZXE6SJPUAKSQQAAGMSNT4NQQERQH4YFLQEZIZZDJU`](https://stellar.expert/explorer/testnet/contract/CBNT5PMKH7BBWENZXE6SJPUAKSQQAAGMSNT4NQQERQH4YFLQEZIZZDJU); [upload](https://stellar.expert/explorer/testnet/tx/1e0c8c26194944d5369ba86d982c86125f0ad6884a1d18e0ac76634bd3fbd526), [deployment and constructor](https://stellar.expert/explorer/testnet/tx/3ac24adad6c040520623753f4f6b53f3b7c62c6c3ea95262257b03d027943d80).
- Earlier test asset SAC [`CDTNOGY25O3MGOZIBSPCSVEDAXA5MCRGFWHRZARJZHZYO6YIOAQX5ZUH`](https://stellar.expert/explorer/testnet/contract/CDTNOGY25O3MGOZIBSPCSVEDAXA5MCRGFWHRZARJZHZYO6YIOAQX5ZUH), issuer `GC7IOCBH2YQJFDEZDA3NINSWOXDXCC3KXMT7BGYI45TVX62FTLK67KP7`; [asset deployment](https://stellar.expert/explorer/testnet/tx/9170fe1c9ea3a50f76f08325026ad2e6f9d936c233bb202bce017bfd834f0448).
- Buyer `GBA5ZPQYNQYVJS7D56MCRZJKMAUXLSGXO2MZMEZNHWWEZWQYGRHH5R3I`; supplier `GDHHWNMKHZJOXFUHYK3LWWG5LG4WZUZE4IBNGMJOCOEUK4IDRL2M24VU`. Dedicated local keys are outside the repository. Both accounts were funded by Friendbot and created trustlines for the earlier asset. [Mint 2,000 units to buyer](https://stellar.expert/explorer/testnet/tx/3d4beb23a443473143f2f22e2b87f5f3577a5dd85b021627952ceb1985345cd2).

## Primary order

Order `b1b95d4bf93b3acceb915060a0cea5441919cb9bc10cdfe005ed798b9916ead1`, 100 units × 10 earlier test asset units. [Funded transaction](https://stellar.expert/explorer/testnet/tx/5a75fe039ae2ff64535d11704cf43eed836b6cb42178d4ea64faa31a18d4bb6e) locked 1,000. [Acceptance transaction](https://stellar.expert/explorer/testnet/tx/16bbc6b4a5befb6afffe6835993c354e9e2068efdde4794289d47d8b07a2d882) accepted 70 using delivery ID `b7c8ac89dbf2024fab3383b6ca5002553ca5fda391f16f10f7b55ec1efd1432d`; contract return and token event showed 700 released and 300 remaining. Repeating that delivery using `stellar contract invoke --send no` failed simulation with `Error(Contract, #5)` (`DeliveryExists`); it was not submitted or confirmed as a transaction.

## Refund order

Order `b70886a086f20ad455ee927e6a0b6fddb864971da575d7fd5a57f48768eb27bf`, same quantity and price, expiry Unix `1798297830`. [Funded](https://stellar.expert/explorer/testnet/tx/1e4171fd8ec5ac2838641ae41f1770acef9b99313a0bb1bf679bdfe2f8d3c422); [70 accepted](https://stellar.expert/explorer/testnet/tx/f7619e2c838cf99d93c2f4b7c53a67b520c7bcb4058d6918edd6cc5d840032e4), delivery ID `27245417ff503d4b9a3473d88bf7cca16595c2d53c9d177e5c994b1564daa971`. After actual expiry, [refund transaction](https://stellar.expert/explorer/testnet/tx/29acc52241f0fbd5feef8bddcff2832a16d0d203c504dd2411f83c4430315de0) returned 300; contract returned status `Refunded`, released 700, refunded 300.

After both orders, `stellar token balance` reported buyer `3000000000`, supplier `14000000000`, contract `3000000000` atomic units (300, 1,400, 300 earlier test asset units), reconciling to the original 2,000 minted. First attempt to query balances incorrectly included `--source`; CLI rejected the option; re-run without it succeeded. On-screen order and receipt lookup were checked against real RPC state, showing 1,000 / 700 / 300 and 70 / 700 respectively.

## Local checks and remaining gaps

- `cargo check -p fulfill-contract`: passed.
- `cargo test -p fulfill-contract --locked`: 8 passed after fixing the test issuer's AUTH_REVOCABLE flag. Covers balance accounting, duplicates, partial/terminal states, invalid inputs and failed funding, missing auth, expiry boundary, isolation, generated sequences, and payout transfer rollback. It does not prove archival restore, concurrent network races or real wallet signing.
- `stellar contract build --package fulfill-contract --locked`: passed; optimized Wasm 9,665 bytes.
- `npm run build --prefix web`: passed TypeScript and Vite; bundle size warning remains.
- Automated frontend, actual browser wallet signing, archival/restore, clean-checkout reproduction, and complete manual UI and accessibility checks remain open. No production or submission readiness claim.

## Subsequent verification

- A separate 1 earlier test asset units order `3479937343a8853b9e88c05daa917d6d4bd5b6293621828f9f4876aac0adaf9f` was created and completed through the generated TypeScript client with the dedicated buyer's local key: [create](https://stellar.expert/explorer/testnet/tx/ca85a33c853ea3186006d174ff80d2dac03a30db308789e6e403efa417b67d64), [accept](https://stellar.expert/explorer/testnet/tx/e6487a5beca2cdb4c26d63b30a51a863c4fbec051121f83ec889cdf70eebdfa4). The client returned `Completed` and `10000000` atomic units released. This tests SDK transaction construction/sign/send, not the Varial extension interaction. It moved one additional test unit from buyer to supplier; the first two orders and their balances were measured before this additional check.
- `cargo test -p fulfill-contract --locked`: 11 passed. Additional cases exercise TTL extension before expiry, an error after advancing past TTL without restoration, and sequential execution of competing stale acceptances. The latter is not a simultaneous network-race test; an error after TTL is not proof of successful archive restoration.
- `npm run test --prefix web`: 6 passed across amount/ID validation and mocked wallet rejection, wrong-network prevention and timeout recovery. `npm run build --prefix web`: passed; bundle-size warning remains.
- Fresh clone at `aaa9204`: `npm ci --prefix web`, `npm run build --prefix web`, and `npm run test --prefix web` passed when run from the clone root. An earlier attempt used an absolute `--prefix` while running from a different project directory and failed with npm lockfile/workspace resolution; it did not establish a clone defect. The documented relative command was then tested successfully.
- [Production Vercel frontend](https://fulfill-topaz.vercel.app) was deployed and the direct order URL loaded the 1,000/700/300 state and 70-unit delivery event. Browser console inspection contained errors from unrelated installed browser extensions; no claim is made that all browser environments are error-free.

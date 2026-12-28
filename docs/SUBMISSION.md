# Fulfill submission package

Prepared December 28, 2026. Copy-ready factual material for the owner; no entry has been submitted. The repository is public following the owner's December 28 authorization and credential scan.

## Project name and category

**Fulfill: B2B payments and procurement reconciliation**

## Short description

Fulfill gives small wholesalers and their business customers a shared delivery-and-payment record on Stellar testnet. Buyers fund fixed-price orders, suppliers accept terms and declare shipments, and buyers pay only for accepted usable units. Damaged or missing goods remain visible through replacement, mutual refund or an agreed dispute process, all under permanent order and delivery IDs.

## Problem and solution

Partial and damaged deliveries create a practical question: what arrived, what is owed, and what remains outstanding? Fulfill connects quantity reconciliation to settlement. A buyer-signed checklist records usable, damaged, missing and awaiting units and releases only the additional accepted value. Supplier replacement declarations do not move funds; buyer confirmation pays the newly usable replacements once. Numbered history and downloadable current-state statements let both parties inspect the same record.

The contract enforces supplier agreement, immutable terms, quantity conservation, expected revisions, payment accounting and explicit deadlines. Disputes use a named arbitrator selected in advance, then the explicitly agreed fallback split after its deadline. Fulfill does not independently verify physical delivery.

## Judge links

- Narrated video, 90 seconds: https://raw.githubusercontent.com/zoefunds/Fulfill/main/docs/media/fulfill-demo-90s.mp4
- Video captions: https://github.com/zoefunds/Fulfill/blob/main/docs/media/fulfill-demo-90s.srt
- Live application: https://fulfill-topaz.vercel.app
- Guided confirmed demo: https://fulfill-topaz.vercel.app/demo
- Completed demo order: https://fulfill-topaz.vercel.app/orders/3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011
- Source: https://github.com/zoefunds/Fulfill
- Current testnet contract: https://stellar.expert/explorer/testnet/contract/CCHPVTLW3SK3IZDRREJH4DXOAKNOUBDJY4GF4W6OSAQQTVBYN4TXXNAT
- [Detailed README](../README.md), [demo script](DEMO.md), [transaction evidence](EVIDENCE.md), [setup](SETUP.md)

## Demonstration and validation

The confirmed demo funded 100 fictional units at 0.001 testnet USDC each. An 80-usable/20-damaged report paid 0.08 USDC. Replacement confirmation paid the remaining 0.02 USDC under the same delivery ID. Final held balance is zero. These are previously confirmed CLI transactions, not a live shipment demonstration.

Separate browser-wallet cases cover buyer funding/checklists/replacements, supplier agreement/shipment/replacements, counterparty refund approvals, buyer dispute, arbitrator award and timeout fallback. The owner-reported fresh-wallet USDC trustline test has an independently confirmed transaction. Evidence distinguishes CLI steps, browser observations, simulations and actual confirmed transactions.

Latest recorded validation: 106 standard frontend tests passed, four opt-in checks skipped; all 40 Rust workspace tests passed; TypeScript/Vite build passed. Two live UI tests passed sequentially after an initial network timeout. Clean-checkout results and exact scope are recorded in EVIDENCE.md.

## Required limitations disclosure

Experimental Stellar testnet software using fictional goods and tokens without real-world value. Participant reports do not establish physical delivery. The selected arbitrator is a trusted role agreed by the parties; the app does not operate an arbitration service. No independent security audit or production-readiness claim is made.

Restoration tooling and unsigned restoration simulation were verified. **Genuine public-testnet archival recovery remains unverified**, because the checked records are still live. Some refund/browser-state variants remain unverified. Profile history is bounded, exports contain current snapshots, testnet can reset, and external network/issuer restrictions can affect operation. The production build retains a large-bundle warning.

Source is MIT-licensed; dependencies retain their licenses. Codex AI assisted research, implementation, tests and documentation. No validated-demand or unique-in-market claim is made.

## Owner actions before submitting

1. Verify the official event deadline, eligibility and required submission fields.
2. Verify that the public source link opens for judges: https://github.com/zoefunds/Fulfill.
3. Open the live demo and use the linked evidence to review all claims.
4. Include the limitations disclosure above and any required AI-assistance disclosure.
5. Submit the entry yourself, or separately authorize submission. No entry has been submitted by the agent.

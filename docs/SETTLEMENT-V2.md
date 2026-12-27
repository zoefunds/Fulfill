# Settlement v2 implementation plan

User authorized December 27, 2026. This is planned work, not deployed functionality. Existing funded orders retain their immutable buyer-controlled terms.

## Required behavior

- Buyer funds proposed terms: supplier, unit quantity, fixed price, acceptance deadline, shipment deadline and inspection duration. Supplier explicitly accepts those exact terms before shipment. Unaccepted proposals need a bounded cancellation path.
- Supplier records a delivery batch with an immutable quantity and reference. Its on-chain declaration starts a disclosed inspection clock; it is not proof of physical delivery. Buyer can classify and pay accepted units incrementally.
- Either party can propose an early refund for unsettled quantities. The counterparty must approve the exact proposal revision and quantities before any refund executes. A stale proposal cannot release funds after intervening payments or disputes.
- Buyer can dispute quantities during inspection with a bounded reason code and public reference. Those units cannot also be accepted, refunded or allocated to another dispute.
- Disputed funds remain segregated from undisputed balances. The original blanket expiry refund must not be available for disputed units.
- Resolution authority and unresolved-dispute fallback must be explicitly accepted in the original terms. Those decisions are pending the owner's response. No operator authority is implied.

## Implementation and verification gates

1. Finalize resolution authority, deadline behavior and inspection timeout consequences before implementing dependent fund movements.
2. Implement a separate versioned contract and model tests for quantity partitions, accounting, party authorization, stale approvals, duplicate actions, exact deadline boundaries, disputed-fund isolation and atomic token-transfer rollback.
3. Adapt shared shipment records and frontend actions to the new version. Clearly label legacy orders and retain their original acceptance/refund paths.
4. Deploy only on Stellar testnet and verify real funding, supplier acceptance, partial payment, mutual refund and dispute resolution using dedicated identities.
5. Update guides and run desktop/mobile and real wallet-signing checks. Do not advertise new protection until these paths are deployed and verified.

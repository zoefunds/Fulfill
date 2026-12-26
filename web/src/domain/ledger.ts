/** Expiry is inclusive at the ledger timestamp, in whole seconds. */
export function expiredAtLedger(expiry: bigint, closeTime: string): boolean {
  if (!/^\d+$/.test(closeTime))
    throw new Error("RPC returned an invalid ledger close time.");
  return BigInt(closeTime) >= expiry;
}

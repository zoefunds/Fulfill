export const SCALE = 10_000_000n;
export function parseAmount(input: string): bigint {
  const match = /^(\d+)(?:\.(\d{0,7}))?$/.exec(input.trim());
  if (!match)
    throw new Error(
      "Enter a non-negative amount with at most 7 decimal places.",
    );
  return BigInt(match[1]) * SCALE + BigInt((match[2] || "").padEnd(7, "0"));
}
export function formatAmount(amount: bigint): string {
  const neg = amount < 0n ? "-" : "";
  const abs = amount < 0n ? -amount : amount;
  const whole = (abs / SCALE).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg}${whole}.${(abs % SCALE).toString().padStart(7, "0").replace(/0+$/, "").padEnd(2, "0")}`;
}
export function hexToBytes(value: string): Uint8Array {
  if (!/^[0-9a-fA-F]{64}$/.test(value))
    throw new Error(
      "Order and delivery IDs must be 64 hexadecimal characters.",
    );
  return Uint8Array.from(value.match(/../g)!, (h) => parseInt(h, 16));
}
export function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

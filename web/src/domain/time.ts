/** Exact on-chain durations, including sub-hour test orders. */
export function formatDuration(seconds: bigint): string {
  if (seconds < 0n) throw new Error("Duration cannot be negative");
  let remaining = seconds;
  const parts: string[] = [];
  for (const [size, label] of [[86400n, "day"], [3600n, "hour"], [60n, "minute"], [1n, "second"]] as const) {
    const count = remaining / size;
    remaining %= size;
    if (count) parts.push(`${count} ${label}${count === 1n ? "" : "s"}`);
  }
  return parts.join(" ") || "0 seconds";
}

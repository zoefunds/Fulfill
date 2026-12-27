/** Browser-local order references are hints; contract state remains authoritative. */
export type SavedOrder = { id: string; contract: string };
const prefix = "fulfill.profile.orders.v1.";
const valid = (value: unknown, allowed: string[]): value is SavedOrder => {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    /^[a-f0-9]{64}$/.test(item.id) &&
    typeof item.contract === "string" &&
    allowed.includes(item.contract)
  );
};
export function readSavedOrders(
  wallet: string,
  allowed: string[],
): SavedOrder[] {
  try {
    const data: unknown = JSON.parse(
      localStorage.getItem(prefix + wallet) || "[]",
    );
    return Array.isArray(data)
      ? data.filter((value) => valid(value, allowed)).slice(0, 50)
      : [];
  } catch {
    return [];
  }
}
export function saveVerifiedOrders(
  wallet: string,
  rows: SavedOrder[],
  allowed: string[],
) {
  try {
    const combined = [...rows, ...readSavedOrders(wallet, allowed)].filter(
      (row) => valid(row, allowed),
    );
    const unique = [
      ...new Map(
        combined.map((row) => [`${row.contract}:${row.id}`, row]),
      ).values(),
    ].slice(0, 50);
    localStorage.setItem(prefix + wallet, JSON.stringify(unique));
  } catch {
    /* Storage is optional; live verification continues. */
  }
}

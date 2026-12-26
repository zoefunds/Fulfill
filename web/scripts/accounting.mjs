// These checks cover one returned order, not aggregate contract liabilities.
export function checkOrderAccounting(order, balance) {
  const status = Array.isArray(order.status) ? order.status[0] : order.status;
  const remaining = order.deposited - order.released - order.refunded;
  if (
    order.quantity_total <= 0n ||
    order.unit_price <= 0n ||
    order.quantity_accepted < 0n ||
    order.quantity_accepted > order.quantity_total ||
    order.deposited !== order.quantity_total * order.unit_price ||
    order.released !== order.quantity_accepted * order.unit_price ||
    order.refunded < 0n ||
    remaining < 0n ||
    balance < remaining
  )
    throw Error("Order accounting check failed");
  if (
    (status === "Open" && (order.refunded !== 0n || remaining === 0n)) ||
    (status === "Completed" &&
      (order.quantity_accepted !== order.quantity_total ||
        order.refunded !== 0n ||
        remaining !== 0n)) ||
    (status === "Refunded" &&
      (order.quantity_accepted === order.quantity_total ||
        order.refunded === 0n ||
        remaining !== 0n)) ||
    !["Open", "Completed", "Refunded"].includes(status)
  )
    throw Error("Order status is inconsistent with its accounting");
  return remaining;
}

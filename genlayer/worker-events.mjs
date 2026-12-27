import { nativeToScVal, scValToNative } from "@stellar/stellar-sdk";

const symbol = (name) =>
  nativeToScVal(name, { type: "symbol" }).toXDR("base64");
const hex32 = (value) =>
  value instanceof Uint8Array && value.length === 32
    ? Buffer.from(value).toString("hex")
    : null;

/** No event-page request has changed state, so a failed read can be retried. */
export class EventRpcUnavailable extends Error {
  constructor() {
    super("Stellar event RPC is unavailable");
    this.name = "EventRpcUnavailable";
  }
}

/** Strictly decode only ClaimOpened v1 events from explicitly allowed contracts. */
export function decodeClaimEvent(event, allowedContracts, oracle) {
  const contract = event.contractId?.contractId();
  const topics = event.topic?.map(scValToNative);
  const data = event.value && scValToNative(event.value);
  if (
    !allowedContracts.includes(contract) ||
    topics?.length !== 4 ||
    topics[0] !== "claim_opened" ||
    topics[1] !== "v1"
  )
    throw Error("Unexpected claim event");
  const orderId = hex32(topics[2]),
    deliveryId = hex32(topics[3]);
  const reviewEnds = String(data?.review_ends);
  if (
    !orderId ||
    !deliveryId ||
    !/^(0|[1-9][0-9]*)$/.test(reviewEnds) ||
    BigInt(reviewEnds) > 18446744073709551615n
  )
    throw Error("Malformed claim event");
  return { stellarContract: contract, oracle, orderId, deliveryId, reviewEnds };
}

export async function scanClaimEvents(
  server,
  position,
  allowedContracts,
  oracle,
) {
  if (
    !Array.isArray(allowedContracts) ||
    allowedContracts.length < 1 ||
    allowedContracts.length > 5
  )
    throw Error("Worker supports one to five approved contracts");
  const filters = [
    {
      type: "contract",
      contractIds: allowedContracts,
      topics: [[symbol("claim_opened"), symbol("v1"), "*", "*"]],
    },
  ];
  const request = position.cursor
    ? { filters, cursor: position.cursor, limit: 100 }
    : { filters, startLedger: position.startLedger, limit: 100 };
  const previousLedger = position.cursor
    ? position.lastLedger
    : position.startLedger;
  if (!Number.isSafeInteger(previousLedger))
    throw Error("Invalid event ledger position");
  let health;
  try {
    health = await server.getHealth();
  } catch {
    throw new EventRpcUnavailable();
  }
  if (
    !Number.isSafeInteger(health.oldestLedger) ||
    !Number.isSafeInteger(health.latestLedger)
  )
    throw Error("Event retention range is unavailable");
  if (previousLedger < health.oldestLedger)
    throw Error(
      "Event history has expired; backfill and reconcile before continuing",
    );
  if (previousLedger > health.latestLedger)
    throw Error("Event position is ahead of the RPC ledger");
  let result;
  try {
    result = await server.getEvents(request);
  } catch {
    throw new EventRpcUnavailable();
  }
  if (
    typeof result.cursor !== "string" ||
    !result.cursor ||
    !Array.isArray(result.events) ||
    !Number.isSafeInteger(result.latestLedger) ||
    !Number.isSafeInteger(result.oldestLedger)
  )
    throw Error("Event cursor is unavailable");
  if (
    !Number.isSafeInteger(previousLedger) ||
    previousLedger < result.oldestLedger
  )
    throw Error(
      "Event history has expired; backfill and reconcile before continuing",
    );
  const lastLedger =
    result.events.length === 100
      ? result.events.at(-1).ledger
      : result.latestLedger;
  if (
    !Number.isSafeInteger(lastLedger) ||
    lastLedger < previousLedger ||
    lastLedger > result.latestLedger
  )
    throw Error("Invalid event ledger range");
  return {
    cursor: result.cursor,
    lastLedger,
    claims: result.events.map((event) =>
      decodeClaimEvent(event, allowedContracts, oracle),
    ),
  };
}

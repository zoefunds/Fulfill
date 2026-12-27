import test from "node:test";
import assert from "node:assert/strict";
import { Contract, nativeToScVal } from "@stellar/stellar-sdk";
import {
  decodeClaimEvent,
  EventRpcUnavailable,
  scanClaimEvents,
} from "../worker-events.mjs";
const contract = "CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6";
const oracle = "GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG";
function event() {
  return {
    contractId: new Contract(contract),
    topic: [
      nativeToScVal("claim_opened", { type: "symbol" }),
      nativeToScVal("v1", { type: "symbol" }),
      nativeToScVal(Buffer.alloc(32, 1)),
      nativeToScVal(Buffer.alloc(32, 2)),
    ],
    value: nativeToScVal({ review_ends: 123n }),
  };
}
test("decodes only approved, complete claim events", () => {
  const got = decodeClaimEvent(event(), [contract], oracle);
  assert.equal(got.orderId, "01".repeat(32));
  assert.equal(got.deliveryId, "02".repeat(32));
  assert.equal(got.reviewEnds, "123");
  assert.throws(() => decodeClaimEvent(event(), [], oracle));
  const bad = event();
  bad.topic.pop();
  assert.throws(() => decodeClaimEvent(bad, [contract], oracle));
});
test("retains the RPC cursor after all decoded events", async () => {
  let request;
  const server = {
    getHealth: async () => ({ oldestLedger: 1, latestLedger: 20 }),
    getEvents: async (r) => {
      request = r;
      return {
        cursor: "next",
        events: [event()],
        latestLedger: 20,
        oldestLedger: 1,
      };
    },
  };
  const result = await scanClaimEvents(
    server,
    { startLedger: 12 },
    [contract],
    oracle,
  );
  assert.equal(request.startLedger, 12);
  assert.equal(result.cursor, "next");
  assert.equal(result.claims.length, 1);
  await scanClaimEvents(
    server,
    { cursor: "next", lastLedger: 20 },
    [contract],
    oracle,
  );
  assert.equal(request.cursor, "next");
  assert.equal(request.startLedger, undefined);
});
test("stops when the saved cursor falls outside retained history", async () => {
  const server = {
    getHealth: async () => ({ oldestLedger: 50, latestLedger: 100 }),
    getEvents: async () => ({
      cursor: "new",
      events: [],
      latestLedger: 100,
      oldestLedger: 50,
    }),
  };
  await assert.rejects(
    scanClaimEvents(
      server,
      { cursor: "old", lastLedger: 49 },
      [contract],
      oracle,
    ),
    /history has expired/,
  );
});
test("classifies a failed event read as retryable without changing the position", async () => {
  const position = { cursor: "old", lastLedger: 60 };
  const server = {
    getHealth: async () => ({ oldestLedger: 50, latestLedger: 100 }),
    getEvents: async () => {
      throw Error("network failure");
    },
  };
  await assert.rejects(
    scanClaimEvents(server, position, [contract], oracle),
    EventRpcUnavailable,
  );
  assert.deepEqual(position, { cursor: "old", lastLedger: 60 });
});

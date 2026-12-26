import {
  Address,
  Networks,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";

if ((process.argv[2] && !process.argv[3]) || process.argv.length > 4)
  throw Error(
    "Pass both an order ID and a delivery ID, or neither for the recorded example",
  );
const contractId =
  process.env.VITE_CONTRACT_ID ||
  "CD2NBDIA3QRU3TE6ET33YALSMO3T3HNBQUSNX2FUEPQ6YWHNQZ45D3VX";
const orderId =
  process.argv[2] ||
  "69aad16017165c1eeb108f82e4308c777d60c35c94cf8b7ae914a7526400f919";
const deliveryId =
  process.argv[3] ||
  "c0dcf2f5a0963711d4968a4e15ef4e63c765e1e6650c4ec952b1284c7b92a5a7";
for (const [label, id] of [
  ["order", orderId],
  ["delivery", deliveryId],
]) {
  if (!/^[0-9a-f]{64}$/i.test(id))
    throw Error(`${label} ID must be 64 hexadecimal characters`);
}
const contract = Address.fromString(contractId).toScAddress();
const key = (name, ids) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract,
      key: xdr.ScVal.scvVec([
        nativeToScVal(name, { type: "symbol" }),
        ...ids.map((id) =>
          nativeToScVal(Buffer.from(id, "hex"), { type: "bytes" }),
        ),
      ]),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
const keys = {
  order: key("Order", [orderId]),
  delivery: key("Delivery", [orderId, deliveryId]),
};
const instanceKey = xdr.LedgerKey.contractData(
  new xdr.LedgerKeyContractData({
    contract,
    key: xdr.ScVal.scvLedgerKeyContractInstance(),
    durability: xdr.ContractDataDurability.persistent,
  }),
);
const server = new rpc.Server("https://soroban-testnet.stellar.org");
if ((await server.getNetwork()).passphrase !== Networks.TESTNET)
  throw Error("Wrong network");
const result = await server.getLedgerEntries(
  ...Object.values(keys),
  instanceKey,
);
const entries = Object.fromEntries(
  Object.entries(keys).map(([name, requested]) => {
    const keyXdr = requested.contractData.key.toXDR("base64");
    const found = result.entries.find(
      (entry) => entry.key.toXDR("base64") === requested.toXDR("base64"),
    );
    if (
      !found ||
      found.liveUntilLedgerSeq === undefined ||
      found.liveUntilLedgerSeq < result.latestLedger
    )
      return [
        name,
        {
          keyXdr,
          status:
            "not returned or TTL unavailable; missing versus archived is unknown",
        },
      ];
    return [
      name,
      {
        keyXdr,
        status: "live",
        liveUntilLedger: found.liveUntilLedgerSeq,
        ledgersRemaining: Math.max(
          0,
          found.liveUntilLedgerSeq - result.latestLedger,
        ),
      },
    ];
  }),
);
const instance = result.entries.find(
  (entry) => entry.key.toXDR("base64") === instanceKey.toXDR("base64"),
);
const instanceTtl = instance?.liveUntilLedgerSeq;
const instanceStatus =
  instanceTtl !== undefined && instanceTtl >= result.latestLedger
    ? {
        status: "live",
        liveUntilLedger: instanceTtl,
        ledgersRemaining: instanceTtl - result.latestLedger,
      }
    : {
        status:
          "not returned or TTL unavailable; missing versus archived is unknown",
      };
const instanceJson = instance?.val.toJSON();
const wasmHash =
  instanceJson?.contract_data?.val?.contract_instance?.executable?.wasm;
let code = { status: "Wasm hash unavailable; code status unknown" };
if (typeof wasmHash === "string" && /^[0-9a-f]{64}$/i.test(wasmHash)) {
  const codeKey = xdr.LedgerKey.contractCode(
    new xdr.LedgerKeyContractCode({ hash: Buffer.from(wasmHash, "hex") }),
  );
  const codeResult = await server.getLedgerEntries(codeKey);
  const codeEntry = codeResult.entries.find(
    (entry) => entry.key.toXDR("base64") === codeKey.toXDR("base64"),
  );
  const ttl = codeEntry?.liveUntilLedgerSeq;
  code =
    ttl !== undefined && ttl >= codeResult.latestLedger
      ? {
          status: "live",
          wasmHash,
          latestLedger: codeResult.latestLedger,
          liveUntilLedger: ttl,
          ledgersRemaining: ttl - codeResult.latestLedger,
        }
      : {
          status:
            "not returned or TTL unavailable; missing versus archived is unknown",
          wasmHash,
          latestLedger: codeResult.latestLedger,
        };
}
console.log(
  JSON.stringify(
    {
      network: "Stellar testnet",
      contractId,
      orderId,
      deliveryId,
      latestLedger: result.latestLedger,
      entries,
      instance: instanceStatus,
      code,
      note: "Snapshots use separate RPC reads and do not cover the token or other records; no extension or restoration is submitted.",
    },
    null,
    2,
  ),
);

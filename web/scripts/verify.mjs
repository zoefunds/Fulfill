import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";
const rpcUrl = "https://soroban-testnet.stellar.org";
const contractId =
  process.env.VITE_CONTRACT_ID ||
  "CD2NBDIA3QRU3TE6ET33YALSMO3T3HNBQUSNX2FUEPQ6YWHNQZ45D3VX";
const tokenId =
  process.env.VITE_TOKEN_ID ||
  "CDTNOGY25O3MGOZIBSPCSVEDAXA5MCRGFWHRZARJZHZYO6YIOAQX5ZUH";
const orderId =
  process.argv[2] ||
  "69aad16017165c1eeb108f82e4308c777d60c35c94cf8b7ae914a7526400f919";
if (!/^[a-f0-9]{64}$/i.test(orderId))
  throw Error("Pass a 64-character hexadecimal order ID");
const server = new rpc.Server(rpcUrl);
if ((await server.getNetwork()).passphrase !== Networks.TESTNET)
  throw Error("Wrong network");
const account = new Account(
  "GBA5ZPQYNQYVJS7D56MCRZJKMAUXLSGXO2MZMEZNHWWEZWQYGRHH5R3I",
  "0",
);
async function read(id, method, ...args) {
  const tx = new TransactionBuilder(account, {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(new Contract(id).call(method, ...args))
    .setTimeout(30)
    .build();
  const result = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(result)) throw Error(result.error);
  if (!result.result) throw Error("RPC simulation returned no result");
  return scValToNative(result.result.retval);
}
const order = await read(
  contractId,
  "get_order",
  nativeToScVal(Buffer.from(orderId, "hex")),
);
const balance = await read(
  tokenId,
  "balance",
  nativeToScVal(contractId, { type: "address" }),
);
const remaining = order.deposited - order.released - order.refunded;
if (
  order.deposited !== order.released + order.refunded + remaining ||
  remaining < 0n ||
  order.released !== order.quantity_accepted * order.unit_price ||
  balance < remaining
)
  throw Error("Accounting check failed");
console.log(
  JSON.stringify(
    {
      network: "Stellar testnet",
      contractId,
      tokenId,
      orderId,
      order,
      remaining,
      contractTokenBalance: balance,
      check:
        "order accounting passed; aggregate liabilities across other orders are not checked",
    },
    (_, v) => (typeof v === "bigint" ? v.toString() : v),
    2,
  ),
);

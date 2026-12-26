import {
  Account,
  Contract,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";
import { checkOrderAccounting } from "./accounting.mjs";
const rpcUrl = "https://soroban-testnet.stellar.org";
const contractId =
  process.env.VITE_CONTRACT_ID ||
  "CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL";
const tokenId =
  process.env.VITE_TOKEN_ID ||
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const orderId =
  process.argv[2] ||
  "4ee3cdd73b90a653f5a8cd313eae9574a1f93b3f0723e0c5b63a280d91479697";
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
const configuredToken = await read(contractId, "token");
if (configuredToken !== tokenId)
  throw Error("Configured token does not match the contract's token");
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
const remaining = checkOrderAccounting(order, balance);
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

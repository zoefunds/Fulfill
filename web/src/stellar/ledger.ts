import { Networks } from "@stellar/stellar-sdk";
import { signTestnetTransaction } from "./client";
import { Client } from "../ledger-bindings";
import { RPC } from "./client";
export const LEDGER_CONTRACT =
  import.meta.env.VITE_LEDGER_CONTRACT_ID ||
  "CBYJMOLQV4YLSP5T466ACEFNQLHF7CTS6RB6PS4HG3M4LIUMVOTLUAJH";
export function ledgerClient(publicKey?: string) {
  return new Client({
    contractId: LEDGER_CONTRACT,
    rpcUrl: RPC,
    networkPassphrase: Networks.TESTNET,
    publicKey,
    signTransaction: signTestnetTransaction,
  });
}

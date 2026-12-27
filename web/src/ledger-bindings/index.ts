import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





export interface Batch {
  action: u32;
  author: string;
  awaiting: u64;
  damaged: u64;
  delivery: Option<Buffer>;
  expected_at: u64;
  index: u32;
  label: string;
  missing: u64;
  paid: u64;
  reason: u32;
  received: u64;
  response: u32;
  revision: u32;
  sent: u64;
  updated_at: u64;
}

export const Errors = {
  1: {message:"Invalid"},
  2: {message:"Missing"},
  3: {message:"Stale"},
  4: {message:"Capacity"},
  5: {message:"Closed"},
  6: {message:"NothingToPay"}
}


export interface Summary {
  allocated: u64;
  count: u32;
  paid: u64;
}

export interface Client {
  /**
   * Construct and simulate a batches transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  batches: ({id, start}: {id: Uint8Array, start: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Array<Batch>>>

  /**
   * Construct and simulate a respond transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  respond: ({id, index, revision, response, expected_at}: {id: Uint8Array, index: u32, revision: u32, response: u32, expected_at: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a summary transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  summary: ({id}: {id: Uint8Array}, options?: MethodOptions) => Promise<AssembledTransaction<Summary>>

  /**
   * Construct and simulate a revision transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  revision: ({id, index, revision}: {id: Uint8Array, index: u32, revision: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a pay_batch transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  pay_batch: ({id, index, revision, sequence}: {id: Uint8Array, index: u32, revision: u32, sequence: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a reconcile transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  reconcile: ({id, index, revision, received, damaged, missing, awaiting, reason}: {id: Uint8Array, index: u32, revision: u32, received: u64, damaged: u64, missing: u64, awaiting: u64, reason: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a settlement transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  settlement: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a record_batch transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  record_batch: ({id, index, label, quantity, expected_at}: {id: Uint8Array, index: u32, label: string, quantity: u64, expected_at: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {settlement}: {settlement: string},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({settlement}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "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" ]),
      options
    )
  }
  public readonly fromJSON = {
    batches: this.txFromJSON<Array<Batch>>,
        respond: this.txFromJSON<Result<Batch>>,
        summary: this.txFromJSON<Summary>,
        revision: this.txFromJSON<Result<Batch>>,
        pay_batch: this.txFromJSON<Result<Batch>>,
        reconcile: this.txFromJSON<Result<Batch>>,
        settlement: this.txFromJSON<string>,
        record_batch: this.txFromJSON<Result<Batch>>
  }
}
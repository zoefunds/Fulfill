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
  awaiting: u64;
  buyer_award: i128;
  damaged: u64;
  delivery_id: Uint8Array;
  disputed: u64;
  inspection_end: u64;
  label: string;
  missing: u64;
  paid: u64;
  pending: u64;
  reason: u32;
  refunded: u64;
  replacement_pending: u64;
  replacement_reference: string;
  resolution_end: u64;
  resolved: u64;
  revision: u64;
  sent: u64;
  supplier_award: i128;
}

export const Errors = {
  1: {message:"Invalid"},
  2: {message:"Missing"},
  3: {message:"Exists"},
  4: {message:"Stale"},
  5: {message:"Deadline"},
  6: {message:"NotAgreed"},
  7: {message:"Quantity"},
  8: {message:"Disputed"},
  9: {message:"Overflow"},
  10: {message:"Closed"}
}


export interface Order {
  agreed: boolean;
  batches: u32;
  deposited: i128;
  refunded: i128;
  released: i128;
  revision: u64;
  terms: Terms;
  unshipped: u64;
}


export interface Terms {
  accept_by: u64;
  arbitration_seconds: u64;
  arbitrator: string;
  buyer: string;
  fallback_supplier_bps: u32;
  inspection_seconds: u64;
  quantity: u64;
  ship_by: u64;
  supplier: string;
  unit_price: i128;
}



export interface BatchRevision {
  action: u32;
  at: u64;
  author: Option<string>;
  batch: Batch;
}


export interface RefundProposal {
  batch: Option<u32>;
  proposer: string;
  quantity: u64;
  revision: u64;
}

export interface Client {
  /**
   * Construct and simulate a pay transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  pay: ({id, revision, index, quantity}: {id: Uint8Array, revision: u64, index: u32, quantity: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a agree transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  agree: ({id, revision}: {id: Uint8Array, revision: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a token transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  token: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a create transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  create: ({id, terms}: {id: Uint8Array, terms: Terms}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a report transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  report: ({id, revision, index, usable, damaged, missing, awaiting, reason}: {id: Uint8Array, revision: u64, index: u32, usable: u64, damaged: u64, missing: u64, awaiting: u64, reason: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a deliver transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  deliver: ({id, revision, label, quantity}: {id: Uint8Array, revision: u64, label: string, quantity: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a dispute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  dispute: ({id, revision, index, reason}: {id: Uint8Array, revision: u64, index: u32, reason: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a replace transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  replace: ({id, revision, index, quantity, reference}: {id: Uint8Array, revision: u64, index: u32, quantity: u64, reference: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a resolve transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  resolve: ({id, revision, index, supplier_bps}: {id: Uint8Array, revision: u64, index: u32, supplier_bps: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a get_batch transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_batch: ({id, index}: {id: Uint8Array, index: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

  /**
   * Construct and simulate a get_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_order: ({id}: {id: Uint8Array}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a get_proposal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_proposal: ({id}: {id: Uint8Array}, options?: MethodOptions) => Promise<AssembledTransaction<Result<RefundProposal>>>

  /**
   * Construct and simulate a get_revision transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_revision: ({id, index, revision}: {id: Uint8Array, index: u32, revision: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<BatchRevision>>>

  /**
   * Construct and simulate a approve_refund transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  approve_refund: ({id, revision}: {id: Uint8Array, revision: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a propose_refund transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  propose_refund: ({id, revision, proposer, batch, quantity}: {id: Uint8Array, revision: u64, proposer: string, batch: Option<u32>, quantity: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<RefundProposal>>>

  /**
   * Construct and simulate a schema_version transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  schema_version: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a refund_unshipped transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  refund_unshipped: ({id, revision}: {id: Uint8Array, revision: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a confirm_replacement transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  confirm_replacement: ({id, revision, index, damaged_replaced, missing_replaced}: {id: Uint8Array, revision: u64, index: u32, damaged_replaced: u64, missing_replaced: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Batch>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {token}: {token: string},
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
    return ContractClient.deploy({token}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAQAAAAAAAAAAAAAABUJhdGNoAAAAAAAAEwAAAAAAAAAIYXdhaXRpbmcAAAAGAAAAAAAAAAtidXllcl9hd2FyZAAAAAALAAAAAAAAAAdkYW1hZ2VkAAAAAAYAAAAAAAAAC2RlbGl2ZXJ5X2lkAAAAA+4AAAAgAAAAAAAAAAhkaXNwdXRlZAAAAAYAAAAAAAAADmluc3BlY3Rpb25fZW5kAAAAAAAGAAAAAAAAAAVsYWJlbAAAAAAAABAAAAAAAAAAB21pc3NpbmcAAAAABgAAAAAAAAAEcGFpZAAAAAYAAAAAAAAAB3BlbmRpbmcAAAAABgAAAAAAAAAGcmVhc29uAAAAAAAEAAAAAAAAAAhyZWZ1bmRlZAAAAAYAAAAAAAAAE3JlcGxhY2VtZW50X3BlbmRpbmcAAAAABgAAAAAAAAAVcmVwbGFjZW1lbnRfcmVmZXJlbmNlAAAAAAAAEAAAAAAAAAAOcmVzb2x1dGlvbl9lbmQAAAAAAAYAAAAAAAAACHJlc29sdmVkAAAABgAAAAAAAAAIcmV2aXNpb24AAAAGAAAAAAAAAARzZW50AAAABgAAAAAAAAAOc3VwcGxpZXJfYXdhcmQAAAAAAAs=",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAACgAAAAAAAAAHSW52YWxpZAAAAAABAAAAAAAAAAdNaXNzaW5nAAAAAAIAAAAAAAAABkV4aXN0cwAAAAAAAwAAAAAAAAAFU3RhbGUAAAAAAAAEAAAAAAAAAAhEZWFkbGluZQAAAAUAAAAAAAAACU5vdEFncmVlZAAAAAAAAAYAAAAAAAAACFF1YW50aXR5AAAABwAAAAAAAAAIRGlzcHV0ZWQAAAAIAAAAAAAAAAhPdmVyZmxvdwAAAAkAAAAAAAAABkNsb3NlZAAAAAAACg==",
        "AAAAAQAAAAAAAAAAAAAABU9yZGVyAAAAAAAACAAAAAAAAAAGYWdyZWVkAAAAAAABAAAAAAAAAAdiYXRjaGVzAAAAAAQAAAAAAAAACWRlcG9zaXRlZAAAAAAAAAsAAAAAAAAACHJlZnVuZGVkAAAACwAAAAAAAAAIcmVsZWFzZWQAAAALAAAAAAAAAAhyZXZpc2lvbgAAAAYAAAAAAAAABXRlcm1zAAAAAAAH0AAAAAVUZXJtcwAAAAAAAAAAAAAJdW5zaGlwcGVkAAAAAAAABg==",
        "AAAAAQAAAAAAAAAAAAAABVRlcm1zAAAAAAAACgAAAAAAAAAJYWNjZXB0X2J5AAAAAAAABgAAAAAAAAATYXJiaXRyYXRpb25fc2Vjb25kcwAAAAAGAAAAAAAAAAphcmJpdHJhdG9yAAAAAAATAAAAAAAAAAVidXllcgAAAAAAABMAAAAAAAAAFWZhbGxiYWNrX3N1cHBsaWVyX2JwcwAAAAAAAAQAAAAAAAAAEmluc3BlY3Rpb25fc2Vjb25kcwAAAAAABgAAAAAAAAAIcXVhbnRpdHkAAAAGAAAAAAAAAAdzaGlwX2J5AAAAAAYAAAAAAAAACHN1cHBsaWVyAAAAEwAAAAAAAAAKdW5pdF9wcmljZQAAAAAACw==",
        "AAAABQAAAAAAAAAAAAAAB0NoYW5nZWQAAAAAAgAAAApzZXR0bGVtZW50AAAAAAACdjIAAAAAAAIAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAEAAAAAAAAACHJldmlzaW9uAAAABgAAAAAAAAAC",
        "AAAAAAAAAAAAAAADcGF5AAAAAAQAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAAAAAAIcmV2aXNpb24AAAAGAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAACHF1YW50aXR5AAAABgAAAAEAAAPpAAAH0AAAAAVCYXRjaAAAAAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAFYWdyZWUAAAAAAAACAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAACHJldmlzaW9uAAAABgAAAAEAAAPpAAAH0AAAAAVPcmRlcgAAAAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAFdG9rZW4AAAAAAAAAAAAAAQAAABM=",
        "AAAAAAAAAAAAAAAGY3JlYXRlAAAAAAACAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAABXRlcm1zAAAAAAAH0AAAAAVUZXJtcwAAAAAAAAEAAAPpAAAH0AAAAAVPcmRlcgAAAAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAGcmVwb3J0AAAAAAAIAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAACHJldmlzaW9uAAAABgAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAAAZ1c2FibGUAAAAAAAYAAAAAAAAAB2RhbWFnZWQAAAAABgAAAAAAAAAHbWlzc2luZwAAAAAGAAAAAAAAAAhhd2FpdGluZwAAAAYAAAAAAAAABnJlYXNvbgAAAAAABAAAAAEAAAPpAAAH0AAAAAVCYXRjaAAAAAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAQAAAAAAAAAAAAAADUJhdGNoUmV2aXNpb24AAAAAAAAEAAAAAAAAAAZhY3Rpb24AAAAAAAQAAAAAAAAAAmF0AAAAAAAGAAAAAAAAAAZhdXRob3IAAAAAA+gAAAATAAAAAAAAAAViYXRjaAAAAAAAB9AAAAAFQmF0Y2gAAAA=",
        "AAAAAAAAAAAAAAAHZGVsaXZlcgAAAAAEAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAACHJldmlzaW9uAAAABgAAAAAAAAAFbGFiZWwAAAAAAAAQAAAAAAAAAAhxdWFudGl0eQAAAAYAAAABAAAD6QAAB9AAAAAFQmF0Y2gAAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAHZGlzcHV0ZQAAAAAEAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAACHJldmlzaW9uAAAABgAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAAAZyZWFzb24AAAAAAAQAAAABAAAD6QAAB9AAAAAFQmF0Y2gAAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAHcmVwbGFjZQAAAAAFAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAACHJldmlzaW9uAAAABgAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAAAhxdWFudGl0eQAAAAYAAAAAAAAACXJlZmVyZW5jZQAAAAAAABAAAAABAAAD6QAAB9AAAAAFQmF0Y2gAAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAHcmVzb2x2ZQAAAAAEAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAACHJldmlzaW9uAAAABgAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAAAxzdXBwbGllcl9icHMAAAAEAAAAAQAAA+kAAAfQAAAABUJhdGNoAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAQAAAAAAAAAAAAAADlJlZnVuZFByb3Bvc2FsAAAAAAAEAAAAAAAAAAViYXRjaAAAAAAAA+gAAAAEAAAAAAAAAAhwcm9wb3NlcgAAABMAAAAAAAAACHF1YW50aXR5AAAABgAAAAAAAAAIcmV2aXNpb24AAAAG",
        "AAAAAAAAAAAAAAAJZ2V0X2JhdGNoAAAAAAAAAgAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAAAAAAVpbmRleAAAAAAAAAQAAAABAAAD6QAAB9AAAAAFQmF0Y2gAAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAJZ2V0X29yZGVyAAAAAAAAAQAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAMZ2V0X3Byb3Bvc2FsAAAAAQAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAA+kAAAfQAAAADlJlZnVuZFByb3Bvc2FsAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAMZ2V0X3JldmlzaW9uAAAAAwAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAACHJldmlzaW9uAAAABgAAAAEAAAPpAAAH0AAAAA1CYXRjaFJldmlzaW9uAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAEAAAAAAAAABXRva2VuAAAAAAAAEwAAAAA=",
        "AAAAAAAAAAAAAAAOYXBwcm92ZV9yZWZ1bmQAAAAAAAIAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAAAAAAIcmV2aXNpb24AAAAGAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAOcHJvcG9zZV9yZWZ1bmQAAAAAAAUAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAAAAAAIcmV2aXNpb24AAAAGAAAAAAAAAAhwcm9wb3NlcgAAABMAAAAAAAAABWJhdGNoAAAAAAAD6AAAAAQAAAAAAAAACHF1YW50aXR5AAAABgAAAAEAAAPpAAAH0AAAAA5SZWZ1bmRQcm9wb3NhbAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAOc2NoZW1hX3ZlcnNpb24AAAAAAAAAAAABAAAABA==",
        "AAAAAAAAAAAAAAAQcmVmdW5kX3Vuc2hpcHBlZAAAAAIAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAAAAAAIcmV2aXNpb24AAAAGAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAATY29uZmlybV9yZXBsYWNlbWVudAAAAAAFAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAACHJldmlzaW9uAAAABgAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAABBkYW1hZ2VkX3JlcGxhY2VkAAAABgAAAAAAAAAQbWlzc2luZ19yZXBsYWNlZAAAAAYAAAABAAAD6QAAB9AAAAAFQmF0Y2gAAAAAAAfQAAAABUVycm9yAAAA" ]),
      options
    )
  }
  public readonly fromJSON = {
    pay: this.txFromJSON<Result<Batch>>,
        agree: this.txFromJSON<Result<Order>>,
        token: this.txFromJSON<string>,
        create: this.txFromJSON<Result<Order>>,
        report: this.txFromJSON<Result<Batch>>,
        deliver: this.txFromJSON<Result<Batch>>,
        dispute: this.txFromJSON<Result<Batch>>,
        replace: this.txFromJSON<Result<Batch>>,
        resolve: this.txFromJSON<Result<Batch>>,
        get_batch: this.txFromJSON<Result<Batch>>,
        get_order: this.txFromJSON<Result<Order>>,
        get_proposal: this.txFromJSON<Result<RefundProposal>>,
        get_revision: this.txFromJSON<Result<BatchRevision>>,
        approve_refund: this.txFromJSON<Result<Order>>,
        propose_refund: this.txFromJSON<Result<RefundProposal>>,
        schema_version: this.txFromJSON<u32>,
        refund_unshipped: this.txFromJSON<Result<Order>>,
        confirm_replacement: this.txFromJSON<Result<Batch>>
  }
}
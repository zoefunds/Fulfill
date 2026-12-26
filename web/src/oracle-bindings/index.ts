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





export interface Claim {
  buyer_evidence: Option<Buffer>;
  buyer_manifest: Option<string>;
  quantity: u64;
  review_ends: u64;
  sequence: u64;
  supplier_evidence: Buffer;
  supplier_manifest: string;
}

export const Errors = {
  1: {message:"InvalidInput"},
  2: {message:"Overflow"},
  3: {message:"OrderExists"},
  4: {message:"OrderMissing"},
  5: {message:"DeliveryExists"},
  6: {message:"DeliveryMissing"},
  7: {message:"NotOpen"},
  8: {message:"Expired"},
  9: {message:"NotExpired"},
  10: {message:"ExcessQuantity"},
  11: {message:"InvalidSequence"},
  12: {message:"OracleNotEnabled"},
  13: {message:"VerdictUsed"},
  14: {message:"ClaimExists"},
  15: {message:"ClaimMissing"},
  16: {message:"ReviewOpen"},
  17: {message:"ReviewClosed"},
  18: {message:"ClaimMismatch"}
}


export interface Order {
  buyer: string;
  deposited: i128;
  expiry: u64;
  next_sequence: u64;
  quantity_accepted: u64;
  quantity_total: u64;
  refunded: i128;
  released: i128;
  status: Status;
  supplier: string;
  unit_price: i128;
}

export type Status = {tag: "Open", values: void} | {tag: "Completed", values: void} | {tag: "Refunded", values: void};



export interface Delivery {
  amount: i128;
  quantity: u64;
}






export interface OraclePolicy {
  min_review_seconds: u64;
  oracle: string;
}


export interface OracleReceipt {
  delivery_id: Buffer;
  order_id: Buffer;
  quantity: u64;
  sequence: u64;
}



export interface Client {
  /**
   * Construct and simulate a token transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  token: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a get_claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_claim: ({id, delivery_id}: {id: Buffer, delivery_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Option<Claim>>>

  /**
   * Construct and simulate a get_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_order: ({id}: {id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a get_oracle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_oracle: ({id}: {id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a open_claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The supplier commits an evidence manifest before review begins.
   */
  open_claim: ({id, delivery_id, sequence, quantity, supplier_manifest, review_ends}: {id: Buffer, delivery_id: Buffer, sequence: u64, quantity: u64, supplier_manifest: string, review_ends: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Claim>>>

  /**
   * Construct and simulate a create_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  create_order: ({id, buyer, supplier, quantity, unit_price, expiry}: {id: Buffer, buyer: string, supplier: string, quantity: u64, unit_price: i128, expiry: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a get_delivery transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_delivery: ({id, delivery_id}: {id: Buffer, delivery_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Delivery>>>

  /**
   * Construct and simulate a refund_expired transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  refund_expired: ({id}: {id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a accept_delivery transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  accept_delivery: ({id, delivery_id, sequence, quantity}: {id: Buffer, delivery_id: Buffer, sequence: u64, quantity: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a get_oracle_policy transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_oracle_policy: ({id}: {id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Option<OraclePolicy>>>

  /**
   * Construct and simulate a get_oracle_receipt transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_oracle_receipt: ({verdict_id}: {verdict_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Option<OracleReceipt>>>

  /**
   * Construct and simulate a accept_oracle_delivery transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A trusted oracle may attest one delivery per unique verdict ID.
   * It is responsible for verifying the final GenLayer decision and its binding.
   */
  accept_oracle_delivery: ({id, delivery_id, sequence, quantity, verdict_id}: {id: Buffer, delivery_id: Buffer, sequence: u64, quantity: u64, verdict_id: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a submit_counter_evidence transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The buyer may update their counterevidence until the review deadline.
   */
  submit_counter_evidence: ({id, delivery_id, buyer_manifest}: {id: Buffer, delivery_id: Buffer, buyer_manifest: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Claim>>>

  /**
   * Construct and simulate a create_order_with_oracle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Create an order that explicitly trusts a relayer to attest delivery verdicts.
   * The existing buyer-only create_order remains unchanged.
   */
  create_order_with_oracle: ({id, buyer, supplier, quantity, unit_price, expiry, oracle, min_review_seconds}: {id: Buffer, buyer: string, supplier: string, quantity: u64, unit_price: i128, expiry: u64, oracle: string, min_review_seconds: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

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
      new ContractSpec([ "AAAAAQAAAAAAAAAAAAAABUNsYWltAAAAAAAABwAAAAAAAAAOYnV5ZXJfZXZpZGVuY2UAAAAAA+gAAAPuAAAAIAAAAAAAAAAOYnV5ZXJfbWFuaWZlc3QAAAAAA+gAAAAQAAAAAAAAAAhxdWFudGl0eQAAAAYAAAAAAAAAC3Jldmlld19lbmRzAAAAAAYAAAAAAAAACHNlcXVlbmNlAAAABgAAAAAAAAARc3VwcGxpZXJfZXZpZGVuY2UAAAAAAAPuAAAAIAAAAAAAAAARc3VwcGxpZXJfbWFuaWZlc3QAAAAAAAAQ",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAEgAAAAAAAAAMSW52YWxpZElucHV0AAAAAQAAAAAAAAAIT3ZlcmZsb3cAAAACAAAAAAAAAAtPcmRlckV4aXN0cwAAAAADAAAAAAAAAAxPcmRlck1pc3NpbmcAAAAEAAAAAAAAAA5EZWxpdmVyeUV4aXN0cwAAAAAABQAAAAAAAAAPRGVsaXZlcnlNaXNzaW5nAAAAAAYAAAAAAAAAB05vdE9wZW4AAAAABwAAAAAAAAAHRXhwaXJlZAAAAAAIAAAAAAAAAApOb3RFeHBpcmVkAAAAAAAJAAAAAAAAAA5FeGNlc3NRdWFudGl0eQAAAAAACgAAAAAAAAAPSW52YWxpZFNlcXVlbmNlAAAAAAsAAAAAAAAAEE9yYWNsZU5vdEVuYWJsZWQAAAAMAAAAAAAAAAtWZXJkaWN0VXNlZAAAAAANAAAAAAAAAAtDbGFpbUV4aXN0cwAAAAAOAAAAAAAAAAxDbGFpbU1pc3NpbmcAAAAPAAAAAAAAAApSZXZpZXdPcGVuAAAAAAAQAAAAAAAAAAxSZXZpZXdDbG9zZWQAAAARAAAAAAAAAA1DbGFpbU1pc21hdGNoAAAAAAAAEg==",
        "AAAAAQAAAAAAAAAAAAAABU9yZGVyAAAAAAAACwAAAAAAAAAFYnV5ZXIAAAAAAAATAAAAAAAAAAlkZXBvc2l0ZWQAAAAAAAALAAAAAAAAAAZleHBpcnkAAAAAAAYAAAAAAAAADW5leHRfc2VxdWVuY2UAAAAAAAAGAAAAAAAAABFxdWFudGl0eV9hY2NlcHRlZAAAAAAAAAYAAAAAAAAADnF1YW50aXR5X3RvdGFsAAAAAAAGAAAAAAAAAAhyZWZ1bmRlZAAAAAsAAAAAAAAACHJlbGVhc2VkAAAACwAAAAAAAAAGc3RhdHVzAAAAAAfQAAAABlN0YXR1cwAAAAAAAAAAAAhzdXBwbGllcgAAABMAAAAAAAAACnVuaXRfcHJpY2UAAAAAAAs=",
        "AAAAAAAAAAAAAAAFdG9rZW4AAAAAAAAAAAAAAQAAABM=",
        "AAAAAgAAAAAAAAAAAAAABlN0YXR1cwAAAAAAAwAAAAAAAAAAAAAABE9wZW4AAAAAAAAAAAAAAAlDb21wbGV0ZWQAAAAAAAAAAAAAAAAAAAhSZWZ1bmRlZA==",
        "AAAABQAAAAAAAAAAAAAABkZ1bmRlZAAAAAAAAgAAAAZmdW5kZWQAAAAAAAJ2MQAAAAAAAwAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAAIcXVhbnRpdHkAAAAGAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAAAQAAAAAAAAAAAAAACERlbGl2ZXJ5AAAAAgAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAhxdWFudGl0eQAAAAY=",
        "AAAABQAAAAAAAAAAAAAACEFjY2VwdGVkAAAAAgAAAAhhY2NlcHRlZAAAAAJ2MQAAAAAABAAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAALZGVsaXZlcnlfaWQAAAAD7gAAACAAAAABAAAAAAAAAAhxdWFudGl0eQAAAAYAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAACFJlZnVuZGVkAAAAAgAAAAhyZWZ1bmRlZAAAAAJ2MQAAAAAAAgAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAAAAAAAAAAAAAJZ2V0X2NsYWltAAAAAAAAAgAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAAAAAAtkZWxpdmVyeV9pZAAAAAPuAAAAIAAAAAEAAAPoAAAH0AAAAAVDbGFpbQAAAA==",
        "AAAAAAAAAAAAAAAJZ2V0X29yZGVyAAAAAAAAAQAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAABQAAAAAAAAAAAAAACUNvbXBsZXRlZAAAAAAAAAIAAAAJY29tcGxldGVkAAAAAAAAAnYxAAAAAAACAAAAAAAAAAJpZAAAAAAD7gAAACAAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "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",
        "AAAAAAAAAAAAAAASZ2V0X29yYWNsZV9yZWNlaXB0AAAAAAABAAAAAAAAAAp2ZXJkaWN0X2lkAAAAAAPuAAAAIAAAAAEAAAPoAAAH0AAAAA1PcmFjbGVSZWNlaXB0AAAA",
        "AAAAAAAAAIxBIHRydXN0ZWQgb3JhY2xlIG1heSBhdHRlc3Qgb25lIGRlbGl2ZXJ5IHBlciB1bmlxdWUgdmVyZGljdCBJRC4KSXQgaXMgcmVzcG9uc2libGUgZm9yIHZlcmlmeWluZyB0aGUgZmluYWwgR2VuTGF5ZXIgZGVjaXNpb24gYW5kIGl0cyBiaW5kaW5nLgAAABZhY2NlcHRfb3JhY2xlX2RlbGl2ZXJ5AAAAAAAFAAAAAAAAAAJpZAAAAAAD7gAAACAAAAAAAAAAC2RlbGl2ZXJ5X2lkAAAAA+4AAAAgAAAAAAAAAAhzZXF1ZW5jZQAAAAYAAAAAAAAACHF1YW50aXR5AAAABgAAAAAAAAAKdmVyZGljdF9pZAAAAAAD7gAAACAAAAABAAAD6QAAB9AAAAAFT3JkZXIAAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAEVUaGUgYnV5ZXIgbWF5IHVwZGF0ZSB0aGVpciBjb3VudGVyZXZpZGVuY2UgdW50aWwgdGhlIHJldmlldyBkZWFkbGluZS4AAAAAAAAXc3VibWl0X2NvdW50ZXJfZXZpZGVuY2UAAAAAAwAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAAAAAAtkZWxpdmVyeV9pZAAAAAPuAAAAIAAAAAAAAAAOYnV5ZXJfbWFuaWZlc3QAAAAAABAAAAABAAAD6QAAB9AAAAAFQ2xhaW0AAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAIVDcmVhdGUgYW4gb3JkZXIgdGhhdCBleHBsaWNpdGx5IHRydXN0cyBhIHJlbGF5ZXIgdG8gYXR0ZXN0IGRlbGl2ZXJ5IHZlcmRpY3RzLgpUaGUgZXhpc3RpbmcgYnV5ZXItb25seSBjcmVhdGVfb3JkZXIgcmVtYWlucyB1bmNoYW5nZWQuAAAAAAAAGGNyZWF0ZV9vcmRlcl93aXRoX29yYWNsZQAAAAgAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAAAAAAFYnV5ZXIAAAAAAAATAAAAAAAAAAhzdXBwbGllcgAAABMAAAAAAAAACHF1YW50aXR5AAAABgAAAAAAAAAKdW5pdF9wcmljZQAAAAAACwAAAAAAAAAGZXhwaXJ5AAAAAAAGAAAAAAAAAAZvcmFjbGUAAAAAABMAAAAAAAAAEm1pbl9yZXZpZXdfc2Vjb25kcwAAAAAABgAAAAEAAAPpAAAH0AAAAAVPcmRlcgAAAAAAB9AAAAAFRXJyb3IAAAA=" ]),
      options
    )
  }
  public readonly fromJSON = {
    token: this.txFromJSON<string>,
        get_claim: this.txFromJSON<Option<Claim>>,
        get_order: this.txFromJSON<Result<Order>>,
        get_oracle: this.txFromJSON<Option<string>>,
        open_claim: this.txFromJSON<Result<Claim>>,
        create_order: this.txFromJSON<Result<Order>>,
        get_delivery: this.txFromJSON<Result<Delivery>>,
        refund_expired: this.txFromJSON<Result<Order>>,
        accept_delivery: this.txFromJSON<Result<Order>>,
        get_oracle_policy: this.txFromJSON<Option<OraclePolicy>>,
        get_oracle_receipt: this.txFromJSON<Option<OracleReceipt>>,
        accept_oracle_delivery: this.txFromJSON<Result<Order>>,
        submit_counter_evidence: this.txFromJSON<Result<Claim>>,
        create_order_with_oracle: this.txFromJSON<Result<Order>>
  }
}
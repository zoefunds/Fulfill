import {Order, Error, Delivery, ContractEvent} from './types.js';
import {Result, Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address, xdr} from '@stellar/stellar-sdk';

export interface Client {
  token(options?: MethodOptions): Promise<AssembledTransaction<string>>;
  get_order(args: { id: Uint8Array }, options?: MethodOptions): Promise<AssembledTransaction<Result<Order, Error>>>;
  create_order(args: { id: Uint8Array; buyer: string | Address; supplier: string | Address; quantity: bigint; unit_price: bigint; expiry: bigint }, options?: MethodOptions): Promise<AssembledTransaction<Result<Order, Error>>>;
  get_delivery(args: { id: Uint8Array; delivery_id: Uint8Array }, options?: MethodOptions): Promise<AssembledTransaction<Result<Delivery, Error>>>;
  refund_expired(args: { id: Uint8Array }, options?: MethodOptions): Promise<AssembledTransaction<Result<Order, Error>>>;
  accept_delivery(args: { id: Uint8Array; delivery_id: Uint8Array; sequence: bigint; quantity: bigint }, options?: MethodOptions): Promise<AssembledTransaction<Result<Order, Error>>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAACwAAAAAAAAAMSW52YWxpZElucHV0AAAAAQAAAAAAAAAIT3ZlcmZsb3cAAAACAAAAAAAAAAtPcmRlckV4aXN0cwAAAAADAAAAAAAAAAxPcmRlck1pc3NpbmcAAAAEAAAAAAAAAA5EZWxpdmVyeUV4aXN0cwAAAAAABQAAAAAAAAAPRGVsaXZlcnlNaXNzaW5nAAAAAAYAAAAAAAAAB05vdE9wZW4AAAAABwAAAAAAAAAHRXhwaXJlZAAAAAAIAAAAAAAAAApOb3RFeHBpcmVkAAAAAAAJAAAAAAAAAA5FeGNlc3NRdWFudGl0eQAAAAAACgAAAAAAAAAPSW52YWxpZFNlcXVlbmNlAAAAAAs=", "AAAAAQAAAAAAAAAAAAAABU9yZGVyAAAAAAAACwAAAAAAAAAFYnV5ZXIAAAAAAAATAAAAAAAAAAlkZXBvc2l0ZWQAAAAAAAALAAAAAAAAAAZleHBpcnkAAAAAAAYAAAAAAAAADW5leHRfc2VxdWVuY2UAAAAAAAAGAAAAAAAAABFxdWFudGl0eV9hY2NlcHRlZAAAAAAAAAYAAAAAAAAADnF1YW50aXR5X3RvdGFsAAAAAAAGAAAAAAAAAAhyZWZ1bmRlZAAAAAsAAAAAAAAACHJlbGVhc2VkAAAACwAAAAAAAAAGc3RhdHVzAAAAAAfQAAAABlN0YXR1cwAAAAAAAAAAAAhzdXBwbGllcgAAABMAAAAAAAAACnVuaXRfcHJpY2UAAAAAAAs=", "AAAAAAAAAAAAAAAFdG9rZW4AAAAAAAAAAAAAAQAAABM=", "AAAAAgAAAAAAAAAAAAAABlN0YXR1cwAAAAAAAwAAAAAAAAAAAAAABE9wZW4AAAAAAAAAAAAAAAlDb21wbGV0ZWQAAAAAAAAAAAAAAAAAAAhSZWZ1bmRlZA==", "AAAABQAAAAAAAAAAAAAABkZ1bmRlZAAAAAAAAgAAAAZmdW5kZWQAAAAAAAJ2MQAAAAAAAwAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAAIcXVhbnRpdHkAAAAGAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=", "AAAAAQAAAAAAAAAAAAAACERlbGl2ZXJ5AAAAAgAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAhxdWFudGl0eQAAAAY=", "AAAABQAAAAAAAAAAAAAACEFjY2VwdGVkAAAAAgAAAAhhY2NlcHRlZAAAAAJ2MQAAAAAABAAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAALZGVsaXZlcnlfaWQAAAAD7gAAACAAAAABAAAAAAAAAAhxdWFudGl0eQAAAAYAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAABQAAAAAAAAAAAAAACFJlZnVuZGVkAAAAAgAAAAhyZWZ1bmRlZAAAAAJ2MQAAAAAAAgAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=", "AAAAAAAAAAAAAAAJZ2V0X29yZGVyAAAAAAAAAQAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA==", "AAAABQAAAAAAAAAAAAAACUNvbXBsZXRlZAAAAAAAAAIAAAAJY29tcGxldGVkAAAAAAAAAnYxAAAAAAACAAAAAAAAAAJpZAAAAAAD7gAAACAAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==", "AAAAAAAAAAAAAAAMY3JlYXRlX29yZGVyAAAABgAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAAAAAAVidXllcgAAAAAAABMAAAAAAAAACHN1cHBsaWVyAAAAEwAAAAAAAAAIcXVhbnRpdHkAAAAGAAAAAAAAAAp1bml0X3ByaWNlAAAAAAALAAAAAAAAAAZleHBpcnkAAAAAAAYAAAABAAAD6QAAB9AAAAAFT3JkZXIAAAAAAAfQAAAABUVycm9yAAAA", "AAAAAAAAAAAAAAAMZ2V0X2RlbGl2ZXJ5AAAAAgAAAAAAAAACaWQAAAAAA+4AAAAgAAAAAAAAAAtkZWxpdmVyeV9pZAAAAAPuAAAAIAAAAAEAAAPpAAAH0AAAAAhEZWxpdmVyeQAAB9AAAAAFRXJyb3IAAAA=", "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAEAAAAAAAAABXRva2VuAAAAAAAAEwAAAAA=", "AAAAAAAAAAAAAAAOcmVmdW5kX2V4cGlyZWQAAAAAAAEAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAEAAAPpAAAH0AAAAAVPcmRlcgAAAAAAB9AAAAAFRXJyb3IAAAA=", "AAAAAAAAAAAAAAAPYWNjZXB0X2RlbGl2ZXJ5AAAAAAQAAAAAAAAAAmlkAAAAAAPuAAAAIAAAAAAAAAALZGVsaXZlcnlfaWQAAAAD7gAAACAAAAAAAAAACHNlcXVlbmNlAAAABgAAAAAAAAAIcXVhbnRpdHkAAAAGAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA=="]),
      options
    );
  }

   static deploy<T = Client>(args: { token: string | Address }, options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(args, options);
  }
  public readonly fromJson = {
    token : this.txFromJson<string>,  get_order : this.txFromJson<Result<Order, Error>>,  create_order : this.txFromJson<Result<Order, Error>>,  get_delivery : this.txFromJson<Result<Delivery, Error>>,  refund_expired : this.txFromJson<Result<Order, Error>>,  accept_delivery : this.txFromJson<Result<Order, Error>>
  };

  /** @deprecated Use fromJson instead. */
  public readonly fromJSON = this.fromJson;

  /**
   * Parse a raw contract event (topics + data) into a typed {@link ContractEvent}.
   */
  parseEvent(topics: xdr.ScVal[] | string[], data: xdr.ScVal | string): ContractEvent | undefined {
    return this.spec.parseEvent(topics, data) as ContractEvent | undefined;
  }
  /**
   * Build a topics filter row for the "Funded" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  fundedEventFilter(topicValues?: { id?: Uint8Array }): string[] {
    return this.spec.eventTopicFilter("Funded", topicValues);
  }
  /**
   * Build a topics filter row for the "Accepted" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  acceptedEventFilter(topicValues?: { id?: Uint8Array; delivery_id?: Uint8Array }): string[] {
    return this.spec.eventTopicFilter("Accepted", topicValues);
  }
  /**
   * Build a topics filter row for the "Refunded" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  refundedEventFilter(topicValues?: { id?: Uint8Array }): string[] {
    return this.spec.eventTopicFilter("Refunded", topicValues);
  }
  /**
   * Build a topics filter row for the "Completed" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  completedEventFilter(topicValues?: { id?: Uint8Array }): string[] {
    return this.spec.eventTopicFilter("Completed", topicValues);
  }
}
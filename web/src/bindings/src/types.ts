import {Address} from '@stellar/stellar-sdk';

    /**
 * Error Enum: Error
 */
export const Error = {
  1 : { message: "InvalidInput" },
  2 : { message: "Overflow" },
  3 : { message: "OrderExists" },
  4 : { message: "OrderMissing" },
  5 : { message: "DeliveryExists" },
  6 : { message: "DeliveryMissing" },
  7 : { message: "NotOpen" },
  8 : { message: "Expired" },
  9 : { message: "NotExpired" },
  10 : { message: "ExcessQuantity" },
  11 : { message: "InvalidSequence" }
}

/**
 * Struct: Order
 */
export interface Order {
  buyer: string;
  deposited: bigint;
  expiry: bigint;
  next_sequence: bigint;
  quantity_accepted: bigint;
  quantity_total: bigint;
  refunded: bigint;
  released: bigint;
  status: Status;
  supplier: string;
  unit_price: bigint;
}

/**
 * Union: Status
 */
 export type Status =
  { tag: "Open"; values: void } |
  { tag: "Completed"; values: void } |
  { tag: "Refunded"; values: void };

/**
 * Event: Funded
 */
export interface FundedEvent {
  name: "Funded";
  data: {
    id: Uint8Array;
    quantity?: bigint;
    amount?: bigint;
  };
}

/**
 * Struct: Delivery
 */
export interface Delivery {
  amount: bigint;
  quantity: bigint;
}

/**
 * Event: Accepted
 */
export interface AcceptedEvent {
  name: "Accepted";
  data: {
    id: Uint8Array;
    delivery_id: Uint8Array;
    quantity?: bigint;
    amount?: bigint;
  };
}

/**
 * Event: Refunded
 */
export interface RefundedEvent {
  name: "Refunded";
  data: {
    id: Uint8Array;
    amount?: bigint;
  };
}

/**
 * Event: Completed
 */
export interface CompletedEvent {
  name: "Completed";
  data: {
    id: Uint8Array;
    amount?: bigint;
  };
}
    export type ContractEvent = FundedEvent | AcceptedEvent | RefundedEvent | CompletedEvent;
    
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN, Env,
};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
    Completed,
    Refunded,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub buyer: Address,
    pub supplier: Address,
    pub quantity_total: u64,
    pub unit_price: i128,
    pub quantity_accepted: u64,
    pub next_sequence: u64,
    pub deposited: i128,
    pub released: i128,
    pub refunded: i128,
    pub expiry: u64,
    pub status: Status,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Delivery {
    pub quantity: u64,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OracleReceipt {
    pub order_id: BytesN<32>,
    pub delivery_id: BytesN<32>,
    pub sequence: u64,
    pub quantity: u64,
}

#[contracttype]
enum Key {
    Token,
    Order(BytesN<32>),
    Delivery(BytesN<32>, BytesN<32>),
    Oracle(BytesN<32>),
    Verdict(BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    InvalidInput = 1,
    Overflow = 2,
    OrderExists = 3,
    OrderMissing = 4,
    DeliveryExists = 5,
    DeliveryMissing = 6,
    NotOpen = 7,
    Expired = 8,
    NotExpired = 9,
    ExcessQuantity = 10,
    InvalidSequence = 11,
    OracleNotEnabled = 12,
    VerdictUsed = 13,
}

#[contractevent(topics = ["funded", "v1"])]
pub struct Funded {
    #[topic]
    pub id: BytesN<32>,
    pub quantity: u64,
    pub amount: i128,
}
#[contractevent(topics = ["accepted", "v1"])]
pub struct Accepted {
    #[topic]
    pub id: BytesN<32>,
    #[topic]
    pub delivery_id: BytesN<32>,
    pub quantity: u64,
    pub amount: i128,
}
#[contractevent(topics = ["oracle_accepted", "v1"])]
pub struct OracleAccepted {
    #[topic]
    pub id: BytesN<32>,
    #[topic]
    pub verdict_id: BytesN<32>,
    pub delivery_id: BytesN<32>,
    pub quantity: u64,
}
#[contractevent(topics = ["completed", "v1"])]
pub struct Completed {
    #[topic]
    pub id: BytesN<32>,
    pub amount: i128,
}
#[contractevent(topics = ["refunded", "v1"])]
pub struct Refunded {
    #[topic]
    pub id: BytesN<32>,
    pub amount: i128,
}

#[contract]
pub struct Fulfill;

// Persistent data is never deleted. An archived entry must be restored by the
// transaction footprint or the host rejects the transaction before execution.
// Renew active entries on access; clients must support simulation and restoration.
const TTL_THRESHOLD: u32 = 100_000;
const TTL_EXTEND_TO: u32 = 500_000;
fn bump(env: &Env, key: &Key) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}
fn order(env: &Env, id: &BytesN<32>) -> Result<Order, Error> {
    let key = Key::Order(id.clone());
    let value = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::OrderMissing)?;
    bump(env, &key);
    Ok(value)
}
fn token_address(env: &Env) -> Address {
    env.storage().instance().get(&Key::Token).unwrap()
}
fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn settle_delivery(
    env: &Env,
    id: BytesN<32>,
    delivery_id: BytesN<32>,
    sequence: u64,
    quantity: u64,
    mut o: Order,
) -> Result<Order, Error> {
    if o.status != Status::Open {
        return Err(Error::NotOpen);
    }
    if env.ledger().timestamp() >= o.expiry {
        return Err(Error::Expired);
    }
    if quantity == 0 {
        return Err(Error::InvalidInput);
    }
    let key = Key::Delivery(id.clone(), delivery_id.clone());
    if env.storage().persistent().has(&key) {
        return Err(Error::DeliveryExists);
    }
    if sequence != o.next_sequence {
        return Err(Error::InvalidSequence);
    }
    let accepted = o
        .quantity_accepted
        .checked_add(quantity)
        .ok_or(Error::Overflow)?;
    if accepted > o.quantity_total {
        return Err(Error::ExcessQuantity);
    }
    let amount = (quantity as i128)
        .checked_mul(o.unit_price)
        .ok_or(Error::Overflow)?;
    o.quantity_accepted = accepted;
    o.next_sequence = o.next_sequence.checked_add(1).ok_or(Error::Overflow)?;
    o.released = o.released.checked_add(amount).ok_or(Error::Overflow)?;
    if accepted == o.quantity_total {
        o.status = Status::Completed;
    }
    env.storage()
        .persistent()
        .set(&key, &Delivery { quantity, amount });
    bump(env, &key);
    let order_key = Key::Order(id.clone());
    env.storage().persistent().set(&order_key, &o);
    bump(env, &order_key);
    bump_instance(env);
    token::Client::new(env, &token_address(env)).transfer(
        &env.current_contract_address(),
        &o.supplier,
        &amount,
    );
    Accepted {
        id: id.clone(),
        delivery_id,
        quantity,
        amount,
    }
    .publish(env);
    if o.status == Status::Completed {
        Completed {
            id,
            amount: o.released,
        }
        .publish(env);
    }
    Ok(o)
}

#[contractimpl]
impl Fulfill {
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&Key::Token, &token);
    }
    pub fn token(env: Env) -> Address {
        bump_instance(&env);
        token_address(&env)
    }
    pub fn create_order(
        env: Env,
        id: BytesN<32>,
        buyer: Address,
        supplier: Address,
        quantity: u64,
        unit_price: i128,
        expiry: u64,
    ) -> Result<Order, Error> {
        buyer.require_auth();
        if buyer == supplier
            || quantity == 0
            || unit_price <= 0
            || expiry <= env.ledger().timestamp()
        {
            return Err(Error::InvalidInput);
        }
        let amount = (quantity as i128)
            .checked_mul(unit_price)
            .ok_or(Error::Overflow)?;
        let key = Key::Order(id.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::OrderExists);
        }
        let o = Order {
            buyer: buyer.clone(),
            supplier,
            quantity_total: quantity,
            unit_price,
            quantity_accepted: 0,
            next_sequence: 0,
            deposited: amount,
            released: 0,
            refunded: 0,
            expiry,
            status: Status::Open,
        };
        token::Client::new(&env, &token_address(&env)).transfer(
            &buyer,
            &env.current_contract_address(),
            &amount,
        );
        env.storage().persistent().set(&key, &o);
        bump(&env, &key);
        bump_instance(&env);
        Funded {
            id,
            quantity,
            amount,
        }
        .publish(&env);
        Ok(o)
    }
    pub fn accept_delivery(
        env: Env,
        id: BytesN<32>,
        delivery_id: BytesN<32>,
        sequence: u64,
        quantity: u64,
    ) -> Result<Order, Error> {
        let o = order(&env, &id)?;
        o.buyer.require_auth();
        settle_delivery(&env, id, delivery_id, sequence, quantity, o)
    }
    /// Create an order that explicitly trusts a relayer to attest delivery verdicts.
    /// The existing buyer-only create_order remains unchanged.
    pub fn create_order_with_oracle(
        env: Env,
        id: BytesN<32>,
        buyer: Address,
        supplier: Address,
        quantity: u64,
        unit_price: i128,
        expiry: u64,
        oracle: Address,
    ) -> Result<Order, Error> {
        let o = Self::create_order(
            env.clone(),
            id.clone(),
            buyer,
            supplier,
            quantity,
            unit_price,
            expiry,
        )?;
        let key = Key::Oracle(id);
        env.storage().persistent().set(&key, &oracle);
        bump(&env, &key);
        Ok(o)
    }
    /// A trusted oracle may attest one delivery per unique verdict ID.
    /// It is responsible for verifying the final GenLayer decision and its binding.
    pub fn accept_oracle_delivery(
        env: Env,
        id: BytesN<32>,
        delivery_id: BytesN<32>,
        sequence: u64,
        quantity: u64,
        verdict_id: BytesN<32>,
    ) -> Result<Order, Error> {
        let o = order(&env, &id)?;
        let oracle_key = Key::Oracle(id.clone());
        let oracle: Address = env
            .storage()
            .persistent()
            .get(&oracle_key)
            .ok_or(Error::OracleNotEnabled)?;
        oracle.require_auth();
        let verdict_key = Key::Verdict(verdict_id.clone());
        if env.storage().persistent().has(&verdict_key) {
            return Err(Error::VerdictUsed);
        }
        let settled =
            settle_delivery(&env, id.clone(), delivery_id.clone(), sequence, quantity, o)?;
        env.storage().persistent().set(
            &verdict_key,
            &OracleReceipt {
                order_id: id.clone(),
                delivery_id: delivery_id.clone(),
                sequence,
                quantity,
            },
        );
        bump(&env, &verdict_key);
        bump(&env, &oracle_key);
        OracleAccepted {
            id,
            verdict_id,
            delivery_id,
            quantity,
        }
        .publish(&env);
        Ok(settled)
    }
    pub fn get_oracle(env: Env, id: BytesN<32>) -> Option<Address> {
        let key = Key::Oracle(id);
        let result = env.storage().persistent().get(&key);
        if result.is_some() {
            bump(&env, &key);
        }
        result
    }
    pub fn get_oracle_receipt(env: Env, verdict_id: BytesN<32>) -> Option<OracleReceipt> {
        let key = Key::Verdict(verdict_id);
        let result = env.storage().persistent().get(&key);
        if result.is_some() {
            bump(&env, &key);
        }
        result
    }
    pub fn refund_expired(env: Env, id: BytesN<32>) -> Result<Order, Error> {
        let mut o = order(&env, &id)?;
        o.buyer.require_auth();
        if o.status != Status::Open {
            return Err(Error::NotOpen);
        }
        if env.ledger().timestamp() < o.expiry {
            return Err(Error::NotExpired);
        }
        let amount = o
            .deposited
            .checked_sub(o.released)
            .and_then(|v| v.checked_sub(o.refunded))
            .ok_or(Error::Overflow)?;
        o.refunded = amount;
        o.status = Status::Refunded;
        let key = Key::Order(id.clone());
        env.storage().persistent().set(&key, &o);
        bump(&env, &key);
        bump_instance(&env);
        token::Client::new(&env, &token_address(&env)).transfer(
            &env.current_contract_address(),
            &o.buyer,
            &amount,
        );
        Refunded { id, amount }.publish(&env);
        Ok(o)
    }
    pub fn get_order(env: Env, id: BytesN<32>) -> Result<Order, Error> {
        bump_instance(&env);
        order(&env, &id)
    }
    pub fn get_delivery(
        env: Env,
        id: BytesN<32>,
        delivery_id: BytesN<32>,
    ) -> Result<Delivery, Error> {
        bump_instance(&env);
        let key = Key::Delivery(id, delivery_id);
        let result = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::DeliveryMissing)?;
        bump(&env, &key);
        Ok(result)
    }
}

#[cfg(test)]
mod test;

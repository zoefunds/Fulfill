#![no_std]
use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, xdr::ToXdr, Address,
    BytesN, Env, String, Vec,
};
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
    Completed,
    Refunded,
}
#[contracttype]
#[derive(Clone)]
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
#[contractclient(name = "SettlementClient")]
pub trait Settlement {
    fn get_order(env: Env, id: BytesN<32>) -> Order;
    fn accept_delivery(
        env: Env,
        id: BytesN<32>,
        delivery_id: BytesN<32>,
        sequence: u64,
        quantity: u64,
    ) -> Order;
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Batch {
    pub index: u32,
    pub revision: u32,
    pub label: String,
    pub sent: u64,
    pub received: u64,
    pub damaged: u64,
    pub missing: u64,
    pub awaiting: u64,
    pub paid: u64,
    pub expected_at: u64,
    pub reason: u32,
    pub response: u32,
    pub updated_at: u64,
    pub author: Address,
    pub action: u32,
    pub delivery: Option<BytesN<32>>,
}
#[contracttype]
#[derive(Clone, Default)]
pub struct Summary {
    pub count: u32,
    pub allocated: u64,
    pub paid: u64,
}
#[contracttype]
#[derive(Clone)]
enum Key {
    Core,
    Summary(BytesN<32>),
    Batch(BytesN<32>, u32),
    Revision(BytesN<32>, u32, u32),
}
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    Invalid = 1,
    Missing = 2,
    Stale = 3,
    Capacity = 4,
    Closed = 5,
    NothingToPay = 6,
}
#[contract]
pub struct DeliveryLedger;
fn read<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key) -> Option<T> {
    let v = env.storage().persistent().get(key);
    if v.is_some() {
        env.storage().persistent().extend_ttl(key, 100_000, 500_000);
    }
    v
}
fn put<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &T) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, 100_000, 500_000);
}
fn core(env: &Env) -> Address {
    env.storage().instance().extend_ttl(100_000, 500_000);
    env.storage().instance().get(&Key::Core).unwrap()
}
fn order(env: &Env, id: &BytesN<32>) -> Order {
    SettlementClient::new(env, &core(env)).get_order(id)
}
fn batch(env: &Env, id: &BytesN<32>, index: u32, revision: u32) -> Result<Batch, Error> {
    let b: Batch = read(env, &Key::Batch(id.clone(), index)).ok_or(Error::Missing)?;
    if b.revision != revision {
        return Err(Error::Stale);
    }
    Ok(b)
}
fn save(env: &Env, id: &BytesN<32>, b: &mut Batch) -> Result<(), Error> {
    if b.revision >= 500 {
        return Err(Error::Capacity);
    }
    b.revision += 1;
    b.updated_at = env.ledger().timestamp();
    put(env, &Key::Batch(id.clone(), b.index), b);
    put(env, &Key::Revision(id.clone(), b.index, b.revision), b);
    Ok(())
}
#[contractimpl]
impl DeliveryLedger {
    pub fn __constructor(env: Env, settlement: Address) {
        env.storage().instance().set(&Key::Core, &settlement);
    }
    pub fn settlement(env: Env) -> Address {
        core(&env)
    }
    pub fn summary(env: Env, id: BytesN<32>) -> Summary {
        read(&env, &Key::Summary(id)).unwrap_or_default()
    }
    pub fn batches(env: Env, id: BytesN<32>, start: u32) -> Vec<Batch> {
        let s = Self::summary(env.clone(), id.clone());
        let mut rows = Vec::new(&env);
        for i in start..start.saturating_add(10).min(s.count) {
            rows.push_back(read(&env, &Key::Batch(id.clone(), i)).unwrap());
        }
        rows
    }
    pub fn revision(env: Env, id: BytesN<32>, index: u32, revision: u32) -> Result<Batch, Error> {
        read(&env, &Key::Revision(id, index, revision)).ok_or(Error::Missing)
    }
    pub fn record_batch(
        env: Env,
        id: BytesN<32>,
        index: u32,
        label: String,
        quantity: u64,
        expected_at: u64,
    ) -> Result<Batch, Error> {
        let o = order(&env, &id);
        o.supplier.require_auth();
        if o.status != Status::Open || env.ledger().timestamp() >= o.expiry {
            return Err(Error::Closed);
        }
        let mut s = Self::summary(env.clone(), id.clone());
        if index != s.count {
            return Err(Error::Stale);
        }
        if s.count >= 100
            || quantity == 0
            || label.len() == 0
            || label.len() > 80
            || expected_at <= env.ledger().timestamp()
            || expected_at > o.expiry
        {
            return Err(Error::Invalid);
        }
        s.allocated = s.allocated.checked_add(quantity).ok_or(Error::Capacity)?;
        if s.allocated > o.quantity_total {
            return Err(Error::Capacity);
        }
        let mut b = Batch {
            index,
            revision: 0,
            label,
            sent: quantity,
            received: 0,
            damaged: 0,
            missing: 0,
            awaiting: quantity,
            paid: 0,
            expected_at,
            reason: 0,
            response: 0,
            updated_at: 0,
            author: o.supplier,
            action: 0,
            delivery: None,
        };
        save(&env, &id, &mut b)?;
        s.count += 1;
        put(&env, &Key::Summary(id), &s);
        Ok(b)
    }
    // Received means buyer-approved usable units. Categories are mutually exclusive.
    pub fn reconcile(
        env: Env,
        id: BytesN<32>,
        index: u32,
        revision: u32,
        received: u64,
        damaged: u64,
        missing: u64,
        awaiting: u64,
        reason: u32,
    ) -> Result<Batch, Error> {
        let o = order(&env, &id);
        o.buyer.require_auth();
        let mut b = batch(&env, &id, index, revision)?;
        let total = received
            .checked_add(damaged)
            .and_then(|v| v.checked_add(missing))
            .and_then(|v| v.checked_add(awaiting))
            .ok_or(Error::Invalid)?;
        if total != b.sent
            || received < b.paid
            || reason > 4
            || ((damaged > 0 || missing > 0) && reason == 0)
        {
            return Err(Error::Invalid);
        }
        b.received = received;
        b.damaged = damaged;
        b.missing = missing;
        b.awaiting = awaiting;
        b.reason = reason;
        b.author = o.buyer;
        b.action = 1;
        b.delivery = None;
        save(&env, &id, &mut b)?;
        Ok(b)
    }
    // Supplier responses are proposals, not buyer acceptance or financial authority.
    pub fn respond(
        env: Env,
        id: BytesN<32>,
        index: u32,
        revision: u32,
        response: u32,
        expected_at: u64,
    ) -> Result<Batch, Error> {
        let o = order(&env, &id);
        o.supplier.require_auth();
        let mut b = batch(&env, &id, index, revision)?;
        if response < 1
            || response > 4
            || expected_at > o.expiry
            || expected_at <= env.ledger().timestamp()
        {
            return Err(Error::Invalid);
        }
        b.response = response;
        b.expected_at = expected_at;
        b.author = o.supplier;
        b.action = 2;
        b.delivery = None;
        save(&env, &id, &mut b)?;
        Ok(b)
    }
    pub fn pay_batch(
        env: Env,
        id: BytesN<32>,
        index: u32,
        revision: u32,
        sequence: u64,
    ) -> Result<Batch, Error> {
        let o = order(&env, &id);
        o.buyer.require_auth();
        let mut b = batch(&env, &id, index, revision)?;
        let quantity = b.received.checked_sub(b.paid).ok_or(Error::Invalid)?;
        if quantity == 0 {
            return Err(Error::NothingToPay);
        }
        // Domain-scoped deterministic delivery ID plus core sequence prevents replay.
        let delivery: BytesN<32> = env
            .crypto()
            .sha256(&(env.current_contract_address(), id.clone(), index, revision).to_xdr(&env))
            .into();
        SettlementClient::new(&env, &core(&env))
            .accept_delivery(&id, &delivery, &sequence, &quantity);
        let mut s = Self::summary(env.clone(), id.clone());
        s.paid = s.paid.checked_add(quantity).ok_or(Error::Capacity)?;
        b.paid = b.received;
        b.author = o.buyer;
        b.action = 3;
        b.delivery = Some(delivery);
        save(&env, &id, &mut b)?;
        put(&env, &Key::Summary(id), &s);
        Ok(b)
    }
}
#[cfg(test)]
mod test;

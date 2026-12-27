#![no_std]
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, xdr::ToXdr, Address,
    BytesN, Env, String,
};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub buyer: Address,
    pub supplier: Address,
    pub arbitrator: Address,
    pub quantity: u64,
    pub unit_price: i128,
    pub accept_by: u64,
    pub ship_by: u64,
    pub inspection_seconds: u64,
    pub arbitration_seconds: u64,
    // Supplier share in basis points; buyer gets the exact remainder.
    pub fallback_supplier_bps: u32,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub terms: Terms,
    pub agreed: bool,
    pub revision: u64,
    pub batches: u32,
    pub unshipped: u64,
    pub deposited: i128,
    pub released: i128,
    pub refunded: i128,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Batch {
    pub delivery_id: BytesN<32>,
    pub revision: u64,
    pub damaged: u64,
    pub missing: u64,
    pub awaiting: u64,
    pub replacement_pending: u64,
    pub replacement_reference: String,
    pub label: String,
    pub sent: u64,
    pub pending: u64,
    pub disputed: u64,
    pub paid: u64,
    pub refunded: u64,
    pub resolved: u64,
    pub inspection_end: u64,
    pub resolution_end: u64,
    pub reason: u32,
    pub supplier_award: i128,
    pub buyer_award: i128,
}
#[contracttype]
#[derive(Clone)]
pub struct BatchRevision {
    pub batch: Batch,
    pub author: Option<Address>,
    pub action: u32,
    pub at: u64,
}
#[contracttype]
#[derive(Clone)]
pub struct RefundProposal {
    pub proposer: Address,
    pub revision: u64,
    pub batch: Option<u32>,
    pub quantity: u64,
}
#[contracttype]
#[derive(Clone)]
enum Key {
    Token,
    Order(BytesN<32>),
    Batch(BytesN<32>, u32),
    Proposal(BytesN<32>),
    BatchRevision(BytesN<32>, u32, u64),
}
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    Invalid = 1,
    Missing = 2,
    Exists = 3,
    Stale = 4,
    Deadline = 5,
    NotAgreed = 6,
    Quantity = 7,
    Disputed = 8,
    Overflow = 9,
    Closed = 10,
}
#[contractevent(topics = ["settlement", "v2"])]
pub struct Changed {
    #[topic]
    pub id: BytesN<32>,
    pub revision: u64,
}
#[contract]
pub struct SettlementV2;
fn read<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(e: &Env, k: &Key) -> Result<T, Error> {
    let v = e.storage().persistent().get(k).ok_or(Error::Missing)?;
    e.storage().persistent().extend_ttl(k, 100_000, 500_000);
    Ok(v)
}
fn put<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(e: &Env, k: &Key, v: &T) {
    e.storage().persistent().set(k, v);
    e.storage().persistent().extend_ttl(k, 100_000, 500_000);
    e.storage().instance().extend_ttl(100_000, 500_000);
}
fn amount(q: u64, p: i128) -> Result<i128, Error> {
    i128::from(q).checked_mul(p).ok_or(Error::Overflow)
}
fn load(e: &Env, id: &BytesN<32>, rev: u64) -> Result<Order, Error> {
    let o: Order = read(e, &Key::Order(id.clone()))?;
    if o.revision != rev {
        return Err(Error::Stale);
    }
    if o.released + o.refunded == o.deposited {
        return Err(Error::Closed);
    }
    Ok(o)
}
fn save(e: &Env, id: &BytesN<32>, o: &mut Order) -> Result<(), Error> {
    o.revision = o.revision.checked_add(1).ok_or(Error::Overflow)?;
    put(e, &Key::Order(id.clone()), o);
    Changed {
        id: id.clone(),
        revision: o.revision,
    }
    .publish(e);
    Ok(())
}
// Every shipment mutation preserves a numbered snapshot under the same ID.
fn save_batch(
    e: &Env,
    id: &BytesN<32>,
    index: u32,
    b: &mut Batch,
    author: Option<Address>,
    action: u32,
) -> Result<(), Error> {
    b.revision = b.revision.checked_add(1).ok_or(Error::Overflow)?;
    let snapshot = BatchRevision {
        batch: b.clone(),
        author,
        action,
        at: e.ledger().timestamp(),
    };
    put(
        e,
        &Key::BatchRevision(id.clone(), index, b.revision),
        &snapshot,
    );
    put(e, &Key::Batch(id.clone(), index), b);
    Ok(())
}
// Mutual refunds consume awaiting, then missing, then damaged units. This order
// is fixed and visible to both parties before approval; it never changes paid units.
fn consume_unresolved(b: &mut Batch, quantity: u64) -> Result<(), Error> {
    let mut left = quantity;
    let n = left.min(b.awaiting);
    b.awaiting -= n;
    left -= n;
    let n = left.min(b.missing);
    b.missing -= n;
    left -= n;
    let n = left.min(b.damaged);
    b.damaged -= n;
    left -= n;
    if left != 0 {
        return Err(Error::Quantity);
    }
    b.replacement_pending = 0;
    Ok(())
}
fn transfer(e: &Env, o: &mut Order, supplier: i128, buyer: i128) -> Result<(), Error> {
    let released = o.released.checked_add(supplier).ok_or(Error::Overflow)?;
    let refunded = o.refunded.checked_add(buyer).ok_or(Error::Overflow)?;
    if supplier < 0
        || buyer < 0
        || released.checked_add(refunded).ok_or(Error::Overflow)? > o.deposited
    {
        return Err(Error::Quantity);
    }
    let t: Address = e.storage().instance().get(&Key::Token).unwrap();
    let client = token::Client::new(e, &t);
    if supplier > 0 {
        client.transfer(&e.current_contract_address(), &o.terms.supplier, &supplier)
    }
    if buyer > 0 {
        client.transfer(&e.current_contract_address(), &o.terms.buyer, &buyer)
    }
    o.released = released;
    o.refunded = refunded;
    Ok(())
}
#[contractimpl]
impl SettlementV2 {
    pub fn __constructor(e: Env, token: Address) {
        e.storage().instance().set(&Key::Token, &token)
    }
    pub fn schema_version() -> u32 {
        2
    }
    pub fn token(e: Env) -> Address {
        e.storage().instance().get(&Key::Token).unwrap()
    }
    pub fn get_order(e: Env, id: BytesN<32>) -> Result<Order, Error> {
        read(&e, &Key::Order(id))
    }
    pub fn get_batch(e: Env, id: BytesN<32>, index: u32) -> Result<Batch, Error> {
        read(&e, &Key::Batch(id, index))
    }
    pub fn get_revision(
        e: Env,
        id: BytesN<32>,
        index: u32,
        revision: u64,
    ) -> Result<BatchRevision, Error> {
        read(&e, &Key::BatchRevision(id, index, revision))
    }
    pub fn get_proposal(e: Env, id: BytesN<32>) -> Result<RefundProposal, Error> {
        read(&e, &Key::Proposal(id))
    }
    pub fn create(e: Env, id: BytesN<32>, terms: Terms) -> Result<Order, Error> {
        terms.buyer.require_auth();
        if terms.buyer == terms.supplier
            || terms.arbitrator == terms.buyer
            || terms.arbitrator == terms.supplier
            || terms.quantity == 0
            || terms.unit_price <= 0
            || terms.accept_by <= e.ledger().timestamp()
            || terms.ship_by <= terms.accept_by
            || terms.inspection_seconds == 0
            || terms.arbitration_seconds == 0
            || terms.fallback_supplier_bps > 10_000
        {
            return Err(Error::Invalid);
        }
        terms
            .ship_by
            .checked_add(terms.inspection_seconds)
            .and_then(|x| x.checked_add(terms.arbitration_seconds))
            .ok_or(Error::Overflow)?;
        if e.storage().persistent().has(&Key::Order(id.clone())) {
            return Err(Error::Exists);
        }
        let deposited = amount(terms.quantity, terms.unit_price)?;
        token::Client::new(&e, &Self::token(e.clone())).transfer(
            &terms.buyer,
            &e.current_contract_address(),
            &deposited,
        );
        let o = Order {
            unshipped: terms.quantity,
            terms,
            agreed: false,
            revision: 0,
            batches: 0,
            deposited,
            released: 0,
            refunded: 0,
        };
        put(&e, &Key::Order(id.clone()), &o);
        Changed { id, revision: 0 }.publish(&e);
        Ok(o)
    }
    pub fn agree(e: Env, id: BytesN<32>, revision: u64) -> Result<Order, Error> {
        let mut o = load(&e, &id, revision)?;
        o.terms.supplier.require_auth();
        if o.agreed {
            return Err(Error::Exists);
        }
        if e.ledger().timestamp() >= o.terms.accept_by {
            return Err(Error::Deadline);
        }
        o.agreed = true;
        save(&e, &id, &mut o)?;
        Ok(o)
    }
    // Only unshipped funds are refundable at these deadlines. Shipment and
    // dispute funds have no blanket expiry refund path.
    pub fn refund_unshipped(e: Env, id: BytesN<32>, revision: u64) -> Result<Order, Error> {
        let mut o = load(&e, &id, revision)?;
        o.terms.buyer.require_auth();
        let deadline = if o.agreed {
            o.terms.ship_by
        } else {
            o.terms.accept_by
        };
        if e.ledger().timestamp() < deadline {
            return Err(Error::Deadline);
        }
        if o.unshipped == 0 {
            return Err(Error::Quantity);
        }
        let value = amount(o.unshipped, o.terms.unit_price)?;
        o.unshipped = 0;
        transfer(&e, &mut o, 0, value)?;
        save(&e, &id, &mut o)?;
        Ok(o)
    }
    pub fn deliver(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        label: String,
        quantity: u64,
    ) -> Result<Batch, Error> {
        let mut o = load(&e, &id, revision)?;
        o.terms.supplier.require_auth();
        if !o.agreed {
            return Err(Error::NotAgreed);
        }
        if e.ledger().timestamp() >= o.terms.ship_by {
            return Err(Error::Deadline);
        }
        if quantity == 0
            || quantity > o.unshipped
            || o.batches >= 100
            || label.len() == 0
            || label.len() > 80
        {
            return Err(Error::Invalid);
        }
        let inspection_end = e
            .ledger()
            .timestamp()
            .checked_add(o.terms.inspection_seconds)
            .ok_or(Error::Overflow)?;
        let resolution_end = inspection_end
            .checked_add(o.terms.arbitration_seconds)
            .ok_or(Error::Overflow)?;
        let mut b = Batch {
            delivery_id: e
                .crypto()
                .sha256(&(e.current_contract_address(), id.clone(), o.batches).to_xdr(&e))
                .into(),
            revision: 0,
            damaged: 0,
            missing: 0,
            awaiting: quantity,
            replacement_pending: 0,
            replacement_reference: String::from_str(&e, ""),
            label,
            sent: quantity,
            pending: quantity,
            disputed: 0,
            paid: 0,
            refunded: 0,
            resolved: 0,
            inspection_end,
            resolution_end,
            reason: 0,
            supplier_award: 0,
            buyer_award: 0,
        };
        save_batch(
            &e,
            &id,
            o.batches,
            &mut b,
            Some(o.terms.supplier.clone()),
            0,
        )?;
        o.batches += 1;
        o.unshipped -= quantity;
        save(&e, &id, &mut o)?;
        Ok(b)
    }
    pub fn pay(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        index: u32,
        quantity: u64,
    ) -> Result<Batch, Error> {
        let mut o = load(&e, &id, revision)?;
        o.terms.buyer.require_auth();
        let mut b: Batch = read(&e, &Key::Batch(id.clone(), index))?;
        if e.ledger().timestamp() >= b.inspection_end {
            return Err(Error::Deadline);
        }
        if quantity == 0 || quantity > b.pending || quantity > b.awaiting {
            return Err(Error::Quantity);
        }
        b.pending -= quantity;
        b.awaiting -= quantity;
        b.paid += quantity;
        let value = amount(quantity, o.terms.unit_price)?;
        transfer(&e, &mut o, value, 0)?;
        save_batch(&e, &id, index, &mut b, Some(o.terms.buyer.clone()), 1)?;
        save(&e, &id, &mut o)?;
        Ok(b)
    }
    // The signed checklist and its incremental payout are one atomic operation.
    pub fn report(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        index: u32,
        usable: u64,
        damaged: u64,
        missing: u64,
        awaiting: u64,
        reason: u32,
    ) -> Result<Batch, Error> {
        let mut o = load(&e, &id, revision)?;
        o.terms.buyer.require_auth();
        let mut b: Batch = read(&e, &Key::Batch(id.clone(), index))?;
        if e.ledger().timestamp() >= b.inspection_end {
            return Err(Error::Deadline);
        }
        if b.disputed > 0 {
            return Err(Error::Disputed);
        }
        let sum = usable
            .checked_add(damaged)
            .and_then(|n| n.checked_add(missing))
            .and_then(|n| n.checked_add(awaiting))
            .and_then(|n| n.checked_add(b.refunded))
            .and_then(|n| n.checked_add(b.resolved))
            .ok_or(Error::Overflow)?;
        if sum != b.sent
            || usable < b.paid
            || reason > 4
            || ((damaged > 0 || missing > 0) && reason == 0)
        {
            return Err(Error::Quantity);
        }
        let newly_accepted = usable - b.paid;
        let value = amount(newly_accepted, o.terms.unit_price)?;
        transfer(&e, &mut o, value, 0)?;
        b.paid = usable;
        b.pending = b
            .pending
            .checked_sub(newly_accepted)
            .ok_or(Error::Quantity)?;
        b.damaged = damaged;
        b.missing = missing;
        b.awaiting = awaiting;
        b.reason = reason;
        // A new report supersedes an unconfirmed replacement declaration.
        b.replacement_pending = 0;
        save_batch(&e, &id, index, &mut b, Some(o.terms.buyer.clone()), 2)?;
        save(&e, &id, &mut o)?;
        Ok(b)
    }
    pub fn replace(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        index: u32,
        quantity: u64,
        reference: String,
    ) -> Result<Batch, Error> {
        let mut o = load(&e, &id, revision)?;
        o.terms.supplier.require_auth();
        let mut b: Batch = read(&e, &Key::Batch(id.clone(), index))?;
        if e.ledger().timestamp() >= b.resolution_end {
            return Err(Error::Deadline);
        }
        if quantity == 0
            || quantity > b.damaged.checked_add(b.missing).ok_or(Error::Overflow)?
            || reference.len() == 0
            || reference.len() > 80
        {
            return Err(Error::Quantity);
        }
        b.replacement_pending = quantity;
        b.replacement_reference = reference;
        save_batch(&e, &id, index, &mut b, Some(o.terms.supplier.clone()), 6)?;
        save(&e, &id, &mut o)?;
        Ok(b)
    }
    pub fn confirm_replacement(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        index: u32,
        damaged_replaced: u64,
        missing_replaced: u64,
    ) -> Result<Batch, Error> {
        let mut o = load(&e, &id, revision)?;
        o.terms.buyer.require_auth();
        let mut b: Batch = read(&e, &Key::Batch(id.clone(), index))?;
        if e.ledger().timestamp() >= b.resolution_end {
            return Err(Error::Deadline);
        }
        let quantity = damaged_replaced
            .checked_add(missing_replaced)
            .ok_or(Error::Overflow)?;
        if quantity == 0
            || quantity > b.replacement_pending
            || damaged_replaced > b.damaged
            || missing_replaced > b.missing
        {
            return Err(Error::Quantity);
        }
        if b.disputed > 0 {
            b.disputed = b.disputed.checked_sub(quantity).ok_or(Error::Quantity)?;
        } else {
            if e.ledger().timestamp() >= b.inspection_end {
                return Err(Error::Deadline);
            }
            b.pending = b.pending.checked_sub(quantity).ok_or(Error::Quantity)?;
        }
        b.damaged -= damaged_replaced;
        b.missing -= missing_replaced;
        b.replacement_pending -= quantity;
        b.paid += quantity;
        let value = amount(quantity, o.terms.unit_price)?;
        transfer(&e, &mut o, value, 0)?;
        save_batch(&e, &id, index, &mut b, Some(o.terms.buyer.clone()), 7)?;
        save(&e, &id, &mut o)?;
        Ok(b)
    }
    pub fn dispute(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        index: u32,
        reason: u32,
    ) -> Result<Batch, Error> {
        let mut o = load(&e, &id, revision)?;
        let mut b: Batch = read(&e, &Key::Batch(id.clone(), index))?;
        // After inspection expires, anyone may move pending units into dispute.
        // This moves no money and does not grant resolution authority.
        if e.ledger().timestamp() < b.inspection_end {
            o.terms.buyer.require_auth();
            if reason == 0 || reason > 4 {
                return Err(Error::Invalid);
            }
            b.reason = reason;
        } else {
            b.reason = 5;
        }
        if b.pending == 0 || b.disputed > 0 {
            return Err(Error::Quantity);
        }
        b.disputed = b.pending;
        b.pending = 0;
        let author = if e.ledger().timestamp() < b.inspection_end {
            Some(o.terms.buyer.clone())
        } else {
            None
        };
        save_batch(&e, &id, index, &mut b, author, 3)?;
        save(&e, &id, &mut o)?;
        Ok(b)
    }
    pub fn resolve(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        index: u32,
        supplier_bps: u32,
    ) -> Result<Batch, Error> {
        let mut o = load(&e, &id, revision)?;
        let mut b: Batch = read(&e, &Key::Batch(id.clone(), index))?;
        if b.disputed == 0 {
            return Err(Error::Disputed);
        }
        let bps = if e.ledger().timestamp() >= b.resolution_end {
            if supplier_bps != o.terms.fallback_supplier_bps {
                return Err(Error::Invalid);
            }
            o.terms.fallback_supplier_bps
        } else {
            o.terms.arbitrator.require_auth();
            supplier_bps
        };
        if bps > 10_000 {
            return Err(Error::Invalid);
        }
        let total = amount(b.disputed, o.terms.unit_price)?;
        // Divide before multiplication to avoid overflowing for valid i128 totals.
        let supplier =
            (total / 10_000) * i128::from(bps) + (total % 10_000) * i128::from(bps) / 10_000;
        let buyer = total - supplier;
        transfer(&e, &mut o, supplier, buyer)?;
        let resolved_quantity = b.disputed;
        consume_unresolved(&mut b, resolved_quantity)?;
        b.resolved += b.disputed;
        b.disputed = 0;
        b.supplier_award = supplier;
        b.buyer_award = buyer;
        let author = if e.ledger().timestamp() < b.resolution_end {
            Some(o.terms.arbitrator.clone())
        } else {
            None
        };
        save_batch(&e, &id, index, &mut b, author, 4)?;
        save(&e, &id, &mut o)?;
        Ok(b)
    }
    pub fn propose_refund(
        e: Env,
        id: BytesN<32>,
        revision: u64,
        proposer: Address,
        batch: Option<u32>,
        quantity: u64,
    ) -> Result<RefundProposal, Error> {
        let mut o = load(&e, &id, revision)?;
        if proposer != o.terms.buyer && proposer != o.terms.supplier {
            return Err(Error::Invalid);
        }
        proposer.require_auth();
        let available = match batch {
            Some(i) => {
                let b: Batch = read(&e, &Key::Batch(id.clone(), i))?;
                b.pending
            }
            None => o.unshipped,
        };
        if quantity == 0 || quantity > available {
            return Err(Error::Quantity);
        }
        save(&e, &id, &mut o)?;
        let p = RefundProposal {
            proposer,
            revision: o.revision,
            batch,
            quantity,
        };
        put(&e, &Key::Proposal(id), &p);
        Ok(p)
    }
    pub fn approve_refund(e: Env, id: BytesN<32>, revision: u64) -> Result<Order, Error> {
        let mut o = load(&e, &id, revision)?;
        let p: RefundProposal = read(&e, &Key::Proposal(id.clone()))?;
        if p.revision != revision {
            return Err(Error::Stale);
        }
        if p.proposer == o.terms.buyer {
            o.terms.supplier.require_auth()
        } else {
            o.terms.buyer.require_auth()
        }
        match p.batch {
            Some(i) => {
                let mut b: Batch = read(&e, &Key::Batch(id.clone(), i))?;
                if p.quantity > b.pending {
                    return Err(Error::Quantity);
                }
                consume_unresolved(&mut b, p.quantity)?;
                b.pending -= p.quantity;
                b.refunded += p.quantity;
                let approver = if p.proposer == o.terms.buyer {
                    o.terms.supplier.clone()
                } else {
                    o.terms.buyer.clone()
                };
                save_batch(&e, &id, i, &mut b, Some(approver), 5)?;
            }
            None => {
                o.unshipped = o.unshipped.checked_sub(p.quantity).ok_or(Error::Quantity)?;
            }
        }
        let value = amount(p.quantity, o.terms.unit_price)?;
        transfer(&e, &mut o, 0, value)?;
        save(&e, &id, &mut o)?;
        Ok(o)
    }
}

#[cfg(test)]
mod test;

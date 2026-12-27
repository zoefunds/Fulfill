use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke},
    IntoVal, Val, Vec,
};
struct F {
    e: Env,
    id: Address,
    token: Address,
    admin: Address,
    t: Terms,
    key: BytesN<32>,
}
impl F {
    fn new() -> Self {
        let e = Env::default();
        e.ledger().set_timestamp(10);
        let admin = Address::generate(&e);
        let asset = e.register_stellar_asset_contract_v2(admin.clone());
        asset
            .issuer()
            .set_flag(soroban_sdk::testutils::IssuerFlags::RevocableFlag);
        let token = asset.address();
        let id = e.register(SettlementV2, (token.clone(),));
        let t = Terms {
            buyer: Address::generate(&e),
            supplier: Address::generate(&e),
            arbitrator: Address::generate(&e),
            quantity: 100,
            unit_price: 10,
            accept_by: 100,
            ship_by: 200,
            inspection_seconds: 50,
            arbitration_seconds: 100,
            fallback_supplier_bps: 2500,
        };
        let key = BytesN::from_array(&e, &[1; 32]);
        e.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &token,
                fn_name: "mint",
                args: (&t.buyer, 1000i128).into_val(&e),
                sub_invokes: &[],
            },
        }]);
        token::StellarAssetClient::new(&e, &token).mint(&t.buyer, &1000);
        Self {
            e,
            id,
            token,
            admin,
            t,
            key,
        }
    }
    fn c(&self) -> SettlementV2Client<'_> {
        SettlementV2Client::new(&self.e, &self.id)
    }
    fn auth(&self, who: &Address, name: &str, args: Vec<Val>) {
        self.e.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke {
                contract: &self.id,
                fn_name: name,
                args,
                sub_invokes: &[],
            },
        }]);
    }
    fn create(&self) {
        self.e.mock_auths(&[MockAuth {
            address: &self.t.buyer,
            invoke: &MockAuthInvoke {
                contract: &self.id,
                fn_name: "create",
                args: (&self.key, &self.t).into_val(&self.e),
                sub_invokes: &[MockAuthInvoke {
                    contract: &self.token,
                    fn_name: "transfer",
                    args: (&self.t.buyer, &self.id, 1000i128).into_val(&self.e),
                    sub_invokes: &[],
                }],
            },
        }]);
        self.c().create(&self.key, &self.t);
    }
    fn rev(&self) -> u64 {
        self.c().get_order(&self.key).revision
    }
    fn agree(&self) {
        self.auth(
            &self.t.supplier,
            "agree",
            (&self.key, self.rev()).into_val(&self.e),
        );
        self.c().agree(&self.key, &self.rev());
    }
    fn deliver(&self, q: u64) {
        let label = String::from_str(&self.e, "Fictional cartons");
        self.auth(
            &self.t.supplier,
            "deliver",
            (&self.key, self.rev(), &label, q).into_val(&self.e),
        );
        self.c().deliver(&self.key, &self.rev(), &label, &q);
    }
    fn pay(&self, q: u64) {
        self.auth(
            &self.t.buyer,
            "pay",
            (&self.key, self.rev(), 0u32, q).into_val(&self.e),
        );
        self.c().pay(&self.key, &self.rev(), &0, &q);
    }
    fn dispute(&self) {
        self.auth(
            &self.t.buyer,
            "dispute",
            (&self.key, self.rev(), 0u32, 1u32).into_val(&self.e),
        );
        self.c().dispute(&self.key, &self.rev(), &0, &1);
    }
    fn balance(&self, a: &Address) -> i128 {
        token::Client::new(&self.e, &self.token).balance(a)
    }
    fn check(&self) {
        let o = self.c().get_order(&self.key);
        assert_eq!(
            o.deposited,
            o.released + o.refunded + self.balance(&self.id)
        );
        assert_eq!(self.balance(&self.t.supplier), o.released);
        assert_eq!(self.balance(&self.t.buyer), o.refunded);
        for i in 0..o.batches {
            let b = self.c().get_batch(&self.key, &i);
            assert_eq!(b.damaged + b.missing + b.awaiting, b.pending + b.disputed);
            assert!(b.replacement_pending <= b.damaged + b.missing);
            assert_eq!(
                b.sent,
                b.pending + b.disputed + b.paid + b.refunded + b.resolved
            );
        }
    }
}
#[test]
fn agreement_partial_payment_dispute_and_arbitrator_award() {
    let f = F::new();
    f.create();
    f.e.mock_auths(&[]);
    assert!(f.c().try_agree(&f.key, &0).is_err());
    f.agree();
    f.deliver(100);
    f.pay(70);
    f.dispute();
    f.check();
    assert_eq!(f.balance(&f.id), 300);
    let rev = f.rev();
    f.e.mock_auths(&[]);
    assert!(f.c().try_resolve(&f.key, &rev, &0, &6000).is_err());
    f.auth(
        &f.t.arbitrator,
        "resolve",
        (&f.key, rev, 0u32, 6000u32).into_val(&f.e),
    );
    let b = f.c().resolve(&f.key, &rev, &0, &6000);
    assert_eq!(
        (b.supplier_award, b.buyer_award, b.resolved),
        (180, 120, 30)
    );
    f.check();
    assert_eq!(
        (f.balance(&f.t.supplier), f.balance(&f.t.buyer)),
        (880, 120)
    );
    assert!(f.c().try_resolve(&f.key, &rev, &0, &6000).is_err());
}
#[test]
fn timeout_uses_agreed_split_and_cannot_refund_shipped_funds() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    f.pay(70);
    f.e.ledger().set_timestamp(60);
    f.e.mock_auths(&[]);
    f.c().dispute(&f.key, &f.rev(), &0, &0);
    f.e.ledger().set_timestamp(160);
    let r = f.rev();
    assert_eq!(
        f.c().try_resolve(&f.key, &r, &0, &10000),
        Err(Ok(Error::Invalid))
    );
    let b = f.c().resolve(&f.key, &r, &0, &2500);
    assert_eq!((b.supplier_award, b.buyer_award), (75, 225));
    f.check();
}
#[test]
fn stale_mutual_refund_cannot_spend_after_payment() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    let r = f.rev();
    f.auth(
        &f.t.supplier,
        "propose_refund",
        (&f.key, r, &f.t.supplier, Some(0u32), 30u64).into_val(&f.e),
    );
    let p = f
        .c()
        .propose_refund(&f.key, &r, &f.t.supplier, &Some(0), &30);
    f.pay(10);
    f.auth(
        &f.t.buyer,
        "approve_refund",
        (&f.key, f.rev()).into_val(&f.e),
    );
    assert_eq!(
        f.c().try_approve_refund(&f.key, &f.rev()),
        Err(Ok(Error::Stale))
    );
    assert!(f.c().try_approve_refund(&f.key, &p.revision).is_err());
    f.check();
}
#[test]
fn mutual_refund_requires_counterparty_and_executes_once() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    let r = f.rev();
    f.auth(
        &f.t.buyer,
        "propose_refund",
        (&f.key, r, &f.t.buyer, Some(0u32), 30u64).into_val(&f.e),
    );
    let p = f.c().propose_refund(&f.key, &r, &f.t.buyer, &Some(0), &30);
    f.auth(
        &f.t.buyer,
        "approve_refund",
        (&f.key, p.revision).into_val(&f.e),
    );
    assert!(f.c().try_approve_refund(&f.key, &p.revision).is_err());
    f.auth(
        &f.t.supplier,
        "approve_refund",
        (&f.key, p.revision).into_val(&f.e),
    );
    f.c().approve_refund(&f.key, &p.revision);
    assert!(f.c().try_approve_refund(&f.key, &p.revision).is_err());
    f.check();
    assert_eq!(f.balance(&f.t.buyer), 300);
}
#[test]
fn unshipped_deadline_refund_does_not_touch_disputed_batch() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(60);
    f.dispute();
    f.e.ledger().set_timestamp(199);
    let r = f.rev();
    f.auth(&f.t.buyer, "refund_unshipped", (&f.key, r).into_val(&f.e));
    assert_eq!(
        f.c().try_refund_unshipped(&f.key, &r),
        Err(Ok(Error::Deadline))
    );
    f.e.ledger().set_timestamp(200);
    f.auth(&f.t.buyer, "refund_unshipped", (&f.key, r).into_val(&f.e));
    f.c().refund_unshipped(&f.key, &r);
    assert_eq!((f.balance(&f.id), f.balance(&f.t.buyer)), (600, 400));
    assert_eq!(f.c().get_batch(&f.key, &0).disputed, 60);
    f.check();
}
#[test]
fn failed_second_transfer_rolls_back_entire_resolution() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    f.dispute();
    let before = f.c().get_order(&f.key);
    let batch = f.c().get_batch(&f.key, &0);
    f.e.mock_auths(&[MockAuth {
        address: &f.admin,
        invoke: &MockAuthInvoke {
            contract: &f.token,
            fn_name: "set_authorized",
            args: (&f.t.buyer, false).into_val(&f.e),
            sub_invokes: &[],
        },
    }]);
    token::StellarAssetClient::new(&f.e, &f.token).set_authorized(&f.t.buyer, &false);
    f.auth(
        &f.t.arbitrator,
        "resolve",
        (&f.key, before.revision, 0u32, 5000u32).into_val(&f.e),
    );
    assert!(f
        .c()
        .try_resolve(&f.key, &before.revision, &0, &5000)
        .is_err());
    assert_eq!(f.c().get_order(&f.key), before);
    assert_eq!(f.c().get_batch(&f.key, &0), batch);
    f.check();
    assert_eq!(f.balance(&f.t.supplier), 0);
}

#[test]
fn acceptance_deadline_and_unaccepted_refund_are_exact() {
    let f = F::new();
    f.create();
    f.e.ledger().set_timestamp(100);
    f.auth(&f.t.supplier, "agree", (&f.key, 0u64).into_val(&f.e));
    assert_eq!(f.c().try_agree(&f.key, &0), Err(Ok(Error::Deadline)));
    f.auth(
        &f.t.buyer,
        "refund_unshipped",
        (&f.key, 0u64).into_val(&f.e),
    );
    f.c().refund_unshipped(&f.key, &0);
    f.check();
    assert_eq!(f.balance(&f.t.buyer), 1000);
}
#[test]
fn inspection_boundary_rejects_payment_and_allows_timeout_dispute() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    f.e.ledger().set_timestamp(60);
    let r = f.rev();
    f.auth(&f.t.buyer, "pay", (&f.key, r, 0u32, 1u64).into_val(&f.e));
    assert_eq!(f.c().try_pay(&f.key, &r, &0, &1), Err(Ok(Error::Deadline)));
    f.e.mock_auths(&[]);
    f.c().dispute(&f.key, &r, &0, &0);
    f.check();
    assert_eq!(f.c().get_batch(&f.key, &0).disputed, 100);
}
#[test]
fn fallback_rounding_conserves_every_atomic_unit() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(1);
    f.e.ledger().set_timestamp(60);
    f.e.mock_auths(&[]);
    f.c().dispute(&f.key, &f.rev(), &0, &0);
    f.e.ledger().set_timestamp(160);
    let b = f.c().resolve(&f.key, &f.rev(), &0, &2500);
    assert_eq!((b.supplier_award, b.buyer_award), (2, 8));
    f.check();
    assert_eq!(f.balance(&f.id), 990);
}
#[test]
fn supplier_cannot_ship_before_agreement_or_above_remaining_quantity() {
    let f = F::new();
    f.create();
    let label = String::from_str(&f.e, "Batch");
    f.auth(
        &f.t.supplier,
        "deliver",
        (&f.key, 0u64, &label, 100u64).into_val(&f.e),
    );
    assert_eq!(
        f.c().try_deliver(&f.key, &0, &label, &100),
        Err(Ok(Error::NotAgreed))
    );
    f.agree();
    f.deliver(60);
    let r = f.rev();
    f.auth(
        &f.t.supplier,
        "deliver",
        (&f.key, r, &label, 41u64).into_val(&f.e),
    );
    assert_eq!(
        f.c().try_deliver(&f.key, &r, &label, &41),
        Err(Ok(Error::Invalid))
    );
    f.e.mock_auths(&[]);
    assert!(f.c().try_pay(&f.key, &r, &0, &1).is_err());
    assert!(f.c().try_dispute(&f.key, &r, &0, &1).is_err());
    f.check();
}

#[test]
fn invalid_terms_and_missing_funding_auth_leave_no_order() {
    let f = F::new();
    f.e.mock_auths(&[]);
    assert!(f.c().try_create(&f.key, &f.t).is_err());
    for case in 0..8 {
        let mut t = f.t.clone();
        match case {
            0 => t.quantity = 0,
            1 => t.unit_price = 0,
            2 => t.arbitrator = t.buyer.clone(),
            3 => t.fallback_supplier_bps = 10_001,
            4 => t.accept_by = 10,
            5 => t.inspection_seconds = 0,
            6 => t.ship_by = t.accept_by,
            _ => t.arbitration_seconds = 0,
        }
        f.auth(&f.t.buyer, "create", (&f.key, &t).into_val(&f.e));
        assert_eq!(f.c().try_create(&f.key, &t), Err(Ok(Error::Invalid)));
        assert_eq!(f.c().try_get_order(&f.key), Err(Ok(Error::Missing)));
        assert_eq!(f.balance(&f.t.buyer), 1000);
        assert_eq!(f.balance(&f.id), 0);
    }
    let mut t = f.t.clone();
    t.unit_price = i128::MAX;
    f.auth(&f.t.buyer, "create", (&f.key, &t).into_val(&f.e));
    assert_eq!(f.c().try_create(&f.key, &t), Err(Ok(Error::Overflow)));
    t = f.t.clone();
    t.ship_by = u64::MAX;
    f.auth(&f.t.buyer, "create", (&f.key, &t).into_val(&f.e));
    assert_eq!(f.c().try_create(&f.key, &t), Err(Ok(Error::Overflow)));
}

#[test]
fn multiple_batches_conserve_liabilities_through_payment_refund_and_resolution() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(40);
    f.deliver(30);
    f.pay(25);
    f.check();
    f.dispute();
    f.check();
    let r = f.rev();
    f.auth(
        &f.t.arbitrator,
        "resolve",
        (&f.key, r, 0u32, 3333u32).into_val(&f.e),
    );
    f.c().resolve(&f.key, &r, &0, &3333);
    f.check();
    let r = f.rev();
    f.auth(
        &f.t.supplier,
        "propose_refund",
        (&f.key, r, &f.t.supplier, Some(1u32), 10u64).into_val(&f.e),
    );
    f.c()
        .propose_refund(&f.key, &r, &f.t.supplier, &Some(1), &10);
    let r = f.rev();
    f.auth(&f.t.buyer, "approve_refund", (&f.key, r).into_val(&f.e));
    f.c().approve_refund(&f.key, &r);
    f.check();
    f.e.ledger().set_timestamp(60);
    f.e.mock_auths(&[]);
    f.c().dispute(&f.key, &f.rev(), &1, &0);
    f.check();
    f.e.ledger().set_timestamp(200);
    f.c().resolve(&f.key, &f.rev(), &1, &2500);
    f.check();
    let r = f.rev();
    f.auth(&f.t.buyer, "refund_unshipped", (&f.key, r).into_val(&f.e));
    f.c().refund_unshipped(&f.key, &r);
    f.check();
    assert_eq!(f.balance(&f.id), 0);
    assert_eq!(f.balance(&f.t.buyer) + f.balance(&f.t.supplier), 1000);
}

#[test]
fn checklist_80_good_20_damaged_then_replacement_pays_exactly_once() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    let original = f.c().get_batch(&f.key, &0);
    let r = f.rev();
    f.auth(
        &f.t.buyer,
        "report",
        (&f.key, r, 0u32, 80u64, 20u64, 0u64, 0u64, 1u32).into_val(&f.e),
    );
    let report = f.c().report(&f.key, &r, &0, &80, &20, &0, &0, &1);
    assert_eq!((report.paid, report.damaged, report.pending), (80, 20, 20));
    assert_eq!(f.balance(&f.t.supplier), 800);
    assert_eq!(report.delivery_id, original.delivery_id);
    f.check();
    let reference = String::from_str(&f.e, "Replacement attempt one");
    let r = f.rev();
    f.auth(
        &f.t.supplier,
        "replace",
        (&f.key, r, 0u32, 20u64, &reference).into_val(&f.e),
    );
    f.c().replace(&f.key, &r, &0, &20, &reference);
    assert_eq!(f.balance(&f.t.supplier), 800);
    let r = f.rev();
    f.e.mock_auths(&[]);
    assert!(f
        .c()
        .try_confirm_replacement(&f.key, &r, &0, &20, &0)
        .is_err());
    f.auth(
        &f.t.buyer,
        "confirm_replacement",
        (&f.key, r, 0u32, 20u64, 0u64).into_val(&f.e),
    );
    let final_batch = f.c().confirm_replacement(&f.key, &r, &0, &20, &0);
    assert_eq!(
        (final_batch.paid, final_batch.damaged, final_batch.pending),
        (100, 0, 0)
    );
    assert_eq!(final_batch.delivery_id, original.delivery_id);
    assert_eq!(
        (final_batch.inspection_end, final_batch.resolution_end),
        (original.inspection_end, original.resolution_end)
    );
    assert_eq!(f.balance(&f.t.supplier), 1000);
    f.check();
    assert!(f
        .c()
        .try_confirm_replacement(&f.key, &r, &0, &20, &0)
        .is_err());
    let first = f.c().get_revision(&f.key, &0, &1);
    let second = f.c().get_revision(&f.key, &0, &2);
    assert_eq!((first.batch.paid, second.batch.paid), (0, 80));
    assert_eq!(second.author, Some(f.t.buyer.clone()));
    assert_eq!(final_batch.revision, 4);
}

#[test]
fn reports_reject_unbalanced_counts_and_reclassification_of_paid_units() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    f.pay(80);
    for (usable, damaged) in [(79u64, 21u64), (80, 21)] {
        let r = f.rev();
        f.auth(
            &f.t.buyer,
            "report",
            (&f.key, r, 0u32, usable, damaged, 0u64, 0u64, 1u32).into_val(&f.e),
        );
        assert_eq!(
            f.c()
                .try_report(&f.key, &r, &0, &usable, &damaged, &0, &0, &1),
            Err(Ok(Error::Quantity))
        );
        assert_eq!(f.balance(&f.t.supplier), 800);
        f.check();
    }
}

#[test]
fn replacement_in_dispute_reduces_only_outstanding_damage_and_keeps_deadline() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    let r = f.rev();
    f.auth(
        &f.t.buyer,
        "report",
        (&f.key, r, 0u32, 80u64, 20u64, 0u64, 0u64, 1u32).into_val(&f.e),
    );
    f.c().report(&f.key, &r, &0, &80, &20, &0, &0, &1);
    f.dispute();
    f.e.ledger().set_timestamp(80);
    let r = f.rev();
    let reference = String::from_str(&f.e, "Replacement");
    f.auth(
        &f.t.supplier,
        "replace",
        (&f.key, r, 0u32, 20u64, &reference).into_val(&f.e),
    );
    f.c().replace(&f.key, &r, &0, &20, &reference);
    let r = f.rev();
    f.auth(
        &f.t.buyer,
        "confirm_replacement",
        (&f.key, r, 0u32, 10u64, 0u64).into_val(&f.e),
    );
    let b = f.c().confirm_replacement(&f.key, &r, &0, &10, &0);
    assert_eq!(
        (b.paid, b.disputed, b.damaged, b.replacement_pending),
        (90, 10, 10, 10)
    );
    f.check();
    f.e.ledger().set_timestamp(160);
    let r = f.rev();
    f.auth(
        &f.t.buyer,
        "confirm_replacement",
        (&f.key, r, 0u32, 10u64, 0u64).into_val(&f.e),
    );
    assert_eq!(
        f.c().try_confirm_replacement(&f.key, &r, &0, &10, &0),
        Err(Ok(Error::Deadline))
    );
    f.e.mock_auths(&[]);
    let b = f.c().resolve(&f.key, &r, &0, &2500);
    assert_eq!((b.supplier_award, b.buyer_award), (25, 75));
    f.check();
    assert_eq!((f.balance(&f.t.supplier), f.balance(&f.t.buyer)), (925, 75));
}

#[test]
fn generated_receipt_replacement_refund_sequences_conserve_each_batch() {
    // Deterministic bounded sequence coverage, not an exhaustive proof or fuzz campaign.
    for seed in 0..12u64 {
        let f = F::new();
        f.create();
        f.agree();
        f.deliver(40);
        f.deliver(60);
        let mut expected_paid = 0i128;
        let mut expected_refunded = 0i128;
        for (index, sent) in [(0u32, 40u64), (1, 60)] {
            let initial = f.c().get_batch(&f.key, &index);
            let usable = (seed * 7 + u64::from(index) * 3) % (sent - 10);
            let damaged = (sent - usable) / 2;
            let missing = sent - usable - damaged;
            let r = f.rev();
            f.auth(&f.t.buyer, "report", (&f.key, r, index, usable, damaged, missing, 0u64, 1u32).into_val(&f.e));
            f.c().report(&f.key, &r, &index, &usable, &damaged, &missing, &0, &1);
            expected_paid += i128::from(usable) * 10;
            assert_eq!(f.balance(&f.t.supplier), expected_paid);
            f.check();
            let reference = String::from_str(&f.e, "Fictional replacement");
            let r = f.rev();
            let replacement = damaged + missing / 2;
            f.auth(&f.t.supplier, "replace", (&f.key, r, index, replacement, &reference).into_val(&f.e));
            f.c().replace(&f.key, &r, &index, &replacement, &reference);
            assert_eq!(f.balance(&f.t.supplier), expected_paid);
            f.check();
            let r = f.rev();
            f.auth(&f.t.buyer, "confirm_replacement", (&f.key, r, index, damaged, missing / 2).into_val(&f.e));
            f.c().confirm_replacement(&f.key, &r, &index, &damaged, &(missing / 2));
            expected_paid += i128::from(replacement) * 10;
            f.check();
            // A stale request must not change either batch, order, or balances.
            let after = f.c().get_order(&f.key);
            let batch = f.c().get_batch(&f.key, &index);
            assert_eq!(f.c().try_confirm_replacement(&f.key, &r, &index, &damaged, &(missing / 2)), Err(Ok(Error::Stale)));
            assert_eq!(f.c().get_order(&f.key), after);
            assert_eq!(f.c().get_batch(&f.key, &index), batch);
            f.check();
            let remainder = missing - missing / 2;
            let r = f.rev();
            // Exercise both proposal directions over the generated cases.
            let (proposer, approver) = if seed % 2 == 0 { (&f.t.buyer, &f.t.supplier) } else { (&f.t.supplier, &f.t.buyer) };
            f.auth(proposer, "propose_refund", (&f.key, r, proposer, Some(index), remainder).into_val(&f.e));
            f.c().propose_refund(&f.key, &r, proposer, &Some(index), &remainder);
            f.check();
            let r = f.rev();
            f.auth(approver, "approve_refund", (&f.key, r).into_val(&f.e));
            f.c().approve_refund(&f.key, &r);
            expected_refunded += i128::from(remainder) * 10;
            let final_batch = f.c().get_batch(&f.key, &index);
            assert_eq!(final_batch.delivery_id, initial.delivery_id);
            assert_eq!((final_batch.inspection_end, final_batch.resolution_end), (initial.inspection_end, initial.resolution_end));
            assert_eq!(final_batch.pending + final_batch.disputed, 0);
            assert_eq!(f.balance(&f.t.supplier), expected_paid);
            assert_eq!(f.balance(&f.t.buyer), expected_refunded);
            f.check();
        }
        assert_eq!(expected_paid + expected_refunded, 1000);
        assert_eq!(f.balance(&f.id), 0);
    }
}

#[test]
fn failed_receipt_payment_preserves_report_history_and_all_balances() {
    let f = F::new();
    f.create();
    f.agree();
    f.deliver(100);
    let before = f.c().get_order(&f.key);
    let batch = f.c().get_batch(&f.key, &0);
    f.e.mock_auths(&[MockAuth {
        address: &f.admin,
        invoke: &MockAuthInvoke {
            contract: &f.token,
            fn_name: "set_authorized",
            args: (&f.t.supplier, false).into_val(&f.e),
            sub_invokes: &[],
        },
    }]);
    token::StellarAssetClient::new(&f.e, &f.token).set_authorized(&f.t.supplier, &false);
    let r = before.revision;
    f.auth(&f.t.buyer, "report", (&f.key, r, 0u32, 80u64, 20u64, 0u64, 0u64, 1u32).into_val(&f.e));
    assert!(f.c().try_report(&f.key, &r, &0, &80, &20, &0, &0, &1).is_err());
    assert_eq!(f.c().get_order(&f.key), before);
    assert_eq!(f.c().get_batch(&f.key, &0), batch);
    assert!(matches!(f.c().try_get_revision(&f.key, &0, &(batch.revision + 1)), Err(Ok(Error::Missing))));
    f.check();
}

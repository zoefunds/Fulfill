use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke},
    token, IntoVal,
};
struct F {
    e: Env,
    ledger: Address,
    core: Address,
    token: Address,
    admin: Address,
    buyer: Address,
    supplier: Address,
    id: BytesN<32>,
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
        let core = e.register(fulfill_contract::Fulfill, (token.clone(),));
        let ledger = e.register(DeliveryLedger, (core.clone(),));
        let buyer = Address::generate(&e);
        let supplier = Address::generate(&e);
        let id = BytesN::from_array(&e, &[1; 32]);
        e.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &token,
                fn_name: "mint",
                args: (&buyer, 1000i128).into_val(&e),
                sub_invokes: &[],
            },
        }]);
        token::StellarAssetClient::new(&e, &token).mint(&buyer, &1000);
        e.mock_auths(&[MockAuth {
            address: &buyer,
            invoke: &MockAuthInvoke {
                contract: &core,
                fn_name: "create_order",
                args: (&id, &buyer, &supplier, 100u64, 10i128, 1000u64).into_val(&e),
                sub_invokes: &[MockAuthInvoke {
                    contract: &token,
                    fn_name: "transfer",
                    args: (&buyer, &core, 1000i128).into_val(&e),
                    sub_invokes: &[],
                }],
            },
        }]);
        fulfill_contract::FulfillClient::new(&e, &core)
            .create_order(&id, &buyer, &supplier, &100, &10, &1000);
        Self {
            e,
            ledger,
            core,
            token,
            admin,
            buyer,
            supplier,
            id,
        }
    }
    fn c(&self) -> DeliveryLedgerClient<'_> {
        DeliveryLedgerClient::new(&self.e, &self.ledger)
    }
    fn auth(&self, who: &Address, name: &str, args: Vec<soroban_sdk::Val>) {
        self.e.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke {
                contract: &self.ledger,
                fn_name: name,
                args,
                sub_invokes: &[],
            },
        }]);
    }
    fn record(&self) -> Batch {
        let label = String::from_str(&self.e, "Boxes");
        self.auth(
            &self.supplier,
            "record_batch",
            (&self.id, 0u32, &label, 100u64, 900u64).into_val(&self.e),
        );
        self.c().record_batch(&self.id, &0, &label, &100, &900)
    }
    fn reconcile(
        &self,
        rev: u32,
        received: u64,
        damaged: u64,
        missing: u64,
        awaiting: u64,
    ) -> Batch {
        self.auth(
            &self.buyer,
            "reconcile",
            (
                &self.id, 0u32, rev, received, damaged, missing, awaiting, 4u32,
            )
                .into_val(&self.e),
        );
        self.c().reconcile(
            &self.id, &0, &rev, &received, &damaged, &missing, &awaiting, &4,
        )
    }
    fn pay(&self, rev: u32, seq: u64, qty: u64) -> Batch {
        let delivery: BytesN<32> = self
            .e
            .crypto()
            .sha256(&(self.ledger.clone(), self.id.clone(), 0u32, rev).to_xdr(&self.e))
            .into();
        self.e.mock_auths(&[MockAuth {
            address: &self.buyer,
            invoke: &MockAuthInvoke {
                contract: &self.ledger,
                fn_name: "pay_batch",
                args: (&self.id, 0u32, rev, seq).into_val(&self.e),
                sub_invokes: &[MockAuthInvoke {
                    contract: &self.core,
                    fn_name: "accept_delivery",
                    args: (&self.id, &delivery, seq, qty).into_val(&self.e),
                    sub_invokes: &[],
                }],
            },
        }]);
        self.c().pay_batch(&self.id, &0, &rev, &seq)
    }
}
#[test]
fn shared_batch_partial_payment_and_resolution() {
    let f = F::new();
    let b = f.record();
    assert_eq!(b.awaiting, 100);
    f.reconcile(1, 70, 10, 5, 15);
    let paid = f.pay(2, 0, 70);
    assert_eq!(paid.paid, 70);
    assert_eq!(token::Client::new(&f.e, &f.token).balance(&f.supplier), 700);
    assert_eq!(token::Client::new(&f.e, &f.token).balance(&f.core), 300);
    assert_eq!(f.c().revision(&f.id, &0, &2).damaged, 10);
    f.reconcile(3, 100, 0, 0, 0);
    f.pay(4, 1, 30);
    assert_eq!(f.c().summary(&f.id).paid, 100);
    assert_eq!(
        token::Client::new(&f.e, &f.token).balance(&f.supplier),
        1000
    );
    assert_eq!(f.c().batches(&f.id, &0).len(), 1);
    assert_eq!(f.c().batches(&f.id, &10).len(), 0);
}
#[test]
fn rejects_unauthorized_supplier_and_buyer() {
    let f = F::new();
    f.e.mock_auths(&[]);
    assert!(f
        .c()
        .try_record_batch(&f.id, &0, &String::from_str(&f.e, "Boxes"), &100, &900)
        .is_err());
    f.record();
    f.e.mock_auths(&[]);
    assert!(f
        .c()
        .try_reconcile(&f.id, &0, &1, &70, &10, &5, &15, &4)
        .is_err());
    assert!(f.c().try_pay_batch(&f.id, &0, &1, &0).is_err());
    assert!(f.c().try_respond(&f.id, &0, &1, &1, &900).is_err());
}
#[test]
fn rejects_stale_revision_bad_totals_and_paid_reclassification() {
    let f = F::new();
    f.record();
    f.reconcile(1, 70, 10, 5, 15);
    f.pay(2, 0, 70);
    for (rev, received, damaged, missing, awaiting) in
        [(2, 70, 10, 5, 15), (3, 60, 20, 5, 15), (3, 70, 30, 1, 0)]
    {
        f.auth(
            &f.buyer,
            "reconcile",
            (&f.id, 0u32, rev, received, damaged, missing, awaiting, 4u32).into_val(&f.e),
        );
        assert!(f
            .c()
            .try_reconcile(&f.id, &0, &rev, &received, &damaged, &missing, &awaiting, &4)
            .is_err());
    }
    assert_eq!(f.c().batches(&f.id, &0).get(0).unwrap().paid, 70);
}
#[test]
fn duplicate_pay_and_capacity_do_not_move_tokens() {
    let f = F::new();
    f.record();
    f.reconcile(1, 70, 10, 5, 15);
    f.pay(2, 0, 70);
    for rev in [2u32, 3u32] {
        f.auth(
            &f.buyer,
            "pay_batch",
            (&f.id, 0u32, rev, 1u64).into_val(&f.e),
        );
        assert!(f.c().try_pay_batch(&f.id, &0, &rev, &1).is_err());
    }
    let label = String::from_str(&f.e, "Extra");
    f.auth(
        &f.supplier,
        "record_batch",
        (&f.id, 1u32, &label, 1u64, 900u64).into_val(&f.e),
    );
    assert!(f.c().try_record_batch(&f.id, &1, &label, &1, &900).is_err());
    assert_eq!(token::Client::new(&f.e, &f.token).balance(&f.supplier), 700);
}
#[test]
fn expiry_rolls_back_batch_payment() {
    let f = F::new();
    f.record();
    f.reconcile(1, 70, 10, 5, 15);
    f.e.ledger().set_timestamp(1000);
    let delivery: BytesN<32> =
        f.e.crypto()
            .sha256(&(f.ledger.clone(), f.id.clone(), 0u32, 2u32).to_xdr(&f.e))
            .into();
    f.e.mock_auths(&[MockAuth {
        address: &f.buyer,
        invoke: &MockAuthInvoke {
            contract: &f.ledger,
            fn_name: "pay_batch",
            args: (&f.id, 0u32, 2u32, 0u64).into_val(&f.e),
            sub_invokes: &[MockAuthInvoke {
                contract: &f.core,
                fn_name: "accept_delivery",
                args: (&f.id, &delivery, 0u64, 70u64).into_val(&f.e),
                sub_invokes: &[],
            }],
        },
    }]);
    assert!(f.c().try_pay_batch(&f.id, &0, &2, &0).is_err());
    assert_eq!(f.c().batches(&f.id, &0).get(0).unwrap().paid, 0);
    assert_eq!(token::Client::new(&f.e, &f.token).balance(&f.core), 1000);
}
#[test]
fn supplier_response_never_accepts_units() {
    let f = F::new();
    f.record();
    f.reconcile(1, 0, 30, 70, 0);
    f.auth(
        &f.supplier,
        "respond",
        (&f.id, 0u32, 2u32, 1u32, 950u64).into_val(&f.e),
    );
    let b = f.c().respond(&f.id, &0, &2, &1, &950);
    assert_eq!(b.paid, 0);
    assert_eq!(b.received, 0);
    assert_eq!(b.response, 1);
}

#[test]
fn blocked_token_transfer_rolls_back_both_contracts() {
    let f = F::new();
    f.record();
    f.reconcile(1, 70, 10, 5, 15);
    f.e.mock_auths(&[MockAuth {
        address: &f.admin,
        invoke: &MockAuthInvoke {
            contract: &f.token,
            fn_name: "set_authorized",
            args: (&f.supplier, false).into_val(&f.e),
            sub_invokes: &[],
        },
    }]);
    token::StellarAssetClient::new(&f.e, &f.token).set_authorized(&f.supplier, &false);
    let delivery: BytesN<32> =
        f.e.crypto()
            .sha256(&(f.ledger.clone(), f.id.clone(), 0u32, 2u32).to_xdr(&f.e))
            .into();
    f.e.mock_auths(&[MockAuth {
        address: &f.buyer,
        invoke: &MockAuthInvoke {
            contract: &f.ledger,
            fn_name: "pay_batch",
            args: (&f.id, 0u32, 2u32, 0u64).into_val(&f.e),
            sub_invokes: &[MockAuthInvoke {
                contract: &f.core,
                fn_name: "accept_delivery",
                args: (&f.id, &delivery, 0u64, 70u64).into_val(&f.e),
                sub_invokes: &[],
            }],
        },
    }]);
    assert!(f.c().try_pay_batch(&f.id, &0, &2, &0).is_err());
    assert_eq!(f.c().batches(&f.id, &0).get(0).unwrap().revision, 2);
    assert_eq!(f.c().summary(&f.id).paid, 0);
    assert_eq!(
        fulfill_contract::FulfillClient::new(&f.e, &f.core)
            .get_order(&f.id)
            .released,
        0
    );
    assert!(fulfill_contract::FulfillClient::new(&f.e, &f.core)
        .try_get_delivery(&f.id, &delivery)
        .is_err());
    assert_eq!(token::Client::new(&f.e, &f.token).balance(&f.core), 1000);
}

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke},
    token, IntoVal,
};

struct Fixture {
    env: Env,
    id: Address,
    token: Address,
    admin: Address,
    buyer: Address,
    supplier: Address,
}
impl Fixture {
    fn new() -> Self {
        let env = Env::default();
        env.ledger().set_timestamp(10);
        let admin = Address::generate(&env);
        let asset = env.register_stellar_asset_contract_v2(admin.clone());
        asset
            .issuer()
            .set_flag(soroban_sdk::testutils::IssuerFlags::RevocableFlag);
        let token = asset.address();
        let id = env.register(Fulfill, (token.clone(),));
        let buyer = Address::generate(&env);
        let supplier = Address::generate(&env);
        let f = Self {
            env,
            id,
            token,
            admin,
            buyer,
            supplier,
        };
        f.mint(5_000);
        f
    }
    fn hash(&self, n: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[n; 32])
    }
    fn mint(&self, amount: i128) {
        token::StellarAssetClient::new(&self.env, &self.token)
            .mock_auths(&[MockAuth {
                address: &self.admin,
                invoke: &MockAuthInvoke {
                    contract: &self.token,
                    fn_name: "mint",
                    args: (&self.buyer, amount).into_val(&self.env),
                    sub_invokes: &[],
                },
            }])
            .mint(&self.buyer, &amount);
    }
    fn create(&self, n: u8, qty: u64, price: i128, expiry: u64) -> Order {
        let id = self.hash(n);
        let amount = (qty as i128) * price;
        let transfer_args = (&self.buyer, &self.id, amount).into_val(&self.env);
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: &self.buyer,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "create_order",
                    args: (&id, &self.buyer, &self.supplier, qty, price, expiry)
                        .into_val(&self.env),
                    sub_invokes: &[MockAuthInvoke {
                        contract: &self.token,
                        fn_name: "transfer",
                        args: transfer_args,
                        sub_invokes: &[],
                    }],
                },
            }])
            .create_order(&id, &self.buyer, &self.supplier, &qty, &price, &expiry)
    }
    fn try_create(
        &self,
        n: u8,
        qty: u64,
        price: i128,
        expiry: u64,
        supplier: &Address,
    ) -> Result<Result<Order, soroban_sdk::ConversionError>, Result<Error, soroban_sdk::InvokeError>>
    {
        let id = self.hash(n);
        let amount = (qty as i128).checked_mul(price).unwrap_or(0);
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: &self.buyer,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "create_order",
                    args: (&id, &self.buyer, supplier, qty, price, expiry).into_val(&self.env),
                    sub_invokes: &[MockAuthInvoke {
                        contract: &self.token,
                        fn_name: "transfer",
                        args: (&self.buyer, &self.id, amount).into_val(&self.env),
                        sub_invokes: &[],
                    }],
                },
            }])
            .try_create_order(&id, &self.buyer, supplier, &qty, &price, &expiry)
    }
    fn accept(&self, n: u8, d: u8, qty: u64) -> Order {
        let id = self.hash(n);
        let delivery = self.hash(d);
        let sequence = FulfillClient::new(&self.env, &self.id)
            .get_order(&id)
            .next_sequence;
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: &self.buyer,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "accept_delivery",
                    args: (&id, &delivery, sequence, qty).into_val(&self.env),
                    sub_invokes: &[],
                },
            }])
            .accept_delivery(&id, &delivery, &sequence, &qty)
    }
    fn try_accept(
        &self,
        n: u8,
        d: u8,
        qty: u64,
    ) -> Result<Result<Order, soroban_sdk::ConversionError>, Result<Error, soroban_sdk::InvokeError>>
    {
        let id = self.hash(n);
        let delivery = self.hash(d);
        let sequence = FulfillClient::new(&self.env, &self.id)
            .get_order(&id)
            .next_sequence;
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: &self.buyer,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "accept_delivery",
                    args: (&id, &delivery, sequence, qty).into_val(&self.env),
                    sub_invokes: &[],
                },
            }])
            .try_accept_delivery(&id, &delivery, &sequence, &qty)
    }
    fn try_refund(
        &self,
        n: u8,
    ) -> Result<Result<Order, soroban_sdk::ConversionError>, Result<Error, soroban_sdk::InvokeError>>
    {
        let id = self.hash(n);
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: &self.buyer,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "refund_expired",
                    args: (&id,).into_val(&self.env),
                    sub_invokes: &[],
                },
            }])
            .try_refund_expired(&id)
    }
    fn refund(&self, n: u8) -> Order {
        let id = self.hash(n);
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: &self.buyer,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "refund_expired",
                    args: (&id,).into_val(&self.env),
                    sub_invokes: &[],
                },
            }])
            .refund_expired(&id)
    }
    fn bal(&self, a: &Address) -> i128 {
        token::Client::new(&self.env, &self.token).balance(a)
    }
}

#[test]
fn partial_completion_and_replay() {
    let f = Fixture::new();
    let client = FulfillClient::new(&f.env, &f.id);
    let o = f.create(1, 100, 10, 100);
    assert_eq!(
        (o.deposited, f.bal(&f.id), f.bal(&f.buyer)),
        (1000, 1000, 4000)
    );
    let o = f.accept(1, 2, 70);
    assert_eq!(
        (
            o.quantity_accepted,
            o.released,
            f.bal(&f.supplier),
            f.bal(&f.id)
        ),
        (70, 700, 700, 300)
    );
    let id = f.hash(1);
    let d = f.hash(2);
    let auth = MockAuth {
        address: &f.buyer,
        invoke: &MockAuthInvoke {
            contract: &f.id,
            fn_name: "accept_delivery",
            args: (&id, &d, 1u64, 70u64).into_val(&f.env),
            sub_invokes: &[],
        },
    };
    assert_eq!(
        client
            .mock_auths(&[auth])
            .try_accept_delivery(&id, &d, &1, &70),
        Err(Ok(Error::DeliveryExists))
    );
    assert_eq!((f.bal(&f.supplier), f.bal(&f.id)), (700, 300));
    let o = f.accept(1, 3, 30);
    assert_eq!(
        (o.status, o.released, f.bal(&f.id)),
        (Status::Completed, 1000, 0)
    );
}

#[test]
fn expiration_refunds_only_remainder() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    f.accept(1, 2, 70);
    f.env.ledger().set_timestamp(100);
    let o = f.refund(1);
    assert_eq!(
        (
            o.status,
            o.refunded,
            o.released,
            f.bal(&f.buyer),
            f.bal(&f.supplier),
            f.bal(&f.id)
        ),
        (Status::Refunded, 300, 700, 4300, 700, 0)
    );
}

#[test]
fn missing_authorization_rejects_acceptance() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    let id = f.hash(1);
    let delivery = f.hash(2);
    let result = FulfillClient::new(&f.env, &f.id)
        .mock_auths(&[])
        .try_accept_delivery(&id, &delivery, &0, &70);
    assert!(result.is_err());
    assert_eq!((f.bal(&f.supplier), f.bal(&f.id)), (0, 1000));
}

#[test]
fn boundaries_and_isolation() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    f.create(2, 100, 10, 100);
    f.accept(1, 5, 70);
    assert_eq!(f.try_accept(1, 6, 31), Err(Ok(Error::ExcessQuantity)));
    assert_eq!(f.try_refund(1), Err(Ok(Error::NotExpired)));
    f.accept(2, 5, 10); // Delivery IDs are scoped to the order.
    assert_eq!((f.bal(&f.supplier), f.bal(&f.id)), (800, 1200));
    f.env.ledger().set_timestamp(100);
    assert_eq!(f.try_accept(1, 7, 1), Err(Ok(Error::Expired)));
    f.refund(1);
    assert_eq!(f.try_refund(1), Err(Ok(Error::NotOpen)));
    assert_eq!(f.try_accept(1, 8, 1), Err(Ok(Error::NotOpen)));
    let second = FulfillClient::new(&f.env, &f.id).get_order(&f.hash(2));
    assert_eq!(
        (second.quantity_accepted, second.released, second.status),
        (10, 100, Status::Open)
    );
}

#[test]
fn refund_requires_buyer_auth() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    f.env.ledger().set_timestamp(100);
    assert!(FulfillClient::new(&f.env, &f.id)
        .mock_auths(&[])
        .try_refund_expired(&f.hash(1))
        .is_err());
    assert_eq!((f.bal(&f.id), f.bal(&f.buyer)), (1000, 4000));
}

#[test]
fn invalid_inputs_and_failed_funding_leave_no_order() {
    let f = Fixture::new();
    for result in [
        f.try_create(1, 0, 10, 100, &f.supplier),
        f.try_create(1, 1, 0, 100, &f.supplier),
        f.try_create(1, 1, -1, 100, &f.supplier),
        f.try_create(1, 1, 10, 10, &f.supplier),
        f.try_create(1, 1, 10, 100, &f.buyer),
    ] {
        assert_eq!(result, Err(Ok(Error::InvalidInput)));
    }
    assert_eq!(
        f.try_create(1, u64::MAX, i128::MAX, 100, &f.supplier),
        Err(Ok(Error::Overflow))
    );
    assert!(f.try_create(1, 600, 10, 100, &f.supplier).is_err());
    assert!(FulfillClient::new(&f.env, &f.id)
        .try_get_order(&f.hash(1))
        .is_err());
    assert_eq!((f.bal(&f.buyer), f.bal(&f.id)), (5000, 0));
    f.create(1, 100, 10, 100);
    assert_eq!(
        f.try_create(1, 100, 10, 100, &f.supplier),
        Err(Ok(Error::OrderExists))
    );
    assert_eq!((f.bal(&f.buyer), f.bal(&f.id)), (4000, 1000));
}

#[test]
fn acceptance_sequences_preserve_accounting() {
    for seed in 1..=20u8 {
        let f = Fixture::new();
        f.create(1, 100, 10, 100);
        let mut total = 0u64;
        for d in 2..=12u8 {
            let quantity = u64::from((seed.wrapping_mul(d) % 13) + 1).min(100 - total);
            if quantity == 0 {
                break;
            }
            let o = f.accept(1, d, quantity);
            total += quantity;
            assert_eq!(o.released, i128::from(total) * 10);
            assert_eq!(o.deposited, o.released + o.refunded + f.bal(&f.id));
            assert_eq!(f.bal(&f.supplier), o.released);
            if total == 100 {
                break;
            }
        }
        if total < 100 {
            f.env.ledger().set_timestamp(100);
            let o = f.refund(1);
            assert_eq!(o.deposited, o.released + o.refunded);
            assert_eq!(f.bal(&f.id), 0);
        }
    }
}

#[test]
fn failed_token_transfer_rolls_back_delivery() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    token::StellarAssetClient::new(&f.env, &f.token)
        .mock_auths(&[MockAuth {
            address: &f.admin,
            invoke: &MockAuthInvoke {
                contract: &f.token,
                fn_name: "set_authorized",
                args: (&f.supplier, false).into_val(&f.env),
                sub_invokes: &[],
            },
        }])
        .set_authorized(&f.supplier, &false);
    assert!(f.try_accept(1, 2, 70).is_err());
    let client = FulfillClient::new(&f.env, &f.id);
    let order = client.get_order(&f.hash(1));
    assert_eq!(
        (order.quantity_accepted, order.released, f.bal(&f.id)),
        (0, 0, 1000)
    );
    assert!(client.try_get_delivery(&f.hash(1), &f.hash(2)).is_err());
    token::StellarAssetClient::new(&f.env, &f.token)
        .mock_auths(&[MockAuth {
            address: &f.admin,
            invoke: &MockAuthInvoke {
                contract: &f.token,
                fn_name: "set_authorized",
                args: (&f.supplier, true).into_val(&f.env),
                sub_invokes: &[],
            },
        }])
        .set_authorized(&f.supplier, &true);
    assert_eq!(f.accept(1, 2, 70).released, 700);
}

#[test]
fn persistent_records_extend_before_expiry_and_still_reject_replay() {
    use soroban_sdk::testutils::storage::Persistent as _;
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    f.accept(1, 2, 70);
    let order_key = Key::Order(f.hash(1));
    let delivery_key = Key::Delivery(f.hash(1), f.hash(2));
    let initial = f.env.as_contract(&f.id, || {
        f.env.storage().persistent().get_ttl(&delivery_key)
    });
    assert!(initial >= TTL_EXTEND_TO - 1);
    f.env.ledger().set_sequence_number(400_100);
    let client = FulfillClient::new(&f.env, &f.id);
    client.get_order(&f.hash(1));
    client.get_delivery(&f.hash(1), &f.hash(2));
    let (order_ttl, delivery_ttl) = f.env.as_contract(&f.id, || {
        (
            f.env.storage().persistent().get_ttl(&order_key),
            f.env.storage().persistent().get_ttl(&delivery_key),
        )
    });
    assert!(order_ttl >= TTL_EXTEND_TO - 1 && delivery_ttl >= TTL_EXTEND_TO - 1);
    assert_eq!(f.try_accept(1, 2, 70), Err(Ok(Error::DeliveryExists)));
}

#[test]
fn archived_delivery_cannot_be_replayed_without_restoration() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    f.accept(1, 2, 70);
    f.env.ledger().set_sequence_number(TTL_EXTEND_TO + 1);
    assert_eq!(f.try_accept(1, 2, 70), Err(Ok(Error::DeliveryExists)));
}

#[test]
fn competing_stale_acceptances_cannot_over_release() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    f.accept(1, 2, 70);
    f.accept(1, 3, 30);
    assert_eq!(f.try_accept(1, 4, 30), Err(Ok(Error::NotOpen)));
    assert_eq!((f.bal(&f.supplier), f.bal(&f.id)), (1000, 0));
}

#[test]
fn unsolicited_surplus_is_not_credited_to_orders() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    token::StellarAssetClient::new(&f.env, &f.token)
        .mock_auths(&[MockAuth {
            address: &f.admin,
            invoke: &MockAuthInvoke {
                contract: &f.token,
                fn_name: "mint",
                args: (&f.id, 50i128).into_val(&f.env),
                sub_invokes: &[],
            },
        }])
        .mint(&f.id, &50);
    f.accept(1, 2, 70);
    f.env.ledger().set_timestamp(100);
    let result = f.refund(1);
    assert_eq!(
        (result.refunded, result.released, f.bal(&f.id)),
        (300, 700, 50)
    );
}

#[test]
fn bounded_invalid_and_valid_sequences_preserve_balances() {
    for seed in 1..=12u8 {
        let f = Fixture::new();
        f.create(1, 100, 10, 100);
        let client = FulfillClient::new(&f.env, &f.id);
        for step in 0..20u8 {
            let before = client.get_order(&f.hash(1));
            let balances = (f.bal(&f.buyer), f.bal(&f.supplier), f.bal(&f.id));
            let delivery = 2 + (step % 9);
            let qty = u64::from((seed.wrapping_mul(17).wrapping_add(step.wrapping_mul(11))) % 35);
            let outcome = f.try_accept(1, delivery, qty);
            let after = client.get_order(&f.hash(1));
            if outcome.is_err() {
                assert_eq!(before, after);
                assert_eq!(
                    balances,
                    (f.bal(&f.buyer), f.bal(&f.supplier), f.bal(&f.id))
                );
            }
            assert!(after.quantity_accepted <= after.quantity_total);
            assert_eq!(
                after.released,
                i128::from(after.quantity_accepted) * after.unit_price
            );
            assert_eq!(
                after.deposited,
                after.released + after.refunded + f.bal(&f.id)
            );
            if after.status == Status::Completed {
                break;
            }
        }
        if client.get_order(&f.hash(1)).status == Status::Open {
            f.env.ledger().set_timestamp(100);
            let after = f.refund(1);
            assert_eq!(after.deposited, after.released + after.refunded);
            assert_eq!(f.bal(&f.id), 0);
        }
    }
}

#[test]
fn stale_sequence_is_rejected_even_with_a_new_delivery_id() {
    let f = Fixture::new();
    f.create(1, 100, 10, 100);
    f.accept(1, 2, 20);
    let id = f.hash(1);
    let delivery = f.hash(3);
    let result = FulfillClient::new(&f.env, &f.id)
        .mock_auths(&[MockAuth {
            address: &f.buyer,
            invoke: &MockAuthInvoke {
                contract: &f.id,
                fn_name: "accept_delivery",
                args: (&id, &delivery, 0u64, 20u64).into_val(&f.env),
                sub_invokes: &[],
            },
        }])
        .try_accept_delivery(&id, &delivery, &0, &20);
    assert_eq!(result, Err(Ok(Error::InvalidSequence)));
    assert_eq!((f.bal(&f.supplier), f.bal(&f.id)), (200, 800));
}

impl Fixture {
    fn create_with_oracle(&self, n: u8, oracle: &Address) -> Order {
        let id = self.hash(n);
        let quantity = 100u64;
        let price = 10i128;
        let expiry = 100u64;
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: &self.buyer,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "create_order_with_oracle",
                    args: (
                        &id,
                        &self.buyer,
                        &self.supplier,
                        quantity,
                        price,
                        expiry,
                        oracle,
                    )
                        .into_val(&self.env),
                    sub_invokes: &[MockAuthInvoke {
                        contract: &self.token,
                        fn_name: "transfer",
                        args: (&self.buyer, &self.id, 1000i128).into_val(&self.env),
                        sub_invokes: &[],
                    }],
                },
            }])
            .create_order_with_oracle(
                &id,
                &self.buyer,
                &self.supplier,
                &quantity,
                &price,
                &expiry,
                oracle,
            )
    }
    fn try_oracle(
        &self,
        oracle: &Address,
        n: u8,
        delivery: u8,
        sequence: u64,
        quantity: u64,
        verdict: u8,
    ) -> Result<Result<Order, soroban_sdk::ConversionError>, Result<Error, soroban_sdk::InvokeError>>
    {
        let id = self.hash(n);
        let delivery = self.hash(delivery);
        let verdict = self.hash(verdict);
        FulfillClient::new(&self.env, &self.id)
            .mock_auths(&[MockAuth {
                address: oracle,
                invoke: &MockAuthInvoke {
                    contract: &self.id,
                    fn_name: "accept_oracle_delivery",
                    args: (&id, &delivery, sequence, quantity, &verdict).into_val(&self.env),
                    sub_invokes: &[],
                },
            }])
            .try_accept_oracle_delivery(&id, &delivery, &sequence, &quantity, &verdict)
    }
}

#[test]
fn oracle_opt_in_preserves_accounting_and_prevents_verdict_replay() {
    let f = Fixture::new();
    let oracle = Address::generate(&f.env);
    f.create_with_oracle(1, &oracle);
    f.create_with_oracle(2, &oracle);
    let client = FulfillClient::new(&f.env, &f.id);
    assert_eq!(client.get_oracle(&f.hash(1)), Some(oracle.clone()));
    let order = f.try_oracle(&oracle, 1, 3, 0, 70, 4).unwrap().unwrap();
    assert_eq!((order.quantity_accepted, order.released), (70, 700));
    assert_eq!(
        client.get_oracle_receipt(&f.hash(4)),
        Some(OracleReceipt {
            order_id: f.hash(1),
            delivery_id: f.hash(3),
            sequence: 0,
            quantity: 70,
        })
    );
    assert_eq!((f.bal(&f.supplier), f.bal(&f.id)), (700, 1300));
    assert_eq!(
        f.try_oracle(&oracle, 2, 5, 0, 10, 4),
        Err(Ok(Error::VerdictUsed))
    );
    assert_eq!(
        f.try_oracle(&oracle, 1, 3, 1, 10, 6),
        Err(Ok(Error::DeliveryExists))
    );
    assert_eq!(
        f.try_oracle(&oracle, 1, 7, 0, 10, 6),
        Err(Ok(Error::InvalidSequence))
    );
    assert_eq!(
        f.try_oracle(&oracle, 1, 7, 1, 31, 6),
        Err(Ok(Error::ExcessQuantity))
    );
    let complete = f.try_oracle(&oracle, 1, 7, 1, 30, 6).unwrap().unwrap();
    assert_eq!(
        (complete.status, complete.released),
        (Status::Completed, 1000)
    );
    assert_eq!((f.bal(&f.supplier), f.bal(&f.id)), (1000, 1000));
}

#[test]
fn oracle_authorization_and_opt_in_are_required() {
    let f = Fixture::new();
    let oracle = Address::generate(&f.env);
    let other = Address::generate(&f.env);
    f.create(1, 100, 10, 100);
    assert_eq!(
        f.try_oracle(&oracle, 1, 2, 0, 70, 3),
        Err(Ok(Error::OracleNotEnabled))
    );
    f.create_with_oracle(4, &oracle);
    let client = FulfillClient::new(&f.env, &f.id);
    assert!(client
        .mock_auths(&[])
        .try_accept_oracle_delivery(&f.hash(4), &f.hash(5), &0, &70, &f.hash(6))
        .is_err());
    assert!(f.try_oracle(&other, 4, 5, 0, 70, 6).is_err());
    assert_eq!(client.get_order(&f.hash(4)).released, 0);
    assert_eq!(f.bal(&f.supplier), 0);
}

#[test]
fn oracle_cannot_settle_after_expiry_and_buyer_can_refund() {
    let f = Fixture::new();
    let oracle = Address::generate(&f.env);
    f.create_with_oracle(1, &oracle);
    f.try_oracle(&oracle, 1, 2, 0, 70, 3).unwrap().unwrap();
    f.env.ledger().set_timestamp(100);
    assert_eq!(
        f.try_oracle(&oracle, 1, 4, 1, 30, 5),
        Err(Ok(Error::Expired))
    );
    let o = f.refund(1);
    assert_eq!(
        (o.released, o.refunded, f.bal(&f.supplier), f.bal(&f.id)),
        (700, 300, 700, 0)
    );
}

#[test]
fn oracle_transfer_failure_rolls_back_verdict_and_order() {
    let f = Fixture::new();
    let oracle = Address::generate(&f.env);
    f.create_with_oracle(1, &oracle);
    token::StellarAssetClient::new(&f.env, &f.token)
        .mock_auths(&[MockAuth {
            address: &f.admin,
            invoke: &MockAuthInvoke {
                contract: &f.token,
                fn_name: "set_authorized",
                args: (&f.supplier, false).into_val(&f.env),
                sub_invokes: &[],
            },
        }])
        .set_authorized(&f.supplier, &false);
    assert!(f.try_oracle(&oracle, 1, 2, 0, 70, 3).is_err());
    let client = FulfillClient::new(&f.env, &f.id);
    assert_eq!(client.get_order(&f.hash(1)).released, 0);
    assert_eq!(client.get_oracle_receipt(&f.hash(3)), None);
    assert!(client.try_get_delivery(&f.hash(1), &f.hash(2)).is_err());
    assert_eq!(f.bal(&f.id), 1000);
    token::StellarAssetClient::new(&f.env, &f.token)
        .mock_auths(&[MockAuth {
            address: &f.admin,
            invoke: &MockAuthInvoke {
                contract: &f.token,
                fn_name: "set_authorized",
                args: (&f.supplier, true).into_val(&f.env),
                sub_invokes: &[],
            },
        }])
        .set_authorized(&f.supplier, &true);
    assert_eq!(
        f.try_oracle(&oracle, 1, 2, 0, 70, 3)
            .unwrap()
            .unwrap()
            .released,
        700
    );
}

#[test]
fn oracle_order_creation_requires_buyer_authorization() {
    let f = Fixture::new();
    let oracle = Address::generate(&f.env);
    let client = FulfillClient::new(&f.env, &f.id);
    assert!(client
        .mock_auths(&[])
        .try_create_order_with_oracle(&f.hash(1), &f.buyer, &f.supplier, &100, &10, &100, &oracle,)
        .is_err());
    assert!(client.try_get_order(&f.hash(1)).is_err());
    assert_eq!(client.get_oracle(&f.hash(1)), None);
    assert_eq!((f.bal(&f.buyer), f.bal(&f.id)), (5000, 0));
}

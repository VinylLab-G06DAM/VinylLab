import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Barrier

import psycopg
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from desktop.order_desktop_api import app as desktop_app
from desktop.vinyl_desktop_api import app as desktop_catalog_app
from models.auth import create_access_token
from models.order import OrderCreate, cancel_order, create_order, get_order
from models.payment import (
    ProviderPaymentIntent,
    PaymentProviderError,
    ProviderRefund,
    create_payment_session,
    expire_online_orders,
    request_refund_if_needed,
)
from models.user import UserRecord
from movil.order_movil_api import app as mobile_app
import movil.order_movil_api as mobile_order_api
from movil.vinyl_movil_api import app as mobile_catalog_app
from scripts.migrate_purchases import run_migration

DATABASE_URL = os.environ.get("VINYLLAB_TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not DATABASE_URL,
    reason="Set VINYLLAB_TEST_DATABASE_URL to a disposable PostgreSQL database",
)
ROOT = Path(__file__).resolve().parents[1]


def execute_sql(connection, relative_path: str) -> None:
    connection.execute((ROOT / relative_path).read_text(encoding="utf-8"))


@pytest.fixture(scope="session", autouse=True)
def purchase_schema():
    if not DATABASE_URL:
        yield
        return
    with psycopg.connect(DATABASE_URL, autocommit=True) as connection:
        execute_sql(connection, "sql/ddl/01_users.sql")
        execute_sql(connection, "sql/ddl/02_vinyls.sql")
        execute_sql(connection, "sql/ddl/05_orders.sql")
        execute_sql(connection, "sql/ddl/06_stripe_payments.sql")
        execute_sql(connection, "sql/ddl/07_rentals.sql")
    yield


@pytest.fixture(autouse=True)
def purchase_database(monkeypatch, purchase_schema):
    if not DATABASE_URL:
        yield
        return
    monkeypatch.setenv("VINYLLAB_DATABASE_URL", DATABASE_URL)
    with psycopg.connect(DATABASE_URL, autocommit=True) as connection:
        connection.execute("TRUNCATE stripe_events, rentals, order_lines, orders, vinyls, users RESTART IDENTITY CASCADE")
        if connection.execute("SELECT to_regclass('vinyllab_schema_migrations')").fetchone()[0] is not None:
            connection.execute("TRUNCATE vinyllab_schema_migrations")
    yield


def seed_user_and_vinyls(user, *, stock: int = 5):
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute(
            "INSERT INTO users (id, name, email, is_active, password_hash) VALUES (%s, %s, %s, TRUE, %s)",
            (user.id, user.name, user.email, user.password_hash),
        )
        connection.execute(
            "INSERT INTO vinyls (id, name, author, price, is_active, stock, rental_price, rental_days, rental_available) "
            "VALUES (1, 'Kind of Blue', 'Miles Davis', 29.99, TRUE, %s, 5.00, 7, TRUE), "
            "(2, 'Inactive', 'Artist', 10.00, FALSE, 10, 4.00, 7, TRUE)",
            (stock,),
        )


def payload(key: str = "checkout-0001", quantity: int = 1) -> dict:
    return {
        "idempotency_key": key,
        "items": [{"vinyl_id": 1, "quantity": quantity}],
        "delivery_method": "PICKUP",
        "payment_method": "IN_STORE",
    }


def online_payload(key: str = "online-0001", quantity: int = 1) -> dict:
    return {**payload(key, quantity), "payment_method": "ONLINE"}


class FakeStripeGateway:
    publishable_key = "pk_test_vinyllab"

    def __init__(self):
        self.payment_intents = {}
        self.intent_creations = 0
        self.refund_creations = 0

    def create_payment_intent(self, *, order_id, amount, idempotency_key):
        self.intent_creations += 1
        intent = ProviderPaymentIntent(f"pi_test_{order_id}", f"pi_test_{order_id}_secret", False)
        self.payment_intents[intent.id] = intent
        return intent

    def retrieve_payment_intent(self, payment_intent_id):
        return self.payment_intents[payment_intent_id]

    def create_refund(self, *, order_id, payment_intent_id, idempotency_key):
        self.refund_creations += 1
        return ProviderRefund(f"re_test_{order_id}")

    def verify_webhook(self, raw, signature):
        if signature != "valid-test-signature":
            raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature")
        return json.loads(raw)


def stripe_event(event_id, event_type, value):
    return {
        "id": event_id,
        "type": event_type,
        "livemode": False,
        "data": {"object": value},
    }


def succeeded_payment(order, intent_id):
    return {
        "id": intent_id,
        "status": "succeeded",
        "currency": "eur",
        "amount_received": int(round(order["total"] * 100)),
        "metadata": {"order_id": str(order["id"])},
    }


@pytest.fixture
def mobile_orders(alice):
    seed_user_and_vinyls(alice)
    with TestClient(mobile_app) as client:
        client.headers["Authorization"] = f"Bearer {create_access_token(alice)}"
        yield client


@pytest.fixture
def desktop_orders(admin_headers):
    with TestClient(desktop_app, headers=admin_headers) as client:
        yield client


def test_server_calculates_prices_and_shipping_and_retry_returns_same_order(mobile_orders):
    body = {
        **payload(quantity=2),
        "payment_method": "ONLINE",
        "delivery_method": "SHIPPING",
        "shipping_address": {
            "name": "Ana", "address": "Calle Mayor 1", "postal_code": "28001",
            "city": "Madrid", "province": "Madrid", "phone": "600000000", "country": "ES",
        },
    }
    created = mobile_orders.post("/orders", json=body)
    retried = mobile_orders.post("/orders", json=body)
    assert created.status_code == 201
    assert retried.status_code == 200
    assert created.json()["id"] == retried.json()["id"]
    assert created.json()["subtotal"] == 59.98
    assert created.json()["shipping_cost"] == 5.0
    assert created.json()["total"] == 64.98
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 3
        assert connection.execute("SELECT count(*) AS count FROM orders").fetchone()["count"] == 1


def test_server_rejects_inactive_or_insufficient_catalog_stock(mobile_orders):
    inactive = mobile_orders.post("/orders", json={
        **payload("inactive-0001"), "items": [{"vinyl_id": 2, "quantity": 1}],
    })
    insufficient = mobile_orders.post("/orders", json=payload("stock-0001", quantity=6))
    assert inactive.status_code == 409
    assert inactive.json()["detail"]["message"] == "Vinyl is inactive"
    assert insufficient.status_code == 409
    assert insufficient.json()["detail"] == {"message": "Insufficient stock", "vinyl_id": 1, "available": 5}


def test_authenticated_account_registered_after_migration_is_synchronized(alice):
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute(
            "INSERT INTO vinyls (id, name, author, price, is_active, stock) "
            "VALUES (1, 'Kind of Blue', 'Miles Davis', 29.99, TRUE, 1)"
        )
    with TestClient(mobile_app, headers={"Authorization": f"Bearer {create_access_token(alice)}"}) as client:
        assert client.post("/orders", json=payload()).status_code == 201
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        stored = connection.execute("SELECT email FROM users WHERE id = %s", (alice.id,)).fetchone()
        assert stored["email"] == alice.email


def test_client_only_sees_and_cancels_own_order_once(mobile_orders, bob):
    created = mobile_orders.post("/orders", json=payload()).json()
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute(
            "INSERT INTO users (id, name, email, is_active, password_hash) VALUES (%s, %s, %s, TRUE, %s)",
            (bob.id, bob.name, bob.email, bob.password_hash),
        )
    with TestClient(mobile_app, headers={"Authorization": f"Bearer {create_access_token(bob)}"}) as other:
        assert other.get(f"/orders/{created['id']}").status_code == 404
        assert other.post(f"/orders/{created['id']}/cancel").status_code == 404
        assert other.get("/orders").json() == []
    first = mobile_orders.post(f"/orders/{created['id']}/cancel")
    second = mobile_orders.post(f"/orders/{created['id']}/cancel")
    assert first.status_code == second.status_code == 200
    assert first.json()["fulfillment_status"] == "CANCELLED"
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 5


def test_mobile_and_admin_order_routes_require_their_own_role(alice):
    seed_user_and_vinyls(alice)
    client_headers = {"Authorization": f"Bearer {create_access_token(alice)}"}
    with TestClient(mobile_app) as anonymous_mobile:
        assert anonymous_mobile.get("/orders").status_code == 401
    with TestClient(desktop_app) as desktop_with_client_token:
        assert desktop_with_client_token.get("/orders", headers=client_headers).status_code == 401


def test_preparation_is_independent_but_delivery_requires_payment(mobile_orders, desktop_orders):
    order_id = mobile_orders.post("/orders", json=payload()).json()["id"]
    prepared = desktop_orders.put(f"/orders/{order_id}/fulfillment", json={"status": "PREPARING"})
    ready = desktop_orders.put(f"/orders/{order_id}/fulfillment", json={"status": "READY"})
    blocked = desktop_orders.put(f"/orders/{order_id}/fulfillment", json={"status": "DELIVERED"})
    assert prepared.json()["payment_status"] == "PENDING"
    assert ready.json()["fulfillment_status"] == "READY"
    assert blocked.status_code == 409
    assert desktop_orders.put(f"/orders/{order_id}/payment", json={"status": "PAID"}).status_code == 200
    delivered = desktop_orders.put(f"/orders/{order_id}/fulfillment", json={"status": "DELIVERED"})
    assert delivered.status_code == 200
    assert delivered.json()["fulfillment_status"] == "DELIVERED"
    assert mobile_orders.post(f"/orders/{order_id}/cancel").status_code == 409


def test_catalogs_share_stock_with_orders(mobile_orders, desktop_orders, admin_headers):
    with (
        TestClient(mobile_catalog_app) as catalog,
        TestClient(desktop_catalog_app, headers=admin_headers) as desktop_catalog,
    ):
        assert catalog.get("/vinyls/1").json()["stock"] == 5
        initial = desktop_catalog.get("/vinyls/1").json()
        assert initial.pop("id") == 1
        created = mobile_orders.post("/orders", json=payload(quantity=3))
        assert created.status_code == 201
        order_id = created.json()["id"]
        assert catalog.get("/vinyls/1").json()["stock"] == 2

        assert desktop_orders.put(f"/orders/{order_id}/payment", json={"status": "PAID"}).status_code == 200
        for status in ("PREPARING", "READY", "DELIVERED"):
            assert desktop_orders.put(f"/orders/{order_id}/fulfillment", json={"status": status}).status_code == 200

        assert catalog.get("/vinyls/1").json()["stock"] == 2
        assert {item["id"]: item["stock"] for item in catalog.get("/vinyls").json()} == {1: 2}
        assert {item["id"]: item["stock"] for item in desktop_catalog.get("/vinyls").json()} == {1: 2, 2: 10}

        insufficient = mobile_orders.post("/orders", json=payload("another-order", quantity=3))
        assert insufficient.status_code == 409
        assert insufficient.json()["detail"]["available"] == 2

        stale = desktop_catalog.put("/vinyls/1", json={**initial, "stock": 4, "expected_stock": 5})
        assert stale.status_code == 409
        metadata_only = desktop_catalog.put("/vinyls/1", json={**initial, "description": "Jazz", "expected_stock": 5})
        assert metadata_only.json()["stock"] == 2
        restocked = desktop_catalog.put("/vinyls/1", json={**initial, "stock": 4, "expected_stock": 2})
        assert restocked.json()["stock"] == catalog.get("/vinyls/1").json()["stock"] == 4
        assert desktop_catalog.delete("/vinyls/1").status_code == 409


def test_simultaneous_retries_create_one_order_and_one_stock_discount(alice):
    seed_user_and_vinyls(alice, stock=2)
    order_payload = OrderCreate.model_validate(payload(quantity=2))
    barrier = Barrier(6)

    def confirm():
        barrier.wait()
        return create_order(alice, order_payload)[0].id

    with ThreadPoolExecutor(max_workers=6) as executor:
        ids = list(executor.map(lambda _: confirm(), range(6)))
    assert len(set(ids)) == 1
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 0
        assert connection.execute("SELECT count(*) AS count FROM orders").fetchone()["count"] == 1


def test_competing_orders_never_make_stock_negative(alice):
    seed_user_and_vinyls(alice, stock=1)
    barrier = Barrier(2)

    def confirm(key):
        barrier.wait()
        try:
            return create_order(alice, OrderCreate.model_validate(payload(key)))[0].id
        except HTTPException as error:
            return error.status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(confirm, ["checkout-a", "checkout-b"]))
    assert sorted(isinstance(result, int) and result == 409 for result in results) == [False, True]
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 0
        assert connection.execute("SELECT count(*) AS count FROM orders").fetchone()["count"] == 1


def test_simultaneous_cancellations_restore_stock_once(alice):
    seed_user_and_vinyls(alice, stock=1)
    order_id = create_order(alice, OrderCreate.model_validate(payload()))[0].id
    barrier = Barrier(4)

    def cancel():
        barrier.wait()
        return cancel_order(order_id, alice.id).fulfillment_status.value

    with ThreadPoolExecutor(max_workers=4) as executor:
        states = list(executor.map(lambda _: cancel(), range(4)))
    assert states == ["CANCELLED"] * 4
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 1


def test_current_json_migration_is_repeatable_and_verifiable(tmp_path):
    users = tmp_path / "users.json"
    vinyls = tmp_path / "vinyls.json"
    users.write_text(json.dumps({"users": [{
        "id": 8, "name": "Migration User", "email": "MIGRATION@EXAMPLE.COM", "is_active": True,
        "password_hash": "salt$digest",
    }]}), encoding="utf-8")
    vinyls.write_text(json.dumps({"vinyls": [{
        "id": 9, "name": "Migration Vinyl", "author": "Artist", "price": 12.5,
        "is_active": True, "stock": 4,
    }]}), encoding="utf-8")
    assert run_migration(users, vinyls, apply=True) == {"mode": "apply-and-verify", "users": 1, "vinyls": 1}
    assert run_migration(users, vinyls, apply=False) == {"mode": "verify-only", "users": 1, "vinyls": 1}
    migrated_user = UserRecord(
        id=8, name="Migration User", email="migration@example.com", is_active=True,
        password_hash="salt$digest",
    )
    create_order(migrated_user, OrderCreate.model_validate({
        "idempotency_key": "migration-order",
        "items": [{"vinyl_id": 9, "quantity": 1}],
        "delivery_method": "PICKUP",
        "payment_method": "IN_STORE",
    }))
    with pytest.raises(RuntimeError, match="after orders"):
        run_migration(users, vinyls, apply=True)
    assert run_migration(users, vinyls, apply=False, catalog_cutover=True)["mode"] == "catalog-cutover"
    assert run_migration(users.with_suffix('.bak'), vinyls.with_suffix('.bak'), apply=False, catalog_cutover=True)["mode"] == "catalog-already-migrated"
    with psycopg.connect(DATABASE_URL) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 9").fetchone()[0] == 3


def test_online_session_is_idempotent_and_exposes_no_card_data(mobile_orders, monkeypatch):
    gateway = FakeStripeGateway()
    monkeypatch.setattr(mobile_order_api, "get_payment_gateway", lambda: gateway)
    order = mobile_orders.post("/orders", json=online_payload()).json()

    first = mobile_orders.post(f"/orders/{order['id']}/payment-session")
    second = mobile_orders.post(f"/orders/{order['id']}/payment-session")

    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert first.json()["publishable_key"].startswith("pk_test_")
    assert first.json()["client_secret"].startswith("pi_test_")
    assert gateway.intent_creations == 1
    serialized = json.dumps(first.json()).lower()
    assert "card_number" not in serialized and "cvc" not in serialized
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        columns = connection.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name = 'orders'"
        ).fetchall()
        assert not {"card_number", "card_cvc", "card_expiry"} & {row["column_name"] for row in columns}


def test_only_valid_test_webhook_marks_online_order_paid(mobile_orders, monkeypatch):
    gateway = FakeStripeGateway()
    monkeypatch.setattr(mobile_order_api, "get_payment_gateway", lambda: gateway)
    order = mobile_orders.post("/orders", json=online_payload()).json()
    session = mobile_orders.post(f"/orders/{order['id']}/payment-session").json()
    event = stripe_event("evt_payment_1", "payment_intent.succeeded", succeeded_payment(order, session["client_secret"].split("_secret")[0]))

    invalid = mobile_orders.post(
        "/payments/stripe/webhook", json=event, headers={"Stripe-Signature": "invalid"}
    )
    assert invalid.status_code == 400
    assert mobile_orders.get(f"/orders/{order['id']}").json()["payment_status"] == "PENDING"

    accepted = mobile_orders.post(
        "/payments/stripe/webhook", json=event, headers={"Stripe-Signature": "valid-test-signature"}
    )
    duplicate = mobile_orders.post(
        "/payments/stripe/webhook", json=event, headers={"Stripe-Signature": "valid-test-signature"}
    )
    assert accepted.json() == {"received": True, "duplicate": False}
    assert duplicate.json() == {"received": True, "duplicate": True}
    assert mobile_orders.get(f"/orders/{order['id']}").json()["payment_status"] == "PAID"


def test_expiry_restores_stock_once_and_late_payment_is_refunded_once(mobile_orders, monkeypatch):
    gateway = FakeStripeGateway()
    monkeypatch.setattr(mobile_order_api, "get_payment_gateway", lambda: gateway)
    order = mobile_orders.post("/orders", json=online_payload()).json()
    session = mobile_orders.post(f"/orders/{order['id']}/payment-session").json()
    intent_id = session["client_secret"].split("_secret")[0]
    expired_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute("UPDATE orders SET payment_expires_at = %s WHERE id = %s", (expired_at, order["id"]))

    assert expire_online_orders(now=datetime.now(timezone.utc)) == 1
    assert expire_online_orders(now=datetime.now(timezone.utc)) == 0
    expired = mobile_orders.get(f"/orders/{order['id']}").json()
    assert expired["fulfillment_status"] == "CANCELLED"
    assert expired["payment_status"] == "CANCELLED"
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 5

    event = stripe_event("evt_late_1", "payment_intent.succeeded", succeeded_payment(order, intent_id))
    first = mobile_orders.post(
        "/payments/stripe/webhook", json=event, headers={"Stripe-Signature": "valid-test-signature"}
    )
    retry = mobile_orders.post(
        "/payments/stripe/webhook", json=event, headers={"Stripe-Signature": "valid-test-signature"}
    )
    assert first.status_code == retry.status_code == 200
    assert gateway.refund_creations == 1
    refund_pending = mobile_orders.get(f"/orders/{order['id']}").json()
    assert refund_pending["fulfillment_status"] == "CANCELLED"
    assert refund_pending["payment_status"] == "REFUND_PENDING"
    assert refund_pending["refund_requested_at"] is not None
    assert refund_pending["refunded_at"] is None

    refund_event = stripe_event("evt_refund_1", "refund.updated", {
        "id": f"re_test_{order['id']}",
        "payment_intent": intent_id,
        "status": "succeeded",
        "currency": "eur",
        "amount": int(round(order["total"] * 100)),
    })
    confirmed = mobile_orders.post(
        "/payments/stripe/webhook", json=refund_event, headers={"Stripe-Signature": "valid-test-signature"}
    )
    assert confirmed.status_code == 200
    refunded = mobile_orders.get(f"/orders/{order['id']}").json()
    assert refunded["payment_status"] == "REFUNDED"
    assert refunded["refunded_at"] is not None
    assert mobile_orders.post(f"/orders/{order['id']}/cancel").status_code == 200
    assert gateway.refund_creations == 1


def test_concurrent_online_cancellation_requests_one_refund(alice):
    seed_user_and_vinyls(alice, stock=1)
    gateway = FakeStripeGateway()
    order = create_order(alice, OrderCreate.model_validate(online_payload()))[0]
    create_payment_session(order.id, alice.id, gateway)
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute("UPDATE orders SET payment_status = 'PAID' WHERE id = %s", (order.id,))
    barrier = Barrier(4)

    def cancel_and_refund():
        barrier.wait()
        cancelled = cancel_order(order.id, alice.id)
        return request_refund_if_needed(cancelled.id, gateway).payment_status.value

    with ThreadPoolExecutor(max_workers=4) as executor:
        states = list(executor.map(lambda _: cancel_and_refund(), range(4)))
    assert states == ["REFUND_PENDING"] * 4
    assert gateway.refund_creations == 1
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 1


def test_failed_refund_request_remains_retryable(alice):
    seed_user_and_vinyls(alice, stock=1)
    gateway = FakeStripeGateway()
    order = create_order(alice, OrderCreate.model_validate(online_payload()))[0]
    create_payment_session(order.id, alice.id, gateway)
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute("UPDATE orders SET payment_status = 'PAID' WHERE id = %s", (order.id,))
    cancelled = cancel_order(order.id, alice.id)

    original = gateway.create_refund
    gateway.create_refund = lambda **_kwargs: (_ for _ in ()).throw(PaymentProviderError("temporary"))
    with pytest.raises(PaymentProviderError, match="temporary"):
        request_refund_if_needed(cancelled.id, gateway)
    pending = get_order(cancelled.id, alice.id)
    assert pending.payment_status.value == "REFUND_PENDING"
    assert pending.refund_requested_at is None
    assert pending.stripe_refund_id is None

    gateway.create_refund = original
    retried = request_refund_if_needed(cancelled.id, gateway)
    assert retried.refund_requested_at is not None
    assert retried.stripe_refund_id == f"re_test_{order.id}"


def test_stripe_schema_migration_is_repeatable():
    with psycopg.connect(DATABASE_URL, autocommit=True) as connection:
        execute_sql(connection, "sql/ddl/06_stripe_payments.sql")
        execute_sql(connection, "sql/ddl/06_stripe_payments.sql")
        assert connection.execute("SELECT to_regclass('public.stripe_events')").fetchone()[0] == "stripe_events"


def test_rental_hold_is_idempotent_and_restores_stock_once(mobile_orders):
    body = {"idempotency_key": "rental-0001", "vinyl_id": 1}
    created = mobile_orders.post("/rentals", json=body)
    retried = mobile_orders.post("/rentals", json=body)

    assert created.status_code == 201
    assert retried.status_code == 200
    assert created.json()["id"] == retried.json()["id"]
    assert created.json()["price"] == 5.0
    assert created.json()["rental_days"] == 7
    assert created.json()["status"] == "RESERVED"
    assert mobile_orders.get("/rentals").json() == [created.json()]
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 4

    cancelled = mobile_orders.post(f"/rentals/{created.json()['id']}/cancel")
    repeated = mobile_orders.post(f"/rentals/{created.json()['id']}/cancel")
    assert cancelled.status_code == 200
    assert repeated.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 5


def test_expired_rental_hold_releases_stock_once(mobile_orders):
    created = mobile_orders.post("/rentals", json={"idempotency_key": "rental-expiry", "vinyl_id": 1}).json()
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute(
            "UPDATE rentals SET hold_expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute' WHERE id = %s",
            (created["id"],),
        )

    first = mobile_orders.get("/rentals").json()[0]
    second = mobile_orders.get("/rentals").json()[0]
    assert first["status"] == "EXPIRED"
    assert second["status"] == "EXPIRED"
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as connection:
        assert connection.execute("SELECT stock FROM vinyls WHERE id = 1").fetchone()["stock"] == 5

import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

import psycopg
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from desktop.order_desktop_api import app as desktop_app
from models.auth import create_access_token
from models.order import OrderCreate, cancel_order, create_order
from models.user import UserRecord
from movil.order_movil_api import app as mobile_app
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
    yield


@pytest.fixture(autouse=True)
def purchase_database(monkeypatch, purchase_schema):
    if not DATABASE_URL:
        yield
        return
    monkeypatch.setenv("VINYLLAB_DATABASE_URL", DATABASE_URL)
    with psycopg.connect(DATABASE_URL, autocommit=True) as connection:
        connection.execute("TRUNCATE order_lines, orders, vinyls, users RESTART IDENTITY CASCADE")
    yield


def seed_user_and_vinyls(user, *, stock: int = 5):
    with psycopg.connect(DATABASE_URL) as connection:
        connection.execute(
            "INSERT INTO users (id, name, email, is_active, password_hash) VALUES (%s, %s, %s, TRUE, %s)",
            (user.id, user.name, user.email, user.password_hash),
        )
        connection.execute(
            "INSERT INTO vinyls (id, name, author, price, is_active, stock) "
            "VALUES (1, 'Kind of Blue', 'Miles Davis', 29.99, TRUE, %s), "
            "(2, 'Inactive', 'Artist', 10.00, FALSE, 10)",
            (stock,),
        )


def payload(key: str = "checkout-0001", quantity: int = 1) -> dict:
    return {
        "idempotency_key": key,
        "items": [{"vinyl_id": 1, "quantity": quantity}],
        "delivery_method": "PICKUP",
        "payment_method": "IN_STORE",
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

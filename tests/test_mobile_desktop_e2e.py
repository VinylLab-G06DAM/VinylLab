"""E2E mobile ↔ desktop over the real FastAPI apps (issue #59).

Android (mobile-app/src/personalApi.js) registers, logs in and books a service. Reception, using the
same requests as desktop-app/electron/api-client.ts, finds it in the daily agenda, confirms it and later
reassigns its slot. Android then reads the administrative changes. Data is fictitious and isolated in
temporary files; the five desktop APIs share one JWT secret and administrator file.
"""

import json

import pytest
from fastapi.testclient import TestClient

import models.reservation as reservation_model
import models.service as service_model
from desktop.client_desktop_api import app as desktop_clients_app
from desktop.reservation_desktop_api import app as desktop_reservations_app
from desktop.service_desktop_api import app as desktop_services_app
from movil.reservation_movil_api import app as movil_reservations_app
from movil.user_movil_api import app as movil_users_app

DAY = "2026-12-04"  # Friday after FROZEN_NOW (conftest)
ADMIN = {"username": "test-admin", "password": "test-only-admin-password"}


@pytest.fixture(autouse=True)
def isolated_catalog(tmp_path, monkeypatch):
    real = [service_model.SERVICE_DDBB_PATH, reservation_model.RESERVATIONS_PATH]
    before = [path.read_bytes() if path.exists() else None for path in real]

    services = tmp_path / "services_ddbb.json"
    services.write_text(json.dumps({"services": [
        {"id": 1, "name": "Limpieza de vinilos", "description": "", "price": 12, "duration_minutes": 45, "is_active": True},
    ]}), encoding="utf-8")
    reservations = tmp_path / "reservations_ddbb.json"
    reservations.write_text('{"reservations": []}', encoding="utf-8")
    monkeypatch.setattr(service_model, "SERVICE_DDBB_PATH", services)
    monkeypatch.setattr(reservation_model, "RESERVATIONS_PATH", reservations)

    yield

    assert [path.read_bytes() if path.exists() else None for path in real] == before, "E2E must not modify ddbb/"


@pytest.fixture
def android():
    """The Android client: users and reservations APIs with the client's JWT."""
    users = TestClient(movil_users_app)
    users.post("/users/register", json={
        "name": "Elena Prueba", "email": "elena.prueba@ejemplo.test", "password": "clave-ficticia", "phone": None,
    }).raise_for_status()
    session = users.post("/users/login", json={"email": "elena.prueba@ejemplo.test", "password": "clave-ficticia"}).json()
    reservations = TestClient(movil_reservations_app, headers={"Authorization": f"Bearer {session['access_token']}"})
    return session["user"], reservations


@pytest.fixture
def reception():
    """The desktop app: one admin login on the clients API, the same Bearer token on every desktop API."""
    login = TestClient(desktop_clients_app).post("/admin/login", json=ADMIN)
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    return {
        "reservations": TestClient(desktop_reservations_app, headers=headers),
        "services": TestClient(desktop_services_app, headers=headers),
        "clients": TestClient(desktop_clients_app, headers=headers),
    }


def test_android_booking_reaches_desktop_and_admin_changes_return_to_android(android, reception):
    user, phone = android

    created = phone.post("/postreservation", json={
        "service_id": 1, "reservation_date": DAY, "starts_at": "10:00:00", "ends_at": "10:45:00",
        "notes": "Reserva creada desde Android", "client_id": user["id"],
    })
    assert created.status_code == 201
    booking = created.json()
    assert booking["status"] == "PENDING"

    agenda = reception["reservations"].get("/getreservations", params={"date": DAY})
    assert agenda.status_code == 200
    assert [(r["id"], r["client_id"], r["status"]) for r in agenda.json()] == [(booking["id"], user["id"], "PENDING")]
    assert reception["clients"].get(f"/clients/{user['id']}").json()["name"] == "Elena Prueba"

    confirmed = reception["reservations"].put(f"/putreservation/{booking['id']}", json={**booking, "status": "CONFIRMED"})
    assert confirmed.status_code == 200
    mine = phone.get("/getreservations", params={"client_id": user["id"]}).json()
    assert [(r["id"], r["status"]) for r in mine] == [(booking["id"], "CONFIRMED")]

    moved = reception["reservations"].put(f"/putreservation/{booking['id']}", json={
        **confirmed.json(), "starts_at": "11:00:00", "ends_at": "11:45:00",
    })
    assert moved.status_code == 200
    mine = phone.get("/getreservations", params={"client_id": user["id"]}).json()
    assert [(r["starts_at"], r["ends_at"], r["status"]) for r in mine] == [("11:00:00", "11:45:00", "CONFIRMED")]


def test_android_cancellation_frees_the_slot_seen_by_desktop(android, reception):
    user, phone = android
    booking = phone.post("/postreservation", json={
        "service_id": 1, "reservation_date": DAY, "starts_at": "12:00:00", "ends_at": "12:45:00", "notes": None,
        "client_id": user["id"],
    }).json()

    overlapping = {"client_id": user["id"], "service_id": 1, "reservation_date": DAY, "starts_at": "12:15:00", "ends_at": "13:00:00"}
    assert reception["reservations"].post("/postreservation", json=overlapping).status_code == 409

    assert phone.put(f"/putreservation/{booking['id']}", json={**booking, "status": "CANCELLED"}).status_code == 200
    agenda = reception["reservations"].get("/getreservations", params={"date": DAY, "client_id": user["id"]}).json()
    assert [r["status"] for r in agenda] == ["CANCELLED"]
    assert reception["reservations"].post("/postreservation", json=overlapping).status_code == 201

    # RN-4 of spec 003: the service now has reservations, so desktop must deactivate instead of deleting.
    assert reception["services"].delete("/services/1").status_code == 409
    assert reception["services"].patch("/services/1/deactivate").json()["is_active"] is False


def test_desktop_rejects_client_tokens_and_android_rejects_admin_tokens(android, reception):
    _, phone = android
    client_token = phone.headers["Authorization"]
    assert TestClient(desktop_reservations_app, headers={"Authorization": client_token}).get("/getreservations").status_code == 401

    admin_token = reception["reservations"].headers["Authorization"]
    admin_as_phone = TestClient(movil_reservations_app, headers={"Authorization": admin_token})
    assert admin_as_phone.get("/getreservations", params={"client_id": 1}).status_code == 401

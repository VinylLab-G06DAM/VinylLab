"""Tests for SDD spec 003-services (CA-1 .. CA-9)."""

import json

import pytest
from fastapi.testclient import TestClient

import models.reservation as reservation_model
import models.service as service_model
from desktop.reservation_desktop_api import app as desktop_reservations_app
from desktop.service_desktop_api import app as desktop_app
from movil.reservation_movil_api import app as movil_reservations_app
from movil.service_movil_api import app as movil_app

VALID = {"name": "Limpieza", "description": "Ultrasonidos", "price": 15, "duration_minutes": 60}


def reservation(id, service_id, status):
    return {"id": id, "client_id": 1, "service_id": service_id, "reservation_date": "2026-12-04",
            "starts_at": "10:00:00", "ends_at": "11:00:00", "status": status, "notes": None}


@pytest.fixture(autouse=True)
def data_files(tmp_path, monkeypatch):
    """Redirect services and reservations JSON DBs to temp files; ddbb/ must stay untouched."""
    real = [service_model.SERVICE_DDBB_PATH, reservation_model.RESERVATIONS_PATH]
    before = [p.read_bytes() if p.exists() else None for p in real]

    services = tmp_path / "services_ddbb.json"
    services.write_text(json.dumps({"services": [
        {"id": 1, "name": "Limpieza", "price": 15, "duration_minutes": 60, "is_active": True},
        {"id": 2, "name": "Digitalización", "price": 10, "duration_minutes": 30, "is_active": False},
        {"id": 3, "name": "Grabación", "price": 60, "duration_minutes": 120, "is_active": True},
        {"id": 4, "name": "Tasación", "price": 20, "duration_minutes": 60, "is_active": True},
    ]}), encoding="utf-8")
    reservations = tmp_path / "reservations_ddbb.json"
    reservations.write_text(json.dumps({"reservations": [
        reservation(1, 1, "CONFIRMED"),
        reservation(2, 3, "CANCELLED"),
    ]}), encoding="utf-8")
    monkeypatch.setattr(service_model, "SERVICE_DDBB_PATH", services)
    monkeypatch.setattr(reservation_model, "RESERVATIONS_PATH", reservations)

    yield services

    after = [p.read_bytes() if p.exists() else None for p in real]
    assert after == before, "Tests must not modify ddbb/"


@pytest.fixture
def movil():
    return TestClient(movil_app)


@pytest.fixture
def desktop(admin_headers):
    return TestClient(desktop_app, headers=admin_headers)


def ids(response):
    return [s["id"] for s in response.json()]


# --- CA-1: mobile list only active ----------------------------------------

def test_mobile_list_returns_only_active_services(movil, desktop):
    response = movil.get("/services")

    assert response.status_code == 200
    assert ids(response) == [1, 3, 4]
    assert ids(desktop.get("/services")) == [1, 2, 3, 4]


# --- CA-2: detail ---------------------------------------------------------

def test_detail_of_existing_service_returns_200(movil, desktop):
    assert movil.get("/services/1").json()["duration_minutes"] == 60
    assert desktop.get("/services/2").status_code == 200


def test_detail_of_unknown_service_returns_404(movil, desktop):
    assert movil.get("/services/999").status_code == 404
    assert desktop.get("/services/999").status_code == 404


def test_mobile_detail_of_inactive_service_returns_404(movil):
    assert movil.get("/services/2").status_code == 404


# --- CA-3: create ---------------------------------------------------------

def test_create_service_assigns_next_id_and_persists(desktop, data_files):
    response = desktop.post("/services", json={**VALID, "id": 99})

    assert response.status_code == 201
    assert response.json() == {**VALID, "id": 5, "is_active": True}
    stored = json.loads(data_files.read_text(encoding="utf-8"))["services"]
    assert stored[-1]["id"] == 5


def test_create_service_in_empty_db_starts_at_id_1(desktop, data_files):
    data_files.unlink()

    assert desktop.get("/services").json() == []
    assert desktop.post("/services", json=VALID).json()["id"] == 1


# --- CA-4: validation -----------------------------------------------------

@pytest.mark.parametrize("payload", [
    {**VALID, "price": -1},
    {**VALID, "name": ""},
    {**VALID, "name": "   "},
    {"description": "No name", "price": 10, "duration_minutes": 60},
])
def test_invalid_data_returns_422(desktop, payload):
    assert desktop.post("/services", json=payload).status_code == 422
    assert desktop.put("/services/1", json=payload).status_code == 422


# --- CA-5: unknown id -----------------------------------------------------

def test_update_deactivate_or_delete_unknown_service_returns_404(desktop):
    assert desktop.put("/services/999", json=VALID).status_code == 404
    assert desktop.patch("/services/999/deactivate").status_code == 404
    assert desktop.delete("/services/999").status_code == 404


def test_update_existing_service(desktop):
    response = desktop.put("/services/4", json={**VALID, "duration_minutes": 90})

    assert response.status_code == 200
    assert response.json()["duration_minutes"] == 90
    assert desktop.get("/services/4").json()["name"] == "Limpieza"


def test_deactivate_hides_service_from_mobile(movil, desktop):
    response = desktop.patch("/services/4/deactivate")

    assert response.status_code == 200
    assert response.json()["is_active"] is False
    assert 4 not in ids(movil.get("/services"))
    assert 4 in ids(desktop.get("/services"))


# --- CA-7: duration validation --------------------------------------------

@pytest.mark.parametrize("duration", [None, 0, -30, 1441])
def test_invalid_duration_returns_422(desktop, duration):
    payload = {k: v for k, v in VALID.items() if k != "duration_minutes"}
    if duration is not None:
        payload["duration_minutes"] = duration

    assert desktop.post("/services", json=payload).status_code == 422
    assert desktop.put("/services/1", json=payload).status_code == 422


def test_max_duration_is_accepted(desktop):
    assert desktop.post("/services", json={**VALID, "duration_minutes": 1440}).status_code == 201


# --- CA-8 / CA-9: delete with or without reservations ---------------------

@pytest.mark.parametrize("service_id", [1, 3], ids=["active-reservation", "cancelled-reservation"])
def test_delete_service_with_reservations_returns_409(desktop, service_id):
    response = desktop.delete(f"/services/{service_id}")

    assert response.status_code == 409
    assert desktop.get(f"/services/{service_id}").status_code == 200


def test_delete_service_without_reservations_returns_200(desktop):
    response = desktop.delete("/services/4")

    assert response.status_code == 200
    assert response.json()["service"]["id"] == 4
    assert desktop.get("/services/4").status_code == 404


# --- CA-6: reservations and inactive services -----------------------------

def booking(service_id, client_id=1):
    return {"client_id": client_id, "service_id": service_id, "reservation_date": "2026-12-10",
            "starts_at": "10:00:00", "ends_at": "11:00:00"}


@pytest.fixture
def reservations_desktop(admin_headers):
    return TestClient(desktop_reservations_app, headers=admin_headers)


def test_booking_inactive_service_returns_400(reservations_desktop, alice):
    from models.auth import create_access_token

    movil_reservations = TestClient(movil_reservations_app)
    movil_reservations.headers["Authorization"] = f"Bearer {create_access_token(alice)}"

    assert reservations_desktop.post("/postreservation", json=booking(2, alice.id)).status_code == 400
    assert movil_reservations.post("/postreservation", json=booking(2, alice.id)).status_code == 400


def test_booking_unknown_service_returns_404(reservations_desktop, alice):
    assert reservations_desktop.post("/postreservation", json=booking(999, alice.id)).status_code == 404


def test_booking_active_service_returns_201(reservations_desktop, alice):
    assert reservations_desktop.post("/postreservation", json=booking(1, alice.id)).status_code == 201


def test_existing_reservation_of_deactivated_service_can_still_be_cancelled(desktop, reservations_desktop):
    desktop.patch("/services/1/deactivate")
    current = reservations_desktop.get("/getreservations/1").json()

    response = reservations_desktop.put("/putreservation/1", json={**current, "status": "CANCELLED"})

    assert response.status_code == 200
    assert response.json()["status"] == "CANCELLED"


def test_moving_reservation_to_inactive_service_returns_400(reservations_desktop):
    current = reservations_desktop.get("/getreservations/1").json()

    response = reservations_desktop.put("/putreservation/1", json={**current, "service_id": 2})

    assert response.status_code == 400

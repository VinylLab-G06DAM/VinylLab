"""Tests for SDD spec 004-reservations (CA-1 .. CA-12)."""

import json

import pytest
from fastapi.testclient import TestClient

import models.reservation as reservation_model
import models.service as service_model
import models.user as user_model
from models.auth import create_access_token
from desktop.reservation_desktop_api import app as desktop_app
from movil.reservation_movil_api import app as movil_app
from tests.conftest import PASSWORD

FRIDAY = "2026-12-04"
SATURDAY = "2026-12-05"
SUNDAY = "2026-12-06"


def row(id, client_id, service_id, day, start, end, status):
    return {"id": id, "client_id": client_id, "service_id": service_id, "reservation_date": day,
            "starts_at": start, "ends_at": end, "status": status, "notes": None}


@pytest.fixture(autouse=True)
def data_files(tmp_path, monkeypatch, users_db):
    """Temp services/reservations JSON (users come from conftest); ddbb/ must stay untouched."""
    real = [service_model.SERVICE_DDBB_PATH, reservation_model.RESERVATIONS_PATH]
    before = [p.read_bytes() if p.exists() else None for p in real]

    for name in ("Alice", "Bob"):
        user_model.create_user_record(name=name, email=f"{name.lower()}@example.com", password=PASSWORD)

    services = tmp_path / "services_ddbb.json"
    services.write_text(json.dumps({"services": [
        {"id": 1, "name": "Limpieza", "price": 15, "duration_minutes": 60, "is_active": True},
        {"id": 2, "name": "Revisión", "price": 35, "duration_minutes": 90, "is_active": True},
        {"id": 3, "name": "Digitalización", "price": 10, "duration_minutes": 30, "is_active": False},
    ]}), encoding="utf-8")
    reservations = tmp_path / "reservations_ddbb.json"
    reservations.write_text(json.dumps({"reservations": [
        row(1, 1, 1, FRIDAY, "10:00:00", "11:00:00", "CONFIRMED"),
        row(2, 2, 2, FRIDAY, "11:30:00", "13:00:00", "PENDING"),
        row(3, 2, 1, FRIDAY, "16:00:00", "17:00:00", "CANCELLED"),
        row(4, 1, 1, "2026-11-20", "10:00:00", "11:00:00", "COMPLETED"),
        row(5, 1, 3, SATURDAY, "10:00:00", "10:30:00", "PENDING"),
    ]}), encoding="utf-8")
    monkeypatch.setattr(service_model, "SERVICE_DDBB_PATH", services)
    monkeypatch.setattr(reservation_model, "RESERVATIONS_PATH", reservations)

    yield reservations

    after = [p.read_bytes() if p.exists() else None for p in real]
    assert after == before, "Tests must not modify ddbb/"


@pytest.fixture
def desktop(admin_headers):
    return TestClient(desktop_app, headers=admin_headers)


@pytest.fixture
def movil():
    client = TestClient(movil_app)
    client.headers["Authorization"] = f"Bearer {create_access_token(user_model.get_user_or_404(1))}"
    return client


def booking(start="14:00:00", end="15:00:00", day=FRIDAY, client_id=1, service_id=1, **extra):
    return {"client_id": client_id, "service_id": service_id, "reservation_date": day,
            "starts_at": start, "ends_at": end, **extra}


def ids(response):
    return [r["id"] for r in response.json()]


# --- CA-1: create ---------------------------------------------------------

def test_create_valid_reservation_returns_201_pending(desktop, data_files):
    response = desktop.post("/postreservation", json=booking())

    assert response.status_code == 201
    assert response.json()["id"] == 6
    assert response.json()["status"] == "PENDING"
    stored = json.loads(data_files.read_text(encoding="utf-8"))["reservations"]
    assert stored[-1]["id"] == 6


def test_mobile_booking_is_always_pending(movil):
    response = movil.post("/postreservation", json=booking(status="CONFIRMED"))

    assert response.status_code == 201
    assert response.json()["status"] == "PENDING"


def test_unknown_status_returns_422(desktop):
    assert desktop.post("/postreservation", json=booking(status="DONE")).status_code == 422


# --- CA-2: invalid time range ---------------------------------------------

@pytest.mark.parametrize("start, end", [("15:00:00", "14:00:00"), ("14:00:00", "14:00:00")])
def test_end_not_after_start_returns_400(desktop, start, end):
    assert desktop.post("/postreservation", json=booking(start, end)).status_code == 400


# --- CA-3 / CA-12: overlaps -----------------------------------------------

def test_overlap_with_active_reservation_returns_409(desktop):
    assert desktop.post("/postreservation", json=booking("10:30:00", "11:30:00")).status_code == 409


def test_overlap_with_other_service_returns_409(desktop):
    # Reservation 2 is service 2; the studio is shared (RN-6).
    assert desktop.post("/postreservation", json=booking("12:00:00", "13:00:00")).status_code == 409


def test_adjacent_reservation_is_allowed(desktop):
    assert desktop.post("/postreservation", json=booking("13:00:00", "14:00:00")).status_code == 201


# --- CA-4: cancelled slot is free -----------------------------------------

def test_slot_of_cancelled_reservation_is_available(desktop):
    assert desktop.post("/postreservation", json=booking("16:00:00", "17:00:00")).status_code == 201


# --- CA-5: filters --------------------------------------------------------

@pytest.mark.parametrize("query, expected", [
    ("", [1, 2, 3, 4, 5]),
    (f"?date={FRIDAY}", [1, 2, 3]),
    ("?client_id=1", [1, 4, 5]),
    (f"?date={FRIDAY}&client_id=2", [2, 3]),
    ("?date=2026-12-24", []),
])
def test_desktop_filters_by_date_and_client(desktop, query, expected):
    response = desktop.get(f"/getreservations{query}")

    assert response.status_code == 200
    assert ids(response) == expected


def test_mobile_lists_only_own_reservations(movil):
    movil.headers["Authorization"] = f"Bearer {create_access_token(user_model.get_user_or_404(2))}"
    assert ids(movil.get("/getreservations?client_id=2")) == [2, 3]


def test_mobile_cannot_access_another_clients_reservations(movil):
    assert movil.get("/getreservations?client_id=2").status_code == 403
    assert movil.post("/postreservation", json=booking(client_id=2)).status_code == 403
    other = row(2, 2, 2, FRIDAY, "11:30:00", "13:00:00", "CANCELLED")
    assert movil.put("/putreservation/2", json={**other, "client_id": 1}).status_code == 403
    assert movil.get("/getreservations?client_id=1", headers={"Authorization": "Bearer invalid"}).status_code == 401


def test_mobile_can_only_cancel_own_reservation(movil):
    current = row(1, 1, 1, FRIDAY, "10:00:00", "11:00:00", "CONFIRMED")
    assert movil.put("/putreservation/1", json={**current, "notes": "changed"}).status_code == 400
    result = movil.put("/putreservation/1", json={**current, "status": "CANCELLED"})
    assert result.status_code == 200
    assert result.json()["status"] == "CANCELLED"


# --- CA-6: update without self-conflict -----------------------------------

def test_update_same_slot_does_not_conflict_with_itself(desktop):
    current = desktop.get("/getreservations/1").json()

    response = desktop.put("/putreservation/1", json={**current, "notes": "Traer 3 discos"})

    assert response.status_code == 200
    assert response.json()["notes"] == "Traer 3 discos"


# --- CA-7: unknown id -----------------------------------------------------

def test_unknown_reservation_returns_404(desktop, movil):
    assert desktop.get("/getreservations/999").status_code == 404
    assert desktop.put("/putreservation/999", json=booking()).status_code == 404
    assert desktop.delete("/deletereservation/999").status_code == 404
    assert movil.put("/putreservation/999", json=booking()).status_code == 404


def test_delete_existing_reservation(desktop):
    assert desktop.delete("/deletereservation/1").status_code == 200
    assert desktop.get("/getreservations/1").status_code == 404


# --- CA-8: client / service ----------------------------------------------

@pytest.mark.parametrize("payload, code", [
    (booking(client_id=999), 404),
    (booking(service_id=999), 404),
    (booking("14:00:00", "14:30:00", service_id=3), 400),
])
def test_unknown_client_or_service_or_inactive_service(desktop, payload, code):
    assert desktop.post("/postreservation", json=payload).status_code == code


def test_reservation_of_deleted_client_can_still_be_cancelled(desktop):
    user_model.delete_user_record(2)
    current = desktop.get("/getreservations/2").json()

    response = desktop.put("/putreservation/2", json={**current, "status": "CANCELLED"})

    assert response.status_code == 200


# --- CA-9: duration must match the service ---------------------------------

@pytest.mark.parametrize("start, end", [("14:00:00", "14:30:00"), ("14:00:00", "15:30:00")])
def test_duration_different_from_service_returns_400(desktop, start, end):
    assert desktop.post("/postreservation", json=booking(start, end)).status_code == 400


def test_duration_of_other_service_is_used(desktop):
    assert desktop.post("/postreservation", json=booking("14:00:00", "15:30:00", service_id=2)).status_code == 201


# --- CA-10: opening days and hours ----------------------------------------

@pytest.mark.parametrize("payload", [
    booking(day=SUNDAY),
    booking("09:00:00", "10:00:00"),
    booking("19:30:00", "20:30:00"),
])
def test_closed_day_or_out_of_hours_returns_400(desktop, payload):
    assert desktop.post("/postreservation", json=payload).status_code == 400


def test_opening_and_closing_limits_are_allowed(desktop):
    assert desktop.post("/postreservation", json=booking("19:00:00", "20:00:00")).status_code == 201
    assert desktop.post("/postreservation", json=booking("10:00:00", "11:00:00", day="2026-12-07")).status_code == 201


# --- CA-11: past dates ----------------------------------------------------

@pytest.mark.parametrize("payload", [
    booking(day="2026-11-30"),
    booking("10:00:00", "11:00:00", day="2026-12-01"),  # today, before frozen 'now' (12:00)
])
def test_booking_in_the_past_returns_400(desktop, payload):
    assert desktop.post("/postreservation", json=payload).status_code == 400


def test_moving_reservation_to_the_past_returns_400(desktop):
    current = desktop.get("/getreservations/1").json()

    response = desktop.put("/putreservation/1", json={**current, "reservation_date": "2026-11-27"})

    assert response.status_code == 400


def test_changing_only_status_of_past_reservation_is_allowed(desktop):
    current = desktop.get("/getreservations/4").json()

    response = desktop.put("/putreservation/4", json={**current, "status": "CANCELLED", "notes": "Anulada"})

    assert response.status_code == 200

"""Tests for SDD spec 002-vinyl-catalog (CA-1 .. CA-9)."""

import json
from datetime import date

import pytest
from fastapi.testclient import TestClient

import models.vinyl as vinyl_model
from desktop.vinyl_desktop_api import app as desktop_app
from movil.vinyl_movil_api import app as movil_app

VALID = {"name": "Blue Train", "author": "John Coltrane", "price": 25.5}


@pytest.fixture(autouse=True)
def vinyls_db(tmp_path, monkeypatch):
    """Redirect the vinyls JSON DB to a temp file and make sure ddbb/ is never touched."""
    real_path = vinyl_model.VINYL_DDBB_PATH
    real_before = real_path.read_bytes() if real_path.exists() else None

    temp_path = tmp_path / "vinyls_ddbb.json"
    temp_path.write_text(json.dumps({"vinyls": [
        {"id": 1, "name": "Kind of Blue", "author": "Miles Davis", "price": 29.99, "is_active": True, "stock": 5},
        {"id": 2, "name": "Thriller", "author": "Michael Jackson", "price": 27.0, "is_active": False},
        {"id": 3, "name": "Abbey Road", "author": "The Beatles", "price": 34.5, "is_active": True, "stock": 0},
    ]}), encoding="utf-8")
    monkeypatch.setattr(vinyl_model, "VINYL_DDBB_PATH", temp_path)

    yield temp_path

    real_after = real_path.read_bytes() if real_path.exists() else None
    assert real_after == real_before, "Tests must not modify ddbb/vinyls_ddbb.json"


@pytest.fixture
def movil():
    return TestClient(movil_app)


@pytest.fixture
def desktop(admin_headers):
    return TestClient(desktop_app, headers=admin_headers)


def ids(response):
    return [v["id"] for v in response.json()]


# --- CA-1: mobile list only active ----------------------------------------

def test_mobile_list_returns_only_active_vinyls(movil, desktop):
    response = movil.get("/vinyls")

    assert response.status_code == 200
    assert ids(response) == [1, 3]
    assert ids(desktop.get("/vinyls")) == [1, 2, 3]


# --- CA-2: detail ---------------------------------------------------------

def test_detail_of_existing_vinyl_returns_200(movil, desktop):
    assert movil.get("/vinyls/1").json()["name"] == "Kind of Blue"
    assert desktop.get("/vinyls/2").status_code == 200


def test_detail_of_unknown_vinyl_returns_404(movil, desktop):
    assert movil.get("/vinyls/999").status_code == 404
    assert desktop.get("/vinyls/999").status_code == 404


def test_mobile_detail_of_inactive_vinyl_returns_404(movil):
    assert movil.get("/vinyls/2").status_code == 404


# --- CA-3: create ---------------------------------------------------------

def test_create_vinyl_assigns_next_id_and_persists(desktop, vinyls_db):
    response = desktop.post("/vinyls", json={**VALID, "id": 99})

    assert response.status_code == 201
    assert response.json()["id"] == 4
    stored = json.loads(vinyls_db.read_text(encoding="utf-8"))["vinyls"]
    assert stored[-1]["id"] == 4
    assert stored[-1]["name"] == "Blue Train"


def test_create_vinyl_in_empty_db_starts_at_id_1(desktop, vinyls_db):
    vinyls_db.unlink()

    assert desktop.get("/vinyls").json() == []
    assert desktop.post("/vinyls", json=VALID).json()["id"] == 1


# --- CA-4: validation -----------------------------------------------------

@pytest.mark.parametrize("payload", [
    {**VALID, "price": -1},
    {**VALID, "name": ""},
    {**VALID, "author": "   "},
    {"name": "No author", "price": 10},
])
def test_invalid_price_or_empty_fields_return_422(desktop, payload):
    assert desktop.post("/vinyls", json=payload).status_code == 422
    assert desktop.put("/vinyls/1", json=payload).status_code == 422


# --- CA-5: unknown id on update/delete ------------------------------------

def test_update_or_delete_unknown_vinyl_returns_404(desktop):
    assert desktop.put("/vinyls/999", json=VALID).status_code == 404
    assert desktop.delete("/vinyls/999").status_code == 404


def test_update_and_delete_existing_vinyl(desktop):
    updated = desktop.put("/vinyls/1", json={**VALID, "stock": 7})
    assert updated.status_code == 200
    assert (updated.json()["id"], updated.json()["name"], updated.json()["stock"]) == (1, "Blue Train", 7)

    deleted = desktop.delete("/vinyls/1")
    assert deleted.status_code == 200
    assert deleted.json()["vinyl"]["id"] == 1
    assert desktop.get("/vinyls/1").status_code == 404


# --- CA-6: deactivate -----------------------------------------------------

def test_deactivated_vinyl_disappears_from_mobile_list(movil, desktop):
    response = desktop.put("/vinyls/1", json={"name": "Kind of Blue", "author": "Miles Davis",
                                              "price": 29.99, "is_active": False})

    assert response.status_code == 200
    assert 1 not in ids(movil.get("/vinyls"))
    assert movil.get("/vinyls/1").status_code == 404
    assert 1 in ids(desktop.get("/vinyls"))


# --- CA-7: RF-5 defaults --------------------------------------------------

def test_optional_fields_have_defaults(desktop):
    body = desktop.post("/vinyls", json=VALID).json()

    assert body["stock"] == 0
    assert body["is_active"] is True
    assert body["rental_days"] == 7
    assert body["rental_available"] is True
    for field in ("genre", "release_year", "cover_url", "description", "label", "rental_price"):
        assert body[field] is None


def test_legacy_records_without_optional_fields_are_readable(movil):
    body = movil.get("/vinyls/1").json()

    assert body["genre"] is None
    assert body["stock"] == 5


# --- CA-8: RF-5 validation ------------------------------------------------

@pytest.mark.parametrize("extra", [
    {"stock": -1},
    {"release_year": 1947},
    {"release_year": date.today().year + 1},
    {"cover_url": "ftp://example.com/cover.jpg"},
    {"genre": "x" * 101},
    {"label": "x" * 101},
    {"description": "x" * 2001},
    {"rental_price": -1},
    {"rental_days": 0},
])
def test_invalid_optional_fields_return_422(desktop, extra):
    assert desktop.post("/vinyls", json={**VALID, **extra}).status_code == 422


def test_full_valid_payload_is_accepted(desktop):
    payload = {**VALID, "genre": "Jazz", "release_year": date.today().year,
               "cover_url": "https://example.com/c.jpg", "stock": 2,
               "description": "Hard bop", "label": "Blue Note"}

    response = desktop.post("/vinyls", json=payload)

    assert response.status_code == 201
    assert response.json() == {
        **payload, "id": 4, "is_active": True,
        "rental_price": None, "rental_days": 7, "rental_available": True,
    }


# --- CA-9: stock 0 still visible on mobile --------------------------------

def test_active_vinyl_with_zero_stock_is_listed_on_mobile(movil):
    listed = {v["id"]: v for v in movil.get("/vinyls").json()}

    assert listed[3]["stock"] == 0

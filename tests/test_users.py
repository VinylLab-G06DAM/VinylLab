"""Tests for SDD spec 001-users-clients (CA-1 .. CA-8)."""

import json
from datetime import datetime, timedelta, timezone

import jwt
import models.user as user_model
import pytest
from fastapi.testclient import TestClient
from models.auth import create_access_token, password_version
from movil.user_movil_api import app
from tests.conftest import PASSWORD

SECRET_KEYS = {"password", "password_hash"}


def assert_no_secrets(payload):
    """CA-8: no response may expose a password or its hash, at any nesting level."""
    if isinstance(payload, dict):
        assert not SECRET_KEYS & payload.keys(), payload
        for value in payload.values():
            assert_no_secrets(value)
    elif isinstance(payload, list):
        for item in payload:
            assert_no_secrets(item)


# --- CA-1 / CA-8: registration --------------------------------------------

def test_register_returns_201_with_public_user(movil, users_db):
    response = movil.post(
        "/users/register",
        json={"name": " Carol ", "email": "Carol@Example.com", "password": PASSWORD, "phone": "600000000"},
    )

    assert response.status_code == 201
    body = response.json()
    assert_no_secrets(body)
    assert body == {
        "id": 1,
        "name": "Carol",
        "email": "carol@example.com",
        "phone": "600000000",
        "avatar": None,
        "is_active": True,
    }
    stored = json.loads(users_db.read_text(encoding="utf-8"))["users"][0]
    assert stored["password_hash"] != PASSWORD


# --- CA-2: duplicated email -----------------------------------------------

def test_register_duplicate_email_returns_409(movil, alice):
    response = movil.post(
        "/users/register",
        json={"name": "Other", "email": "ALICE@example.com", "password": PASSWORD},
    )

    assert response.status_code == 409


# --- CA-3: login ----------------------------------------------------------

def test_login_with_valid_credentials_returns_200(movil, alice):
    response = movil.post("/users/login", json={"email": "alice@example.com", "password": PASSWORD})

    assert response.status_code == 200
    assert_no_secrets(response.json())
    assert response.json()["user"]["id"] == alice.id
    assert response.json()["token_type"] == "bearer"
    assert response.json()["expires_in"] == 3600
    assert response.json()["access_token"]


def test_profile_requires_valid_live_user_token(movil, alice):
    endpoint = f"/users/{alice.id}"
    assert movil.get(endpoint).status_code == 401
    assert movil.get(endpoint, headers={"Authorization": "Bearer invalid"}).status_code == 401
    now = datetime.now(timezone.utc)
    expired = jwt.encode(
        {"sub": str(alice.id), "role": "client",
         "ver": password_version(alice, "test-only-signing-key-not-for-production"), "iat": now - timedelta(hours=2),
         "exp": now - timedelta(hours=1)},
        "test-only-signing-key-not-for-production",
        algorithm="HS256",
    )
    assert movil.get(endpoint, headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    for path, body in [(endpoint, {"name": "Changed"}),
                       (endpoint + "/password", {"current_password": PASSWORD, "new_password": "newpass"})]:
        assert movil.put(path, json=body).status_code == 401
        assert movil.put(path, headers={"Authorization": "Bearer invalid"}, json=body).status_code == 401
        assert movil.put(path, headers={"Authorization": f"Bearer {expired}"}, json=body).status_code == 401
    token = create_access_token(alice)
    user_model.update_user_record(alice.id, {"is_active": False})
    assert movil.get(endpoint, headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_profile_rejects_another_clients_token(movil, alice, bob):
    token = create_access_token(bob)
    for method, suffix, payload in [
        ("get", "", None),
        ("put", "", {"name": "Changed"}),
        ("put", "/password", {"current_password": PASSWORD, "new_password": "newpass"}),
    ]:
        response = movil.request(
            method, f"/users/{alice.id}{suffix}", headers={"Authorization": f"Bearer {token}"}, json=payload
        )
        assert response.status_code == 403


def test_token_cannot_be_reused_after_password_change_or_id_reuse(movil, alice):
    token = create_access_token(alice)
    headers = {"Authorization": f"Bearer {token}"}
    user_model.update_user_record(alice.id, {"password_hash": user_model.hash_password("different")})
    assert movil.get(f"/users/{alice.id}", headers=headers).status_code == 401
    renewed_token = create_access_token(user_model.get_user_or_404(alice.id))
    user_model.delete_user_record(alice.id)
    replacement = user_model.create_user_record(name="New", email="new@example.com", password=PASSWORD)
    assert replacement.id == alice.id
    assert movil.get(f"/users/{replacement.id}", headers={"Authorization": f"Bearer {renewed_token}"}).status_code == 401


def test_users_api_requires_configured_signing_secret(monkeypatch):
    monkeypatch.delenv("VINYLLAB_JWT_SECRET")
    with pytest.raises(RuntimeError, match="VINYLLAB_JWT_SECRET"):
        with TestClient(app):
            pass


def test_login_with_wrong_password_returns_401(movil, alice):
    response = movil.post("/users/login", json={"email": "alice@example.com", "password": "wrong"})

    assert response.status_code == 401


def test_login_with_unknown_email_returns_401(movil):
    response = movil.post("/users/login", json={"email": "nobody@example.com", "password": PASSWORD})

    assert response.status_code == 401


def test_login_inactive_user_returns_401(movil, alice):
    user_model.update_user_record(alice.id, {"is_active": False})

    response = movil.post("/users/login", json={"email": "alice@example.com", "password": PASSWORD})

    assert response.status_code == 401


# --- CA-4: unknown user ---------------------------------------------------

def test_get_existing_user_returns_200(authenticated_movil, alice):
    movil = authenticated_movil
    response = movil.get(f"/users/{alice.id}")

    assert response.status_code == 200
    assert_no_secrets(response.json())
    assert response.json()["email"] == "alice@example.com"


def test_access_to_another_user_is_forbidden(authenticated_movil):
    movil = authenticated_movil
    assert movil.get("/users/999").status_code == 403
    assert movil.put("/users/999", json={"name": "X"}).status_code == 403
    assert movil.put(
        "/users/999/password", json={"current_password": PASSWORD, "new_password": "newpass"}
    ).status_code == 403


# --- CA-5: profile update -------------------------------------------------

def test_update_profile_with_other_users_email_returns_409(authenticated_movil, alice, bob):
    movil = authenticated_movil
    response = movil.put(f"/users/{alice.id}", json={"email": "BOB@example.com"})

    assert response.status_code == 409
    assert user_model.find_user_by_id(alice.id).email == "alice@example.com"


def test_update_profile_returns_200(authenticated_movil, alice):
    movil = authenticated_movil
    response = movil.put(f"/users/{alice.id}", json={"name": "Alice B", "avatar": "a.png"})

    assert response.status_code == 200
    assert_no_secrets(response.json())
    assert response.json()["name"] == "Alice B"
    assert response.json()["avatar"] == "a.png"


# --- CA-6: password change ------------------------------------------------

def test_change_password_with_wrong_current_returns_401(authenticated_movil, alice):
    movil = authenticated_movil
    response = movil.put(
        f"/users/{alice.id}/password", json={"current_password": "wrong", "new_password": "newpass"}
    )

    assert response.status_code == 401
    login = movil.post("/users/login", json={"email": "alice@example.com", "password": PASSWORD})
    assert login.status_code == 200


def test_change_password_with_correct_current_allows_new_login(authenticated_movil, alice):
    movil = authenticated_movil
    response = movil.put(
        f"/users/{alice.id}/password", json={"current_password": PASSWORD, "new_password": "newpass"}
    )

    assert response.status_code == 200
    assert_no_secrets(response.json())
    old = movil.post("/users/login", json={"email": "alice@example.com", "password": PASSWORD})
    new = movil.post("/users/login", json={"email": "alice@example.com", "password": "newpass"})
    assert old.status_code == 401
    assert new.status_code == 200


# --- CA-7 / CA-8: desktop client CRUD -------------------------------------

def test_desktop_client_crud(desktop, alice):
    listed = desktop.get("/clients")
    assert listed.status_code == 200
    assert_no_secrets(listed.json())
    assert [c["id"] for c in listed.json()] == [alice.id]

    created = desktop.post("/clients", json={"name": "Dave", "email": "dave@example.com", "phone": "611111111"})
    assert created.status_code == 201
    assert_no_secrets(created.json())
    dave_id = created.json()["id"]

    fetched = desktop.get(f"/clients/{dave_id}")
    assert fetched.status_code == 200
    assert fetched.json()["email"] == "dave@example.com"

    updated = desktop.put(f"/clients/{dave_id}", json={"name": "David", "is_active": False})
    assert updated.status_code == 200
    assert updated.json()["name"] == "David"
    assert updated.json()["is_active"] is False

    deleted = desktop.delete(f"/clients/{dave_id}")
    assert deleted.status_code == 200
    assert_no_secrets(deleted.json())
    assert desktop.get(f"/clients/{dave_id}").status_code == 404


def test_desktop_create_client_with_duplicate_email_returns_409(desktop, alice):
    response = desktop.post("/clients", json={"name": "Copy", "email": "alice@example.com"})

    assert response.status_code == 409


def test_desktop_unknown_client_returns_404(desktop):
    assert desktop.get("/clients/999").status_code == 404
    assert desktop.put("/clients/999", json={"name": "X"}).status_code == 404
    assert desktop.delete("/clients/999").status_code == 404

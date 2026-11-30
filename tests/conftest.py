from datetime import datetime
import json

import pytest
from fastapi.testclient import TestClient

import models.reservation as reservation_model
import models.user as user_model
from models.admin_auth import create_admin_token, hash_admin_password, read_admin
from desktop.client_desktop_api import app as desktop_app
from movil.user_movil_api import app as movil_app

PASSWORD = "secret123"
FROZEN_NOW = datetime(2026, 12, 1, 12, 0)  # Tuesday


@pytest.fixture(autouse=True)
def frozen_now(monkeypatch):
    """Deterministic 'now' for RN-7 (no bookings in the past)."""
    monkeypatch.setattr(reservation_model, "now", lambda: FROZEN_NOW)
    return FROZEN_NOW


@pytest.fixture(autouse=True)
def jwt_secret(monkeypatch):
    monkeypatch.setenv("VINYLLAB_JWT_SECRET", "test-only-signing-key-not-for-production")


@pytest.fixture(scope="session")
def admin_hash():
    return hash_admin_password("test-only-admin-password")


@pytest.fixture(autouse=True)
def admin_credentials(tmp_path, monkeypatch, admin_hash):
    path = tmp_path / "admin.json"
    path.write_text(json.dumps({"username": "test-admin", "password_hash": admin_hash}), encoding="utf-8")
    monkeypatch.setenv("VINYLLAB_ADMIN_FILE", str(path))
    return path


@pytest.fixture
def admin_headers():
    return {"Authorization": f"Bearer {create_admin_token(read_admin())}"}


@pytest.fixture(autouse=True)
def users_db(tmp_path, monkeypatch):
    """Redirect the users JSON DB to a temp file and make sure ddbb/ is never touched."""
    real_path = user_model.USERS_DDBB_PATH
    real_before = real_path.read_bytes() if real_path.exists() else None

    temp_path = tmp_path / "users_ddbb.json"
    temp_path.write_text('{"users": []}', encoding="utf-8")
    monkeypatch.setattr(user_model, "USERS_DDBB_PATH", temp_path)

    yield temp_path

    real_after = real_path.read_bytes() if real_path.exists() else None
    assert real_after == real_before, "Tests must not modify ddbb/users_ddbb.json"


@pytest.fixture
def alice():
    return user_model.create_user_record(name="Alice", email="alice@example.com", password=PASSWORD)


@pytest.fixture
def bob():
    return user_model.create_user_record(name="Bob", email="bob@example.com", password=PASSWORD)


@pytest.fixture
def movil():
    return TestClient(movil_app)


@pytest.fixture
def authenticated_movil(movil, alice):
    from models.auth import create_access_token
    movil.headers["Authorization"] = f"Bearer {create_access_token(alice)}"
    return movil


@pytest.fixture
def desktop(admin_headers):
    return TestClient(desktop_app, headers=admin_headers)

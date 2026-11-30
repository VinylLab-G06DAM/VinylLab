import json
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient

from desktop.client_desktop_api import app as clients_app
from desktop.reservation_desktop_api import app as reservations_app
from desktop.service_desktop_api import app as services_app
from desktop.vinyl_desktop_api import app as vinyls_app
import models.reservation as reservation_model
import models.service as service_model
import models.vinyl as vinyl_model
from models.admin_auth import admin_version, main, read_admin
from models.auth import create_access_token


@pytest.fixture(autouse=True)
def isolated_catalogs(tmp_path, monkeypatch):
    for model, variable, key in [
        (vinyl_model, "VINYL_DDBB_PATH", "vinyls"),
        (service_model, "SERVICE_DDBB_PATH", "services"),
        (reservation_model, "RESERVATIONS_PATH", "reservations"),
    ]:
        path = tmp_path / f"{key}.json"
        path.write_text(json.dumps({key: []}), encoding="utf-8")
        monkeypatch.setattr(model, variable, path)


@pytest.mark.parametrize(
    "app,method,path",
    [
        (clients_app, "get", "/clients"),
        (clients_app, "get", "/clients/1"),
        (clients_app, "post", "/clients"),
        (clients_app, "put", "/clients/1"),
        (clients_app, "delete", "/clients/1"),
        (vinyls_app, "get", "/vinyls"),
        (vinyls_app, "get", "/vinyls/1"),
        (vinyls_app, "post", "/vinyls"),
        (vinyls_app, "put", "/vinyls/1"),
        (vinyls_app, "delete", "/vinyls/1"),
        (services_app, "get", "/services"),
        (services_app, "get", "/services/1"),
        (services_app, "post", "/services"),
        (services_app, "put", "/services/1"),
        (services_app, "patch", "/services/1/deactivate"),
        (services_app, "delete", "/services/1"),
        (reservations_app, "get", "/getreservations"),
        (reservations_app, "get", "/getreservations/1"),
        (reservations_app, "post", "/postreservation"),
        (reservations_app, "put", "/putreservation/1"),
        (reservations_app, "delete", "/deletereservation/1"),
    ],
)
def test_desktop_routes_require_admin(app, method, path, alice):
    client = TestClient(app)
    assert client.request(method, path).status_code == 401
    assert client.request(method, path, headers={"Authorization": "Bearer invalid"}).status_code == 401
    token = create_access_token(alice)
    assert client.request(method, path, headers={"Authorization": f"Bearer {token}"}).status_code == 401


@pytest.mark.parametrize("app,path", [
    (clients_app, "/clients"), (vinyls_app, "/vinyls"),
    (services_app, "/services"), (reservations_app, "/getreservations"),
])
def test_admin_login_token_works_across_apps(app, path):
    client = TestClient(app)
    assert client.post("/admin/login", json={"username": "test-admin", "password": "wrong"}).status_code == 401
    response = client.post("/admin/login", json={"username": "test-admin", "password": "test-only-admin-password"})
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    token = response.json()["access_token"]
    assert client.get(path, headers={"Authorization": f"Bearer {token}"}).status_code == 200


def test_expired_and_rotated_admin_tokens_are_rejected(admin_credentials, admin_headers):
    client = TestClient(clients_app)
    admin = read_admin()
    key = "test-only-signing-key-not-for-production"
    now = datetime.now(timezone.utc)
    expired = jwt.encode(
        {"sub": admin.username, "role": "admin", "ver": admin_version(admin, key),
         "iat": now - timedelta(hours=2), "exp": now - timedelta(hours=1)},
        key, algorithm="HS256",
    )
    assert client.get("/clients", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    admin_credentials.write_text(
        json.dumps({"username": "different", "password_hash": admin.password_hash}), encoding="utf-8"
    )
    assert client.get("/clients", headers=admin_headers).status_code == 401


def test_desktop_startup_fails_without_admin_configuration(monkeypatch):
    monkeypatch.delenv("VINYLLAB_ADMIN_FILE")
    with pytest.raises(RuntimeError, match="VINYLLAB_ADMIN_FILE"):
        with TestClient(clients_app):
            pass


def test_bootstrap_does_not_overwrite_existing_credentials(tmp_path, monkeypatch):
    path = tmp_path / "new-admin.json"
    monkeypatch.setenv("VINYLLAB_ADMIN_FILE", str(path))
    monkeypatch.setattr("builtins.input", lambda _: "operator")
    monkeypatch.setattr("getpass.getpass", lambda _: "test-only-admin-password")
    main()
    before = path.read_text(encoding="utf-8")
    assert "test-only-admin-password" not in before
    assert read_admin().username == "operator"
    with pytest.raises(FileExistsError):
        main()
    assert path.read_text(encoding="utf-8") == before


@pytest.mark.parametrize("app", [clients_app, vinyls_app, services_app, reservations_app])
def test_desktop_health_is_also_protected(app):
    assert TestClient(app).get("/").status_code == 401

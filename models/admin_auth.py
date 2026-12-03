import getpass
import hashlib
import hmac
import json
import os
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, AsyncGenerator

import jwt
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

from models.auth import TOKEN_LIFETIME_SECONDS, bearer, signing_key


class AdminCredentials(BaseModel):
    username: str = Field(min_length=1, max_length=128)
    password_hash: str


class AdminLogin(BaseModel):
    username: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=256)


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = TOKEN_LIFETIME_SECONDS


def admin_file() -> Path:
    value = os.environ.get("VINYLLAB_ADMIN_FILE")
    if not value:
        raise RuntimeError("VINYLLAB_ADMIN_FILE must point to an administrator credential file")
    path = Path(value)
    if not path.is_absolute():
        raise RuntimeError("VINYLLAB_ADMIN_FILE must be an absolute path")
    path = path.resolve()
    if path.is_relative_to(Path(__file__).resolve().parents[1]):
        raise RuntimeError("VINYLLAB_ADMIN_FILE must be outside the project directory")
    return path


def hash_admin_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def read_admin() -> AdminCredentials:
    data = AdminCredentials.model_validate_json(admin_file().read_text(encoding="utf-8"))
    parts = data.password_hash.split("$")
    if len(parts) != 3 or parts[0] != "scrypt":
        raise RuntimeError("Invalid administrator password hash")
    try:
        salt, digest = bytes.fromhex(parts[1]), bytes.fromhex(parts[2])
    except ValueError as exc:
        raise RuntimeError("Invalid administrator password hash") from exc
    if len(salt) != 16 or len(digest) != 64:
        raise RuntimeError("Invalid administrator password hash")
    return data


def admin_version(admin: AdminCredentials, key: str) -> str:
    value = f"{admin.username}\0{admin.password_hash}".encode("utf-8")
    return hmac.new(key.encode("utf-8"), value, hashlib.sha256).hexdigest()


def create_admin_token(admin: AdminCredentials) -> str:
    now = datetime.now(timezone.utc)
    key = signing_key()
    return jwt.encode(
        {"sub": admin.username, "role": "admin", "ver": admin_version(admin, key),
         "iat": now, "exp": now + timedelta(seconds=TOKEN_LIFETIME_SECONDS)},
        key,
        algorithm="HS256",
    )


def authenticate_admin(payload: AdminLogin) -> AdminLoginResponse:
    admin = read_admin()
    _, salt, expected = admin.password_hash.split("$")
    actual = hashlib.scrypt(payload.password.encode("utf-8"), salt=bytes.fromhex(salt), n=16384, r=8, p=1)
    username_matches = hmac.compare_digest(payload.username.encode("utf-8"), admin.username.encode("utf-8"))
    password_matches = hmac.compare_digest(actual, bytes.fromhex(expected))
    if not (username_matches and password_matches):
        raise HTTPException(status_code=401, detail="Invalid administrator credentials")
    return AdminLoginResponse(access_token=create_admin_token(admin))


def require_admin(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]) -> None:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired administrator authentication",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    key = signing_key()
    try:
        claims = jwt.decode(
            credentials.credentials, key, algorithms=["HS256"],
            options={"require": ["sub", "role", "ver", "iat", "exp"]},
        )
    except jwt.InvalidTokenError:
        raise unauthorized
    if claims["role"] != "admin" or not isinstance(claims["ver"], str):
        raise unauthorized
    admin = read_admin()
    if claims["sub"] != admin.username or not hmac.compare_digest(claims["ver"], admin_version(admin, key)):
        raise unauthorized


@asynccontextmanager
async def require_admin_configuration(_app: FastAPI) -> AsyncGenerator[None, None]:
    signing_key()
    read_admin()
    yield


def main() -> None:
    path = admin_file()
    username = input("Administrator username: ").strip()
    password = getpass.getpass("Administrator password (at least 12 characters): ")
    if not username or len(username) > 128 or not 12 <= len(password) <= 256:
        raise ValueError("Invalid username or password length")
    if password != getpass.getpass("Confirm password: "):
        raise ValueError("Passwords do not match")
    credential = AdminCredentials(username=username, password_hash=hash_admin_password(password))
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as file:
        json.dump(credential.model_dump(), file)
        file.write("\n")
    print("Administrator credential file created. Restrict its permissions to the server account.")


if __name__ == "__main__":
    main()

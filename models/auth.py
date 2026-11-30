import hashlib
import hmac
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Annotated, AsyncGenerator

import jwt
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from models.user import UserRecord, find_user_by_id

TOKEN_LIFETIME_SECONDS = 3600
bearer = HTTPBearer(auto_error=False)


def signing_key() -> str:
    key = os.environ.get("VINYLLAB_JWT_SECRET")
    if not key or len(key.encode("utf-8")) < 32:
        raise RuntimeError("VINYLLAB_JWT_SECRET must contain at least 32 bytes")
    return key


def create_access_token(user: UserRecord) -> str:
    now = datetime.now(timezone.utc)
    key = signing_key()
    return jwt.encode(
        {"sub": str(user.id), "role": "client", "ver": password_version(user, key), "iat": now,
         "exp": now + timedelta(seconds=TOKEN_LIFETIME_SECONDS)},
        key,
        algorithm="HS256",
    )


def password_version(user: UserRecord, key: str) -> str:
    return hmac.new(key.encode("utf-8"), user.password_hash.encode("utf-8"), hashlib.sha256).hexdigest()


@asynccontextmanager
async def require_auth_configuration(_app: FastAPI) -> AsyncGenerator[None, None]:
    signing_key()
    yield


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> UserRecord:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    try:
        key = signing_key()
        claims = jwt.decode(
            credentials.credentials,
            key,
            algorithms=["HS256"],
            options={"require": ["sub", "role", "ver", "iat", "exp"]},
        )
        if claims["role"] != "client":
            raise unauthorized
        user_id = int(claims["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise unauthorized
    user = find_user_by_id(user_id)
    if user is None or not user.is_active or not isinstance(claims["ver"], str):
        raise unauthorized
    if not hmac.compare_digest(claims["ver"], password_version(user, key)):
        raise unauthorized
    return user


def require_own_user(user_id: int, user: UserRecord) -> None:
    if user.id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")

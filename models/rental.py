import hashlib
import json
from datetime import datetime
from decimal import Decimal
from enum import Enum

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_serializer

from models.database import database_connection
from models.order import _sync_purchase_client, money
from models.user import UserRecord


class RentalStatus(str, Enum):
    RESERVED = "RESERVED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"


class RentalCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    idempotency_key: str = Field(min_length=8, max_length=128, pattern=r"^[A-Za-z0-9._:-]+$")
    vinyl_id: int = Field(gt=0)


class Rental(BaseModel):
    id: int
    client_id: int
    vinyl_id: int
    vinyl_name: str
    price: Decimal
    rental_days: int
    status: RentalStatus
    hold_expires_at: datetime
    stock_restored_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @field_serializer("price", when_used="json")
    def serialize_money(self, value: Decimal) -> float:
        return float(value)


def rental_request_hash(payload: RentalCreate) -> str:
    canonical = json.dumps(payload.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _load_rental(connection, rental_id: int, client_id: int | None = None) -> Rental | None:
    parameters: list[object] = [rental_id]
    where = "id = %s"
    if client_id is not None:
        where += " AND client_id = %s"
        parameters.append(client_id)
    row = connection.execute(f"SELECT * FROM rentals WHERE {where}", parameters).fetchone()
    return Rental.model_validate(dict(row)) if row else None


def expire_rental_holds() -> int:
    """Release expired 48-hour holds once; safe to run repeatedly or concurrently."""
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT id, vinyl_id FROM rentals WHERE status = 'RESERVED' "
            "AND hold_expires_at <= CURRENT_TIMESTAMP ORDER BY vinyl_id, id FOR UPDATE SKIP LOCKED"
        ).fetchall()
        if not rows:
            return 0
        vinyl_ids = sorted({row["vinyl_id"] for row in rows})
        connection.execute("SELECT id FROM vinyls WHERE id = ANY(%s) ORDER BY id FOR UPDATE", (vinyl_ids,)).fetchall()
        for row in rows:
            connection.execute("UPDATE vinyls SET stock = stock + 1 WHERE id = %s", (row["vinyl_id"],))
            connection.execute(
                "UPDATE rentals SET status = 'EXPIRED', stock_restored_at = CURRENT_TIMESTAMP, "
                "updated_at = CURRENT_TIMESTAMP WHERE id = %s AND status = 'RESERVED'",
                (row["id"],),
            )
        return len(rows)


def create_rental(client: UserRecord, payload: RentalCreate) -> tuple[Rental, bool]:
    expire_rental_holds()
    fingerprint = rental_request_hash(payload)
    lock_key = f"rental:{client.id}:{payload.idempotency_key}"
    with database_connection() as connection:
        connection.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (lock_key,))
        existing = connection.execute(
            "SELECT id, request_hash FROM rentals WHERE client_id = %s AND idempotency_key = %s",
            (client.id, payload.idempotency_key),
        ).fetchone()
        if existing:
            if existing["request_hash"] != fingerprint:
                raise HTTPException(status_code=409, detail="Idempotency key already used with another rental")
            return _load_rental(connection, existing["id"]), False

        _sync_purchase_client(connection, client)
        active = connection.execute(
            "SELECT id FROM rentals WHERE client_id = %s AND vinyl_id = %s AND status = 'RESERVED' FOR UPDATE",
            (client.id, payload.vinyl_id),
        ).fetchone()
        if active:
            raise HTTPException(status_code=409, detail="Vinyl already reserved by this client")

        vinyl = connection.execute(
            "SELECT id, name, stock, is_active, rental_available, rental_price, rental_days "
            "FROM vinyls WHERE id = %s FOR UPDATE",
            (payload.vinyl_id,),
        ).fetchone()
        if not vinyl:
            raise HTTPException(status_code=404, detail="Vinyl not found")
        if not vinyl["is_active"] or not vinyl["rental_available"] or vinyl["rental_price"] is None:
            raise HTTPException(status_code=409, detail="Vinyl is not available for rental")
        if vinyl["stock"] < 1:
            raise HTTPException(
                status_code=409,
                detail={"message": "Insufficient stock", "vinyl_id": payload.vinyl_id, "available": 0},
            )

        row = connection.execute(
            "INSERT INTO rentals (client_id, vinyl_id, vinyl_name, price, rental_days, idempotency_key, request_hash) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id",
            (
                client.id, vinyl["id"], vinyl["name"], money(vinyl["rental_price"]), vinyl["rental_days"],
                payload.idempotency_key, fingerprint,
            ),
        ).fetchone()
        updated = connection.execute(
            "UPDATE vinyls SET stock = stock - 1 WHERE id = %s AND stock >= 1", (payload.vinyl_id,)
        )
        if updated.rowcount != 1:
            raise HTTPException(status_code=409, detail="Stock changed while reserving the rental")
        return _load_rental(connection, row["id"]), True


def list_rentals(client_id: int) -> list[Rental]:
    expire_rental_holds()
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT id FROM rentals WHERE client_id = %s ORDER BY created_at DESC, id DESC", (client_id,)
        ).fetchall()
        return [_load_rental(connection, row["id"]) for row in rows]


def get_rental(rental_id: int, client_id: int) -> Rental:
    expire_rental_holds()
    with database_connection() as connection:
        rental = _load_rental(connection, rental_id, client_id)
    if not rental:
        raise HTTPException(status_code=404, detail="Rental not found")
    return rental


def cancel_rental(rental_id: int, client_id: int) -> Rental:
    expire_rental_holds()
    with database_connection() as connection:
        row = connection.execute(
            "SELECT * FROM rentals WHERE id = %s AND client_id = %s FOR UPDATE", (rental_id, client_id)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Rental not found")
        if row["status"] in {RentalStatus.CANCELLED.value, RentalStatus.EXPIRED.value}:
            return Rental.model_validate(dict(row))
        if row["status"] != RentalStatus.RESERVED.value:
            raise HTTPException(status_code=409, detail="Rental cannot be cancelled")
        connection.execute("SELECT id FROM vinyls WHERE id = %s FOR UPDATE", (row["vinyl_id"],)).fetchone()
        connection.execute("UPDATE vinyls SET stock = stock + 1 WHERE id = %s", (row["vinyl_id"],))
        connection.execute(
            "UPDATE rentals SET status = 'CANCELLED', stock_restored_at = CURRENT_TIMESTAMP, "
            "cancelled_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
            (rental_id,),
        )
        return _load_rental(connection, rental_id)

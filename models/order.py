import hashlib
import json
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from enum import Enum

from fastapi import HTTPException
from psycopg.errors import UniqueViolation
from pydantic import BaseModel, ConfigDict, Field, field_serializer, model_validator

from models.database import database_connection
from models.user import UserRecord

MONEY = Decimal("0.01")
NATIONAL_SHIPPING_COST = Decimal("5.00")


class DeliveryMethod(str, Enum):
    PICKUP = "PICKUP"
    SHIPPING = "SHIPPING"


class PaymentMethod(str, Enum):
    IN_STORE = "IN_STORE"
    ONLINE = "ONLINE"


class FulfillmentStatus(str, Enum):
    PENDING = "PENDING"
    PREPARING = "PREPARING"
    READY = "READY"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"


class PaymentStatus(str, Enum):
    PENDING = "PENDING"
    PAID = "PAID"
    REFUND_PENDING = "REFUND_PENDING"
    REFUNDED = "REFUNDED"
    CANCELLED = "CANCELLED"


class OrderItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    vinyl_id: int = Field(gt=0)
    quantity: int = Field(gt=0, le=99)


class ShippingAddress(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    address: str = Field(min_length=1, max_length=240)
    postal_code: str = Field(pattern=r"^[0-9]{5}$")
    city: str = Field(min_length=1, max_length=120)
    province: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=1, max_length=30)
    country: str = Field(default="ES", pattern=r"^ES$")


class OrderCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    idempotency_key: str = Field(min_length=8, max_length=128, pattern=r"^[A-Za-z0-9._:-]+$")
    items: list[OrderItemCreate] = Field(min_length=1, max_length=50)
    delivery_method: DeliveryMethod
    payment_method: PaymentMethod
    shipping_address: ShippingAddress | None = None

    @model_validator(mode="after")
    def validate_order(self) -> "OrderCreate":
        ids = [item.vinyl_id for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("Each vinyl can appear only once; combine its quantity")
        if self.delivery_method == DeliveryMethod.SHIPPING:
            if self.payment_method != PaymentMethod.ONLINE:
                raise ValueError("Shipping orders require online payment")
            if self.shipping_address is None:
                raise ValueError("Shipping address is required for delivery")
        elif self.shipping_address is not None:
            raise ValueError("Pickup orders must not include a shipping address")
        return self


class OrderLine(BaseModel):
    id: int
    vinyl_id: int
    vinyl_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal

    @field_serializer("unit_price", "line_total", when_used="json")
    def serialize_money(self, value: Decimal) -> float:
        return float(value)


class Order(BaseModel):
    id: int
    client_id: int
    idempotency_key: str
    delivery_method: DeliveryMethod
    payment_method: PaymentMethod
    fulfillment_status: FulfillmentStatus
    payment_status: PaymentStatus
    subtotal: Decimal
    shipping_cost: Decimal
    total: Decimal
    shipping_address: ShippingAddress | None
    payment_expires_at: datetime | None
    payment_expired_at: datetime | None
    stripe_payment_intent_id: str | None
    stripe_refund_id: str | None
    paid_at: datetime | None
    refund_requested_at: datetime | None
    refunded_at: datetime | None
    refund_failed_at: datetime | None
    refund_failure_reason: str | None
    stock_restored_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    updated_at: datetime
    lines: list[OrderLine]

    @field_serializer("subtotal", "shipping_cost", "total", when_used="json")
    def serialize_money(self, value: Decimal) -> float:
        return float(value)


class FulfillmentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: FulfillmentStatus


class PaymentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: PaymentStatus


def money(value: Decimal | str | float | int) -> Decimal:
    return Decimal(str(value)).quantize(MONEY, rounding=ROUND_HALF_UP)


def request_hash(payload: OrderCreate) -> str:
    canonical = json.dumps(payload.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _shipping_address(row: dict) -> ShippingAddress | None:
    if row["delivery_method"] != DeliveryMethod.SHIPPING.value:
        return None
    return ShippingAddress(
        name=row["shipping_name"],
        address=row["shipping_address"],
        postal_code=row["shipping_postal_code"],
        city=row["shipping_city"],
        province=row["shipping_province"],
        phone=row["shipping_phone"],
        country=row["shipping_country"],
    )


def _load_order(connection, order_id: int, client_id: int | None = None, *, lock: bool = False) -> Order | None:
    parameters: list[object] = [order_id]
    where = "id = %s"
    if client_id is not None:
        where += " AND client_id = %s"
        parameters.append(client_id)
    suffix = " FOR UPDATE" if lock else ""
    row = connection.execute(f"SELECT * FROM orders WHERE {where}{suffix}", parameters).fetchone()
    if row is None:
        return None
    lines = connection.execute(
        "SELECT id, vinyl_id, vinyl_name, quantity, unit_price, line_total "
        "FROM order_lines WHERE order_id = %s ORDER BY id",
        (order_id,),
    ).fetchall()
    data = dict(row)
    data["shipping_address"] = _shipping_address(row)
    data["lines"] = lines
    for column in (
        "shipping_name", "shipping_postal_code", "shipping_city", "shipping_province",
        "shipping_phone", "shipping_country", "request_hash",
    ):
        data.pop(column, None)
    return Order.model_validate(data)


def _sync_purchase_client(connection, client: UserRecord) -> None:
    """Keep the authenticated JSON prototype user available to PostgreSQL orders.

    The explicit migration copies existing accounts; this upsert covers accounts
    registered afterwards until users themselves move fully to PostgreSQL.
    """
    connection.execute(
        "INSERT INTO users (id, name, email, phone, avatar, is_active, password_hash) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s) "
        "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, "
        "phone = EXCLUDED.phone, avatar = EXCLUDED.avatar, is_active = EXCLUDED.is_active, "
        "password_hash = EXCLUDED.password_hash",
        (
            client.id, client.name, client.email.strip().lower(), client.phone, client.avatar,
            client.is_active, client.password_hash,
        ),
    )


def create_order(client: UserRecord, payload: OrderCreate) -> tuple[Order, bool]:
    client_id = client.id
    fingerprint = request_hash(payload)
    lock_key = f"order:{client_id}:{payload.idempotency_key}"
    requested = {item.vinyl_id: item.quantity for item in payload.items}

    with database_connection() as connection:
        connection.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (lock_key,))
        existing = connection.execute(
            "SELECT id, request_hash FROM orders WHERE client_id = %s AND idempotency_key = %s",
            (client_id, payload.idempotency_key),
        ).fetchone()
        if existing is not None:
            if existing["request_hash"] != fingerprint:
                raise HTTPException(status_code=409, detail="Idempotency key already used with another order")
            return _load_order(connection, existing["id"]), False

        try:
            _sync_purchase_client(connection, client)
        except UniqueViolation as error:
            raise HTTPException(status_code=409, detail="Client data conflicts with the purchase database") from error

        vinyls = connection.execute(
            "SELECT id, name, price, stock, is_active FROM vinyls "
            "WHERE id = ANY(%s) ORDER BY id FOR UPDATE",
            (sorted(requested),),
        ).fetchall()
        by_id = {row["id"]: row for row in vinyls}
        missing = sorted(set(requested) - set(by_id))
        if missing:
            raise HTTPException(status_code=404, detail={"message": "Vinyl not found", "vinyl_ids": missing})

        for vinyl_id, quantity in requested.items():
            vinyl = by_id[vinyl_id]
            if not vinyl["is_active"]:
                raise HTTPException(status_code=409, detail={"message": "Vinyl is inactive", "vinyl_id": vinyl_id})
            if vinyl["stock"] < quantity:
                raise HTTPException(
                    status_code=409,
                    detail={"message": "Insufficient stock", "vinyl_id": vinyl_id, "available": vinyl["stock"]},
                )

        subtotal = money(sum((money(by_id[vinyl_id]["price"]) * quantity for vinyl_id, quantity in requested.items()), Decimal("0")))
        shipping_cost = NATIONAL_SHIPPING_COST if payload.delivery_method == DeliveryMethod.SHIPPING else Decimal("0.00")
        total = money(subtotal + shipping_cost)
        address = payload.shipping_address
        order_row = connection.execute(
            "INSERT INTO orders (client_id, idempotency_key, request_hash, delivery_method, payment_method, "
            "subtotal, shipping_cost, total, shipping_name, shipping_address, shipping_postal_code, "
            "shipping_city, shipping_province, shipping_phone, shipping_country, payment_expires_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, "
            "CASE WHEN %s = 'ONLINE' THEN CURRENT_TIMESTAMP + INTERVAL '60 minutes' END) RETURNING id",
            (
                client_id, payload.idempotency_key, fingerprint, payload.delivery_method.value,
                payload.payment_method.value, subtotal, shipping_cost, total,
                address.name if address else None, address.address if address else None,
                address.postal_code if address else None, address.city if address else None,
                address.province if address else None, address.phone if address else None,
                address.country if address else None, payload.payment_method.value,
            ),
        ).fetchone()
        order_id = order_row["id"]
        for vinyl_id in sorted(requested):
            quantity = requested[vinyl_id]
            vinyl = by_id[vinyl_id]
            unit_price = money(vinyl["price"])
            connection.execute(
                "INSERT INTO order_lines (order_id, vinyl_id, vinyl_name, quantity, unit_price, line_total) "
                "VALUES (%s, %s, %s, %s, %s, %s)",
                (order_id, vinyl_id, vinyl["name"], quantity, unit_price, money(unit_price * quantity)),
            )
            updated = connection.execute(
                "UPDATE vinyls SET stock = stock - %s WHERE id = %s AND stock >= %s",
                (quantity, vinyl_id, quantity),
            )
            if updated.rowcount != 1:
                raise HTTPException(status_code=409, detail="Stock changed while confirming the order")

        return _load_order(connection, order_id), True


def list_orders(client_id: int | None = None) -> list[Order]:
    with database_connection() as connection:
        if client_id is None:
            rows = connection.execute("SELECT id FROM orders ORDER BY created_at DESC, id DESC").fetchall()
        else:
            rows = connection.execute(
                "SELECT id FROM orders WHERE client_id = %s ORDER BY created_at DESC, id DESC", (client_id,)
            ).fetchall()
        return [_load_order(connection, row["id"]) for row in rows]


def get_order(order_id: int, client_id: int | None = None) -> Order:
    with database_connection() as connection:
        order = _load_order(connection, order_id, client_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def cancel_order(order_id: int, client_id: int) -> Order:
    with database_connection() as connection:
        order = _load_order(connection, order_id, client_id, lock=True)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if order.fulfillment_status == FulfillmentStatus.CANCELLED:
            return order
        if order.fulfillment_status == FulfillmentStatus.DELIVERED:
            raise HTTPException(status_code=409, detail="Delivered orders cannot be cancelled")

        vinyl_ids = sorted(line.vinyl_id for line in order.lines)
        connection.execute("SELECT id FROM vinyls WHERE id = ANY(%s) ORDER BY id FOR UPDATE", (vinyl_ids,)).fetchall()
        for line in order.lines:
            connection.execute("UPDATE vinyls SET stock = stock + %s WHERE id = %s", (line.quantity, line.vinyl_id))

        payment_status = (
            PaymentStatus.REFUND_PENDING.value
            if order.payment_status == PaymentStatus.PAID
            else PaymentStatus.CANCELLED.value
        )
        connection.execute(
            "UPDATE orders SET fulfillment_status = 'CANCELLED', payment_status = %s, "
            "stock_restored_at = CURRENT_TIMESTAMP, cancelled_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP "
            "WHERE id = %s",
            (payment_status, order_id),
        )
        return _load_order(connection, order_id)


def update_fulfillment(order_id: int, target: FulfillmentStatus) -> Order:
    allowed = {
        FulfillmentStatus.PENDING: {FulfillmentStatus.PREPARING, FulfillmentStatus.READY},
        FulfillmentStatus.PREPARING: {FulfillmentStatus.READY},
        FulfillmentStatus.READY: {FulfillmentStatus.DELIVERED},
    }
    if target in {FulfillmentStatus.CANCELLED, FulfillmentStatus.PENDING}:
        raise HTTPException(status_code=422, detail="Use the cancellation operation for that fulfillment state")
    with database_connection() as connection:
        order = _load_order(connection, order_id, lock=True)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if order.fulfillment_status == target:
            return order
        if target not in allowed.get(order.fulfillment_status, set()):
            raise HTTPException(status_code=409, detail="Invalid fulfillment transition")
        if target == FulfillmentStatus.DELIVERED and order.payment_status != PaymentStatus.PAID:
            raise HTTPException(status_code=409, detail="An order must be paid before delivery")
        connection.execute(
            "UPDATE orders SET fulfillment_status = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
            (target.value, order_id),
        )
        return _load_order(connection, order_id)


def update_payment(order_id: int, target: PaymentStatus) -> Order:
    allowed = {
        PaymentStatus.PENDING: {PaymentStatus.PAID},
        PaymentStatus.REFUND_PENDING: {PaymentStatus.REFUNDED},
    }
    if target not in {PaymentStatus.PAID, PaymentStatus.REFUNDED}:
        raise HTTPException(status_code=422, detail="Payment state cannot be set with this operation")
    with database_connection() as connection:
        order = _load_order(connection, order_id, lock=True)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if order.payment_method == PaymentMethod.ONLINE:
            raise HTTPException(status_code=409, detail="Online payment must be confirmed by the payment provider")
        if order.payment_status == target:
            return order
        if target not in allowed.get(order.payment_status, set()):
            raise HTTPException(status_code=409, detail="Invalid payment transition")
        connection.execute(
            "UPDATE orders SET payment_status = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
            (target.value, order_id),
        )
        return _load_order(connection, order_id)

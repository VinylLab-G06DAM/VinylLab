import os
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Mapping, Protocol

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict

from models.database import database_connection
from models.order import FulfillmentStatus, Order, PaymentMethod, PaymentStatus, _load_order


PAYMENT_HOLD_MINUTES = 60
STRIPE_CURRENCY = "eur"


class PaymentProviderError(RuntimeError):
    """The provider could not complete a server-side operation."""


@dataclass(frozen=True)
class StripeSettings:
    secret_key: str
    publishable_key: str
    webhook_secret: str

    @classmethod
    def from_environment(cls) -> "StripeSettings":
        secret_key = os.environ.get("VINYLLAB_STRIPE_SECRET_KEY", "").strip()
        publishable_key = os.environ.get("VINYLLAB_STRIPE_PUBLISHABLE_KEY", "").strip()
        webhook_secret = os.environ.get("VINYLLAB_STRIPE_WEBHOOK_SECRET", "").strip()
        if not secret_key.startswith("sk_test_"):
            raise PaymentProviderError("VINYLLAB_STRIPE_SECRET_KEY must be a Stripe test secret key")
        if not publishable_key.startswith("pk_test_"):
            raise PaymentProviderError("VINYLLAB_STRIPE_PUBLISHABLE_KEY must be a Stripe test publishable key")
        if not webhook_secret.startswith("whsec_"):
            raise PaymentProviderError("VINYLLAB_STRIPE_WEBHOOK_SECRET must be a Stripe webhook secret")
        return cls(secret_key, publishable_key, webhook_secret)


@dataclass(frozen=True)
class ProviderPaymentIntent:
    id: str
    client_secret: str
    livemode: bool


@dataclass(frozen=True)
class ProviderRefund:
    id: str


class PaymentGateway(Protocol):
    publishable_key: str

    def create_payment_intent(self, *, order_id: int, amount: int, idempotency_key: str) -> ProviderPaymentIntent: ...

    def retrieve_payment_intent(self, payment_intent_id: str) -> ProviderPaymentIntent: ...

    def create_refund(self, *, order_id: int, payment_intent_id: str, idempotency_key: str) -> ProviderRefund: ...

    def verify_webhook(self, payload: bytes, signature: str) -> Mapping[str, Any]: ...


class StripeGateway:
    def __init__(self, settings: StripeSettings):
        import stripe

        self._stripe = stripe
        self._client = stripe.StripeClient(settings.secret_key)
        self._webhook_secret = settings.webhook_secret
        self.publishable_key = settings.publishable_key

    @classmethod
    def from_environment(cls) -> "StripeGateway":
        return cls(StripeSettings.from_environment())

    @staticmethod
    def _intent(value: Any) -> ProviderPaymentIntent:
        if bool(value.livemode):
            raise PaymentProviderError("A live Stripe object was rejected in test mode")
        if not value.client_secret:
            raise PaymentProviderError("Stripe did not return a client secret")
        return ProviderPaymentIntent(value.id, value.client_secret, bool(value.livemode))

    def create_payment_intent(self, *, order_id: int, amount: int, idempotency_key: str) -> ProviderPaymentIntent:
        try:
            value = self._client.v1.payment_intents.create(
                {
                    "amount": amount,
                    "currency": STRIPE_CURRENCY,
                    "payment_method_types": ["card"],
                    "metadata": {"order_id": str(order_id)},
                    "description": f"VinylLab order {order_id}",
                },
                {"idempotency_key": idempotency_key},
            )
        except self._stripe.StripeError as error:
            raise PaymentProviderError("Stripe could not create the payment intent") from error
        return self._intent(value)

    def retrieve_payment_intent(self, payment_intent_id: str) -> ProviderPaymentIntent:
        try:
            value = self._client.v1.payment_intents.retrieve(payment_intent_id)
        except self._stripe.StripeError as error:
            raise PaymentProviderError("Stripe could not retrieve the payment intent") from error
        return self._intent(value)

    def create_refund(self, *, order_id: int, payment_intent_id: str, idempotency_key: str) -> ProviderRefund:
        try:
            value = self._client.v1.refunds.create(
                {
                    "payment_intent": payment_intent_id,
                    "reason": "requested_by_customer",
                    "metadata": {"order_id": str(order_id)},
                },
                {"idempotency_key": idempotency_key},
            )
        except self._stripe.StripeError as error:
            raise PaymentProviderError("Stripe could not request the refund") from error
        return ProviderRefund(value.id)

    def verify_webhook(self, payload: bytes, signature: str) -> Mapping[str, Any]:
        try:
            event = self._stripe.Webhook.construct_event(payload, signature, self._webhook_secret)
        except (ValueError, self._stripe.SignatureVerificationError) as error:
            raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature") from error
        return event.to_dict()


def get_payment_gateway() -> PaymentGateway:
    return StripeGateway.from_environment()


class OnlinePaymentSession(BaseModel):
    model_config = ConfigDict(extra="forbid")

    order_id: int
    publishable_key: str
    client_secret: str
    expires_at: datetime


class WebhookResult(BaseModel):
    received: bool = True
    duplicate: bool = False


def _cents(value: Decimal) -> int:
    return int(value * 100)


def _restore_stock(connection, order: Order) -> None:
    if order.stock_restored_at is not None:
        return
    vinyl_ids = sorted(line.vinyl_id for line in order.lines)
    connection.execute("SELECT id FROM vinyls WHERE id = ANY(%s) ORDER BY id FOR UPDATE", (vinyl_ids,)).fetchall()
    for line in order.lines:
        connection.execute("UPDATE vinyls SET stock = stock + %s WHERE id = %s", (line.quantity, line.vinyl_id))


def _expire_locked_order(connection, order: Order, now: datetime) -> None:
    if order.payment_method != PaymentMethod.ONLINE or order.payment_status != PaymentStatus.PENDING:
        return
    if order.payment_expires_at is None or order.payment_expires_at > now:
        return
    _restore_stock(connection, order)
    connection.execute(
        "UPDATE orders SET fulfillment_status = 'CANCELLED', payment_status = 'CANCELLED', "
        "stock_restored_at = COALESCE(stock_restored_at, %s), cancelled_at = COALESCE(cancelled_at, %s), "
        "payment_expired_at = COALESCE(payment_expired_at, %s), updated_at = %s WHERE id = %s",
        (now, now, now, now, order.id),
    )


def expire_online_orders(*, now: datetime | None = None, limit: int = 100) -> int:
    current = now or datetime.now(timezone.utc)
    expired = 0
    with database_connection() as connection:
        rows = connection.execute(
            "SELECT id FROM orders WHERE payment_method = 'ONLINE' AND payment_status = 'PENDING' "
            "AND payment_expires_at <= %s ORDER BY payment_expires_at, id FOR UPDATE SKIP LOCKED LIMIT %s",
            (current, limit),
        ).fetchall()
        for row in rows:
            order = _load_order(connection, row["id"], lock=False)
            _expire_locked_order(connection, order, current)
            expired += 1
    return expired


def create_payment_session(order_id: int, client_id: int, gateway: PaymentGateway) -> OnlinePaymentSession:
    now = datetime.now(timezone.utc)
    expire_online_orders(now=now)
    with database_connection() as connection:
        order = _load_order(connection, order_id, client_id, lock=True)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if order.payment_method != PaymentMethod.ONLINE:
            raise HTTPException(status_code=409, detail="The order does not use online payment")
        if order.fulfillment_status == FulfillmentStatus.CANCELLED or order.payment_status != PaymentStatus.PENDING:
            raise HTTPException(status_code=409, detail="The order no longer accepts payment")
        if order.payment_expires_at is None or order.payment_expires_at <= now:
            raise HTTPException(status_code=409, detail="The online payment reservation has expired")

        if order.stripe_payment_intent_id:
            intent = gateway.retrieve_payment_intent(order.stripe_payment_intent_id)
        else:
            intent = gateway.create_payment_intent(
                order_id=order.id,
                amount=_cents(order.total),
                idempotency_key=f"vinyllab:order:{order.id}:payment-intent",
            )
            connection.execute(
                "UPDATE orders SET stripe_payment_intent_id = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s",
                (intent.id, order.id),
            )
        return OnlinePaymentSession(
            order_id=order.id,
            publishable_key=gateway.publishable_key,
            client_secret=intent.client_secret,
            expires_at=order.payment_expires_at,
        )


def request_refund_if_needed(order_id: int, gateway: PaymentGateway) -> Order:
    with database_connection() as connection:
        order = _load_order(connection, order_id, lock=True)
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if order.payment_method != PaymentMethod.ONLINE or order.payment_status != PaymentStatus.REFUND_PENDING:
            return order
        if order.stripe_refund_id is not None:
            return order
        if order.stripe_payment_intent_id is None:
            raise PaymentProviderError("The online order has no Stripe PaymentIntent")
        refund = gateway.create_refund(
            order_id=order.id,
            payment_intent_id=order.stripe_payment_intent_id,
            idempotency_key=f"vinyllab:order:{order.id}:refund",
        )
        connection.execute(
            "UPDATE orders SET stripe_refund_id = %s, refund_requested_at = COALESCE(refund_requested_at, CURRENT_TIMESTAMP), "
            "updated_at = CURRENT_TIMESTAMP WHERE id = %s",
            (refund.id, order.id),
        )
        return _load_order(connection, order.id)


def _validate_test_event(event: Mapping[str, Any]) -> None:
    if not event.get("id") or not event.get("type"):
        raise HTTPException(status_code=400, detail="Malformed Stripe event")
    if event.get("livemode") is not False:
        raise HTTPException(status_code=400, detail="Only Stripe test-mode events are accepted")


def _validate_payment_intent(order: Order, value: Mapping[str, Any]) -> None:
    metadata = value.get("metadata") or {}
    if (
        value.get("id") != order.stripe_payment_intent_id
        or value.get("status") != "succeeded"
        or value.get("currency") != STRIPE_CURRENCY
        or value.get("amount_received") != _cents(order.total)
        or str(metadata.get("order_id")) != str(order.id)
    ):
        raise HTTPException(status_code=400, detail="Stripe payment does not match the order")


def _handle_payment_succeeded(connection, value: Mapping[str, Any], now: datetime) -> int | None:
    order = connection.execute(
        "SELECT id FROM orders WHERE stripe_payment_intent_id = %s FOR UPDATE", (value.get("id"),)
    ).fetchone()
    if order is None:
        raise HTTPException(status_code=400, detail="Unknown Stripe PaymentIntent")
    current = _load_order(connection, order["id"])
    _validate_payment_intent(current, value)

    expired = current.payment_expires_at is not None and current.payment_expires_at <= now
    if current.payment_status == PaymentStatus.PENDING and not expired and current.fulfillment_status != FulfillmentStatus.CANCELLED:
        connection.execute(
            "UPDATE orders SET payment_status = 'PAID', paid_at = COALESCE(paid_at, %s), updated_at = %s WHERE id = %s",
            (now, now, current.id),
        )
        return None

    if current.payment_status == PaymentStatus.PENDING:
        _expire_locked_order(connection, current, now)
        current = _load_order(connection, current.id)
    if current.payment_status in {PaymentStatus.CANCELLED, PaymentStatus.REFUND_PENDING}:
        connection.execute(
            "UPDATE orders SET payment_status = 'REFUND_PENDING', updated_at = %s WHERE id = %s",
            (now, current.id),
        )
        return current.id
    return None


def _handle_refund_event(connection, value: Mapping[str, Any], now: datetime) -> None:
    payment_intent_id = value.get("payment_intent")
    refund_id = value.get("id")
    row = connection.execute(
        "SELECT id FROM orders WHERE stripe_payment_intent_id = %s OR stripe_refund_id = %s FOR UPDATE",
        (payment_intent_id, refund_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=400, detail="Unknown Stripe refund")
    order = _load_order(connection, row["id"])
    if (
        order.payment_status not in {PaymentStatus.REFUND_PENDING, PaymentStatus.REFUNDED}
        or value.get("currency") != STRIPE_CURRENCY
        or value.get("amount") != _cents(order.total)
    ):
        raise HTTPException(status_code=400, detail="Stripe refund does not match the order")
    status = value.get("status")
    if status == "succeeded":
        connection.execute(
            "UPDATE orders SET stripe_refund_id = COALESCE(stripe_refund_id, %s), payment_status = 'REFUNDED', "
            "refunded_at = COALESCE(refunded_at, %s), updated_at = %s WHERE id = %s",
            (refund_id, now, now, order.id),
        )
    elif status == "failed":
        connection.execute(
            "UPDATE orders SET stripe_refund_id = COALESCE(stripe_refund_id, %s), refund_failed_at = %s, "
            "refund_failure_reason = %s, updated_at = %s WHERE id = %s",
            (refund_id, now, str(value.get("failure_reason") or "provider_failed")[:200], now, order.id),
        )
    else:
        connection.execute(
            "UPDATE orders SET stripe_refund_id = COALESCE(stripe_refund_id, %s), updated_at = %s WHERE id = %s",
            (refund_id, now, order.id),
        )


def process_stripe_event(event: Mapping[str, Any], gateway: PaymentGateway) -> WebhookResult:
    _validate_test_event(event)
    event_id = str(event["id"])
    event_type = str(event["type"])
    data = event.get("data") or {}
    value = data.get("object") or {}
    now = datetime.now(timezone.utc)
    refund_order_id: int | None = None

    with database_connection() as connection:
        inserted = connection.execute(
            "INSERT INTO stripe_events (event_id, event_type, object_id) VALUES (%s, %s, %s) "
            "ON CONFLICT (event_id) DO NOTHING RETURNING event_id",
            (event_id, event_type, value.get("id")),
        ).fetchone()
        duplicate = inserted is None
        if not duplicate:
            if event_type == "payment_intent.succeeded":
                refund_order_id = _handle_payment_succeeded(connection, value, now)
            elif event_type in {"refund.created", "refund.updated"}:
                _handle_refund_event(connection, value, now)
            connection.execute("UPDATE stripe_events SET processed_at = %s WHERE event_id = %s", (now, event_id))
        elif event_type == "payment_intent.succeeded":
            row = connection.execute(
                "SELECT id FROM orders WHERE stripe_payment_intent_id = %s AND payment_status = 'REFUND_PENDING' "
                "AND stripe_refund_id IS NULL",
                (value.get("id"),),
            ).fetchone()
            refund_order_id = row["id"] if row else None

    if refund_order_id is not None:
        request_refund_if_needed(refund_order_id, gateway)
    return WebhookResult(duplicate=duplicate)

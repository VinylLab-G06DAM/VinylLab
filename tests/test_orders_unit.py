import hashlib
import hmac
import json
import time
from decimal import Decimal

import pytest
from pydantic import ValidationError

from desktop.order_desktop_api import app as desktop_app
from models.order import DeliveryMethod, OrderCreate, PaymentMethod, money, request_hash
from fastapi import HTTPException

from models.payment import PaymentProviderError, StripeGateway, StripeSettings
from models.rental import RentalCreate, rental_request_hash
from movil.order_movil_api import app as mobile_app


def pickup(**overrides) -> dict:
    payload = {
        "idempotency_key": "basket-0001",
        "items": [{"vinyl_id": 1, "quantity": 2}],
        "delivery_method": "PICKUP",
        "payment_method": "IN_STORE",
    }
    return {**payload, **overrides}


def test_order_contract_rejects_duplicate_products_and_invalid_quantities():
    with pytest.raises(ValidationError, match="greater than 0"):
        OrderCreate.model_validate(pickup(items=[{"vinyl_id": 1, "quantity": 0}]))
    with pytest.raises(ValidationError, match="appear only once"):
        OrderCreate.model_validate(pickup(items=[
            {"vinyl_id": 1, "quantity": 1}, {"vinyl_id": 1, "quantity": 2},
        ]))
    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        OrderCreate.model_validate(pickup(items=[{"vinyl_id": 1, "quantity": 1, "unit_price": 0}]))


def test_shipping_requires_online_payment_and_complete_spanish_address():
    with pytest.raises(ValidationError, match="online payment"):
        OrderCreate.model_validate(pickup(delivery_method="SHIPPING"))
    with pytest.raises(ValidationError, match="Shipping address"):
        OrderCreate.model_validate(pickup(delivery_method="SHIPPING", payment_method="ONLINE"))
    order = OrderCreate.model_validate(pickup(
        delivery_method="SHIPPING",
        payment_method="ONLINE",
        shipping_address={
            "name": "Ana", "address": "Calle Mayor 1", "postal_code": "28001",
            "city": "Madrid", "province": "Madrid", "phone": "600000000", "country": "ES",
        },
    ))
    assert order.delivery_method == DeliveryMethod.SHIPPING
    assert order.payment_method == PaymentMethod.ONLINE


def test_pickup_rejects_shipping_data_and_key_reuse_fingerprint_is_stable():
    with pytest.raises(ValidationError, match="must not include"):
        OrderCreate.model_validate(pickup(shipping_address={
            "name": "Ana", "address": "Calle 1", "postal_code": "28001",
            "city": "Madrid", "province": "Madrid", "phone": "600000000",
        }))
    first = OrderCreate.model_validate(pickup())
    second = OrderCreate.model_validate({
        "payment_method": "IN_STORE", "delivery_method": "PICKUP",
        "items": [{"quantity": 2, "vinyl_id": 1}], "idempotency_key": "basket-0001",
    })
    assert request_hash(first) == request_hash(second)
    assert money("29.999") == Decimal("30.00")


def test_openapi_documents_mobile_and_admin_order_contracts():
    mobile = mobile_app.openapi()
    desktop = desktop_app.openapi()
    assert {"get", "post"} <= set(mobile["paths"]["/orders"])
    assert "post" in mobile["paths"]["/orders/{order_id}/cancel"]
    assert "post" in mobile["paths"]["/orders/{order_id}/payment-session"]
    assert "post" in mobile["paths"]["/payments/stripe/webhook"]
    assert {"get", "post"} <= set(mobile["paths"]["/rentals"])
    assert "post" in mobile["paths"]["/rentals/{rental_id}/cancel"]
    assert "put" in desktop["paths"]["/orders/{order_id}/fulfillment"]
    assert "put" in desktop["paths"]["/orders/{order_id}/payment"]
    assert "OrderCreate" in mobile["components"]["schemas"]
    assert "RentalCreate" in mobile["components"]["schemas"]


def test_rental_contract_accepts_only_server_priced_idempotent_holds():
    first = RentalCreate.model_validate({"idempotency_key": "rental-key-01", "vinyl_id": 7})
    second = RentalCreate.model_validate({"vinyl_id": 7, "idempotency_key": "rental-key-01"})
    assert rental_request_hash(first) == rental_request_hash(second)
    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        RentalCreate.model_validate({
            "idempotency_key": "rental-key-02", "vinyl_id": 7, "price": 0, "client_id": 99,
        })
    with pytest.raises(ValidationError, match="greater than 0"):
        RentalCreate.model_validate({"idempotency_key": "rental-key-03", "vinyl_id": 0})


def test_stripe_configuration_accepts_only_test_mode(monkeypatch):
    monkeypatch.setenv("VINYLLAB_STRIPE_SECRET_KEY", "sk_live_forbidden")
    monkeypatch.setenv("VINYLLAB_STRIPE_PUBLISHABLE_KEY", "pk_live_forbidden")
    monkeypatch.setenv("VINYLLAB_STRIPE_WEBHOOK_SECRET", "whsec_test")
    with pytest.raises(PaymentProviderError, match="test secret key"):
        StripeSettings.from_environment()

    monkeypatch.setenv("VINYLLAB_STRIPE_SECRET_KEY", "sk_test_server")
    monkeypatch.setenv("VINYLLAB_STRIPE_PUBLISHABLE_KEY", "pk_test_android")
    settings = StripeSettings.from_environment()
    assert settings.secret_key.startswith("sk_test_")
    assert settings.publishable_key.startswith("pk_test_")


def test_official_stripe_sdk_verifies_the_exact_signed_body():
    secret = "whsec_unit_test"
    gateway = StripeGateway(StripeSettings("sk_test_server", "pk_test_android", secret))
    payload = json.dumps({
        "id": "evt_signed", "type": "payment_intent.succeeded", "livemode": False,
        "data": {"object": {"id": "pi_test"}},
    }, separators=(",", ":")).encode()
    timestamp = int(time.time())
    digest = hmac.new(secret.encode(), f"{timestamp}.".encode() + payload, hashlib.sha256).hexdigest()
    signature = f"t={timestamp},v1={digest}"

    assert gateway.verify_webhook(payload, signature)["id"] == "evt_signed"
    with pytest.raises(HTTPException, match="Invalid Stripe webhook signature"):
        gateway.verify_webhook(payload + b" ", signature)

from contextlib import asynccontextmanager
from typing import Annotated, AsyncGenerator

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response

from models.auth import get_current_user, signing_key
from models.database import verify_purchase_schema
from models.order import Order, OrderCreate, PaymentMethod, PaymentStatus, cancel_order, create_order, get_order, list_orders
from models.payment import (
    OnlinePaymentSession,
    PaymentProviderError,
    WebhookResult,
    create_payment_session,
    expire_online_orders,
    get_payment_gateway,
    process_stripe_event,
    request_refund_if_needed,
)
from models.rental import Rental, RentalCreate, cancel_rental, create_rental, get_rental, list_rentals
from models.user import UserRecord


@asynccontextmanager
async def require_order_configuration(_app: FastAPI) -> AsyncGenerator[None, None]:
    signing_key()
    verify_purchase_schema()
    yield


app = FastAPI(title="VinylLab Mobile - Orders API", version="0.1.0", lifespan=require_order_configuration)

ORDER_ERRORS = {
    404: {"description": "Order or vinyl not found"},
    409: {"description": "Stock conflict, invalid cancellation or idempotency key reuse"},
}
RENTAL_ERRORS = {
    404: {"description": "Rental or vinyl not found"},
    409: {"description": "Stock conflict, unavailable vinyl or invalid cancellation"},
}


def _payment_gateway():
    try:
        return get_payment_gateway()
    except PaymentProviderError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


@app.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Mobile Orders API"}


@app.post("/orders", response_model=Order, status_code=201, responses=ORDER_ERRORS)
def confirm_order(
    payload: OrderCreate,
    response: Response,
    current_user: Annotated[UserRecord, Depends(get_current_user)],
) -> Order:
    """Confirm an order atomically. Reusing the same key and payload returns the original order."""
    order, created = create_order(current_user, payload)
    if not created:
        response.status_code = 200
    return order


@app.get("/orders", response_model=list[Order])
def get_my_orders(current_user: Annotated[UserRecord, Depends(get_current_user)]) -> list[Order]:
    expire_online_orders()
    return list_orders(current_user.id)


@app.get("/orders/{order_id}", response_model=Order, responses={404: {"description": "Order not found"}})
def get_my_order(order_id: int, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Order:
    expire_online_orders()
    return get_order(order_id, current_user.id)


@app.post(
    "/orders/{order_id}/payment-session",
    response_model=OnlinePaymentSession,
    responses={404: {"description": "Order not found"}, 409: {"description": "Order cannot be paid"}},
)
def start_online_payment(
    order_id: int,
    current_user: Annotated[UserRecord, Depends(get_current_user)],
) -> OnlinePaymentSession:
    """Return Stripe's test client secret; card details go directly to Stripe's Android SDK."""
    try:
        return create_payment_session(order_id, current_user.id, _payment_gateway())
    except PaymentProviderError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


@app.post("/orders/{order_id}/cancel", response_model=Order, responses=ORDER_ERRORS)
def cancel_my_order(order_id: int, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Order:
    """Cancel an undelivered own order and restore its stock exactly once."""
    order = cancel_order(order_id, current_user.id)
    if order.payment_method == PaymentMethod.ONLINE and order.payment_status == PaymentStatus.REFUND_PENDING:
        try:
            return request_refund_if_needed(order.id, _payment_gateway())
        except PaymentProviderError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
    return order


@app.post("/rentals", response_model=Rental, status_code=201, responses=RENTAL_ERRORS)
def reserve_rental(
    payload: RentalCreate,
    response: Response,
    current_user: Annotated[UserRecord, Depends(get_current_user)],
) -> Rental:
    """Reserve one rentable copy for 48 hours; identical retries return the original hold."""
    rental, created = create_rental(current_user, payload)
    if not created:
        response.status_code = 200
    return rental


@app.get("/rentals", response_model=list[Rental])
def get_my_rentals(current_user: Annotated[UserRecord, Depends(get_current_user)]) -> list[Rental]:
    return list_rentals(current_user.id)


@app.get("/rentals/{rental_id}", response_model=Rental, responses=RENTAL_ERRORS)
def get_my_rental(rental_id: int, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Rental:
    return get_rental(rental_id, current_user.id)


@app.post("/rentals/{rental_id}/cancel", response_model=Rental, responses=RENTAL_ERRORS)
def cancel_my_rental(rental_id: int, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Rental:
    return cancel_rental(rental_id, current_user.id)


@app.post(
    "/payments/stripe/webhook",
    response_model=WebhookResult,
    responses={400: {"description": "Invalid signature or event"}, 503: {"description": "Stripe unavailable"}},
)
async def stripe_webhook(
    request: Request,
    stripe_signature: Annotated[str | None, Header(alias="Stripe-Signature")] = None,
) -> WebhookResult:
    """Verify the untouched request body before applying a Stripe test event."""
    if stripe_signature is None:
        raise HTTPException(status_code=400, detail="Missing Stripe-Signature header")
    gateway = _payment_gateway()
    event = gateway.verify_webhook(await request.body(), stripe_signature)
    try:
        return process_stripe_event(event, gateway)
    except PaymentProviderError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

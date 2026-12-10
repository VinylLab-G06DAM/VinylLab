from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import APIRouter, Depends, FastAPI

from desktop.admin_api import router as admin_router
from models.admin_auth import read_admin, require_admin
from models.auth import signing_key
from models.database import verify_purchase_schema
from models.order import (
    FulfillmentUpdate,
    Order,
    PaymentUpdate,
    get_order,
    list_orders,
    update_fulfillment,
    update_payment,
)
from models.payment import expire_online_orders


@asynccontextmanager
async def require_order_admin_configuration(_app: FastAPI) -> AsyncGenerator[None, None]:
    signing_key()
    read_admin()
    verify_purchase_schema()
    yield


app = FastAPI(title="VinylLab Desktop - Orders API", version="0.1.0", lifespan=require_order_admin_configuration)
router = APIRouter(dependencies=[Depends(require_admin)])
app.include_router(admin_router)

ORDER_ERRORS = {
    404: {"description": "Order not found"},
    409: {"description": "Invalid state transition or payment required before delivery"},
}


@router.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Desktop Orders API"}


@router.get("/orders", response_model=list[Order])
def get_all_orders() -> list[Order]:
    expire_online_orders()
    return list_orders()


@router.get("/orders/{order_id}", response_model=Order, responses={404: {"description": "Order not found"}})
def get_one_order(order_id: int) -> Order:
    expire_online_orders()
    return get_order(order_id)


@router.put("/orders/{order_id}/fulfillment", response_model=Order, responses=ORDER_ERRORS)
def put_fulfillment(order_id: int, payload: FulfillmentUpdate) -> Order:
    """Advance preparation independently from payment; delivery still requires PAID."""
    return update_fulfillment(order_id, payload.status)


@router.put("/orders/{order_id}/payment", response_model=Order, responses=ORDER_ERRORS)
def put_payment(order_id: int, payload: PaymentUpdate) -> Order:
    """Record in-store payment/refund. Online payment is confirmed only by a signed Stripe event."""
    return update_payment(order_id, payload.status)


app.include_router(router)

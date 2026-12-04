from contextlib import asynccontextmanager
from typing import Annotated, AsyncGenerator

from fastapi import Depends, FastAPI, Response

from models.auth import get_current_user, signing_key
from models.database import verify_purchase_schema
from models.order import Order, OrderCreate, cancel_order, create_order, get_order, list_orders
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
    return list_orders(current_user.id)


@app.get("/orders/{order_id}", response_model=Order, responses={404: {"description": "Order not found"}})
def get_my_order(order_id: int, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Order:
    return get_order(order_id, current_user.id)


@app.post("/orders/{order_id}/cancel", response_model=Order, responses=ORDER_ERRORS)
def cancel_my_order(order_id: int, current_user: Annotated[UserRecord, Depends(get_current_user)]) -> Order:
    """Cancel an undelivered own order and restore its stock exactly once."""
    return cancel_order(order_id, current_user.id)

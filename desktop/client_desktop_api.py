from fastapi import APIRouter, Depends, FastAPI

from desktop.admin_api import router as admin_router
from models.admin_auth import require_admin, require_admin_configuration

from models.user import (
    ClientCreate,
    ClientUpdate,
    UserPublic,
    create_user_record,
    delete_user_record,
    get_user_or_404,
    read_users,
    to_public,
    update_user_record,
)

app = FastAPI(title="VinylLab Desktop - Clients API", lifespan=require_admin_configuration)
router = APIRouter(dependencies=[Depends(require_admin)])
app.include_router(admin_router)

NOT_FOUND = {404: {"description": "Client not found"}}
CONFLICT = {409: {"description": "Email or client ID already registered"}}


@router.get("/")
def introduction() -> dict[str, str]:
    """Health check endpoint for Desktop Clients API."""
    return {"message": "VinylLab Desktop Clients API"}


@router.get("/clients", response_model=list[UserPublic])
def get_all_clients() -> list[UserPublic]:
    """List all registered clients."""
    return [to_public(user) for user in read_users()]


@router.get("/clients/{client_id}", response_model=UserPublic, responses=NOT_FOUND)
def get_client(client_id: int) -> UserPublic:
    """Retrieve a client by ID."""
    return to_public(get_user_or_404(client_id))


@router.post("/clients", status_code=201, response_model=UserPublic, responses=CONFLICT)
def create_client(payload: ClientCreate) -> UserPublic:
    """Create a new client from the desktop admin panel."""
    record = create_user_record(
        name=payload.name,
        email=payload.email,
        password=payload.password,
        phone=payload.phone,
        avatar=payload.avatar,
        is_active=payload.is_active,
        explicit_id=payload.id,
    )
    return to_public(record)


@router.put(
    "/clients/{client_id}",
    response_model=UserPublic,
    responses={**NOT_FOUND, **CONFLICT, 400: {"description": "Field cannot be null"}},
)
def update_client(client_id: int, payload: ClientUpdate) -> UserPublic:
    """Update an existing client from the desktop admin panel."""
    updated = update_user_record(client_id, payload.model_dump(exclude_unset=True))
    return to_public(updated)


@router.delete("/clients/{client_id}", responses=NOT_FOUND)
def delete_client(client_id: int) -> dict[str, object]:
    """Delete a client by ID."""
    deleted = delete_user_record(client_id)
    return {"message": "Client deleted", "client": to_public(deleted)}


app.include_router(router)

from fastapi import APIRouter, Depends, FastAPI, HTTPException;

from desktop.admin_api import router as admin_router;
from models.admin_auth import require_admin, require_admin_configuration;
from models.reservation import serviceHasReservations;
from models.service import (
    Service,
    ServiceCreate,
    deactivateService,
    deleteService,
    getService,
    insertService,
    readServices,
    updateService,
);

app = FastAPI(title="VinylLab Desktop - Services API", lifespan=require_admin_configuration);
router = APIRouter(dependencies=[Depends(require_admin)]);
app.include_router(admin_router);

NOT_FOUND = {404: {"description": "Service not found"}};

#TEST
@router.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Desktop Services API"};

#GET
@router.get("/services", response_model=list[Service])
def getServices() -> list[Service]:
    """List all services, including inactive ones."""
    return readServices();

@router.get("/services/{id}", response_model=Service, responses=NOT_FOUND)
def getOne(id: int) -> Service:
    return getService(id);

#POST
@router.post("/services", status_code=201, response_model=Service)
def postService(s: ServiceCreate) -> Service:
    return insertService(s);

#PUT
@router.put("/services/{id}", response_model=Service, responses=NOT_FOUND)
def putService(id: int, s: ServiceCreate) -> Service:
    return updateService(id, s);

#PATCH
@router.patch("/services/{id}/deactivate", response_model=Service, responses=NOT_FOUND)
def patchDeactivate(id: int) -> Service:
    return deactivateService(id);

#DELETE
@router.delete(
    "/services/{id}",
    responses={**NOT_FOUND, 409: {"description": "Service has reservations; deactivate it instead"}},
)
def delService(id: int) -> dict[str, object]:
    getService(id);

    if serviceHasReservations(id):
        raise HTTPException(status_code=409, detail="Service has reservations; deactivate it instead");

    return {"message": "Service deleted", "service": deleteService(id)};

app.include_router(router);

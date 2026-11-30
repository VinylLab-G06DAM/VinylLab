from fastapi import FastAPI, HTTPException;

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

app = FastAPI(title="VinylLab Desktop - Services API");

NOT_FOUND = {404: {"description": "Service not found"}};

#TEST
@app.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Desktop Services API"};

#GET
@app.get("/services", response_model=list[Service])
def getServices() -> list[Service]:
    """List all services, including inactive ones."""
    return readServices();

@app.get("/services/{id}", response_model=Service, responses=NOT_FOUND)
def getOne(id: int) -> Service:
    return getService(id);

#POST
@app.post("/services", status_code=201, response_model=Service)
def postService(s: ServiceCreate) -> Service:
    return insertService(s);

#PUT
@app.put("/services/{id}", response_model=Service, responses=NOT_FOUND)
def putService(id: int, s: ServiceCreate) -> Service:
    return updateService(id, s);

#PATCH
@app.patch("/services/{id}/deactivate", response_model=Service, responses=NOT_FOUND)
def patchDeactivate(id: int) -> Service:
    return deactivateService(id);

#DELETE
@app.delete(
    "/services/{id}",
    responses={**NOT_FOUND, 409: {"description": "Service has reservations; deactivate it instead"}},
)
def delService(id: int) -> dict[str, object]:
    getService(id);

    if serviceHasReservations(id):
        raise HTTPException(status_code=409, detail="Service has reservations; deactivate it instead");

    return {"message": "Service deleted", "service": deleteService(id)};

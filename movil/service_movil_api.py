from fastapi import FastAPI, HTTPException;

from models.service import Service, getService, readServices;

app = FastAPI(title="VinylLab Mobile - Services API");

NOT_FOUND = {404: {"description": "Service not found or inactive"}};

#TEST
@app.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Mobile Services API"};

#GET
@app.get("/services", response_model=list[Service])
def getServices() -> list[Service]:
    """List active services."""
    return [s for s in readServices() if s.is_active];

@app.get("/services/{id}", response_model=Service, responses=NOT_FOUND)
def getOne(id: int) -> Service:
    service = getService(id);

    if not service.is_active:
        raise HTTPException(status_code=404, detail="Service not found");

    return service;

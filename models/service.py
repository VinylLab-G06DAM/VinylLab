import json;
from pathlib import Path;

from fastapi import HTTPException;
from pydantic import BaseModel, ConfigDict, Field;

SERVICE_DDBB_PATH = Path(__file__).resolve().parent.parent / "ddbb" / "services_ddbb.json";
SERVICES_KEY = "services";
MAX_DURATION_MINUTES = 24 * 60;

class ServiceCreate(BaseModel):
    """Service payload for create/update (the ID is always assigned by the system)."""

    model_config = ConfigDict(str_strip_whitespace=True);

    name:             str = Field(..., min_length=1);
    description:      str = "";
    price:            float = Field(..., ge=0);
    duration_minutes: int = Field(..., gt=0, le=MAX_DURATION_MINUTES);
    is_active:        bool = True;

class Service(ServiceCreate):
    """Catalog service schema shared across mobile and desktop APIs."""

    id: int;

def readServices() -> list[Service]:
    if not SERVICE_DDBB_PATH.exists():
        return [];

    raw = SERVICE_DDBB_PATH.read_text(encoding="utf-8").strip();
    if not raw:
        return [];

    return [Service.model_validate(item) for item in json.loads(raw).get(SERVICES_KEY, [])];

def saveServices(services: list[Service]) -> None:
    SERVICE_DDBB_PATH.parent.mkdir(parents=True, exist_ok=True);
    data = {SERVICES_KEY: [s.model_dump() for s in services]};
    SERVICE_DDBB_PATH.write_text(json.dumps(data, indent=4, ensure_ascii=False) + "\n", encoding="utf-8");

def findIndex(services: list[Service], id: int) -> int:
    matches = [i for i, s in enumerate(services) if s.id == id];

    if not matches:
        raise HTTPException(status_code=404, detail="Service not found");

    if len(matches) > 1:
        raise HTTPException(status_code=500, detail=f"Multiple services have id {id}");

    return matches[0];

def getService(id: int) -> Service:
    services = readServices();
    return services[findIndex(services, id)];

def insertService(data: ServiceCreate) -> Service:
    services = readServices();
    service = Service(id=max((s.id for s in services), default=0) + 1, **data.model_dump());

    services.append(service);
    saveServices(services);
    return service;

def updateService(id: int, data: ServiceCreate) -> Service:
    services = readServices();
    index = findIndex(services, id);

    services[index] = Service(id=id, **data.model_dump());
    saveServices(services);
    return services[index];

def deactivateService(id: int) -> Service:
    services = readServices();
    index = findIndex(services, id);

    services[index] = services[index].model_copy(update={"is_active": False});
    saveServices(services);
    return services[index];

def deleteService(id: int) -> Service:
    services = readServices();
    deleted = services.pop(findIndex(services, id));

    saveServices(services);
    return deleted;

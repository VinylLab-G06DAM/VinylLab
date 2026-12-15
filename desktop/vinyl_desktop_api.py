from fastapi import APIRouter, Depends, FastAPI;

from desktop.admin_api import router as admin_router;
from models.admin_auth import require_admin, require_admin_configuration;
from models.vinyl import Vinyl, VinylCreate, VinylUpdate, deleteVinyl, getVinyl, insertVinyl, readVinyls, updateVinyl;

app = FastAPI(title="VinylLab Desktop - Vinyls API", lifespan=require_admin_configuration);
router = APIRouter(dependencies=[Depends(require_admin)]);
app.include_router(admin_router);

NOT_FOUND = {404: {"description": "Vinyl not found"}};

#TEST
@router.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Desktop Vinyls API"};

#GET
@router.get("/vinyls", response_model=list[Vinyl])
def getAll() -> list[Vinyl]:
    """List all vinyls, including inactive ones."""
    return readVinyls();

@router.get("/vinyls/{id}", response_model=Vinyl, responses=NOT_FOUND)
def getOne(id: int) -> Vinyl:
    return getVinyl(id);

#POST
@router.post("/vinyls", status_code=201, response_model=Vinyl)
def postVinyl(v: VinylCreate) -> Vinyl:
    return insertVinyl(v);

#PUT
@router.put("/vinyls/{id}", response_model=Vinyl, responses={**NOT_FOUND, 409: {"description": "Stock changed"}})
def putVinyl(id: int, v: VinylUpdate) -> Vinyl:
    """Replace a vinyl. Send is_active=false to deactivate it without deleting it."""
    return updateVinyl(id, v);

#DELETE
@router.delete("/vinyls/{id}", responses={**NOT_FOUND, 409: {"description": "Vinyl has orders or rentals"}})
def delVinyl(id: int) -> dict[str, object]:
    return {"message": "Vinyl deleted", "vinyl": deleteVinyl(id)};

app.include_router(router);

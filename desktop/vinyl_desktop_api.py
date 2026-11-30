from fastapi import FastAPI;

from models.vinyl import Vinyl, VinylCreate, deleteVinyl, getVinyl, insertVinyl, readVinyls, updateVinyl;

app = FastAPI(title="VinylLab Desktop - Vinyls API");

NOT_FOUND = {404: {"description": "Vinyl not found"}};

#TEST
@app.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Desktop Vinyls API"};

#GET
@app.get("/vinyls", response_model=list[Vinyl])
def getAll() -> list[Vinyl]:
    """List all vinyls, including inactive ones."""
    return readVinyls();

@app.get("/vinyls/{id}", response_model=Vinyl, responses=NOT_FOUND)
def getOne(id: int) -> Vinyl:
    return getVinyl(id);

#POST
@app.post("/vinyls", status_code=201, response_model=Vinyl)
def postVinyl(v: VinylCreate) -> Vinyl:
    return insertVinyl(v);

#PUT
@app.put("/vinyls/{id}", response_model=Vinyl, responses=NOT_FOUND)
def putVinyl(id: int, v: VinylCreate) -> Vinyl:
    """Replace a vinyl. Send is_active=false to deactivate it without deleting it."""
    return updateVinyl(id, v);

#DELETE
@app.delete("/vinyls/{id}", responses=NOT_FOUND)
def delVinyl(id: int) -> dict[str, object]:
    return {"message": "Vinyl deleted", "vinyl": deleteVinyl(id)};

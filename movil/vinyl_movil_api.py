from fastapi import FastAPI, HTTPException;

from models.vinyl import Vinyl, getVinyl, readVinyls;

app = FastAPI(title="VinylLab Mobile - Vinyls API");

NOT_FOUND = {404: {"description": "Vinyl not found or inactive"}};


#TEST
@app.get("/")
def introduction() -> dict[str, str]:
    return {"message": "VinylLab Mobile Vinyls API"};

#GET
@app.get("/vinyls", response_model=list[Vinyl])
def getAll() -> list[Vinyl]:
    """List active vinyls (also those with stock 0, shown as sold out)."""
    return [vinyl for vinyl in readVinyls() if vinyl.is_active];

@app.get("/vinyls/{id}", response_model=Vinyl, responses=NOT_FOUND)
def getOne(id: int) -> Vinyl:
    vinyl = getVinyl(id);

    if not vinyl.is_active:
        raise HTTPException(status_code=404, detail="Vinyl not found");

    return vinyl;

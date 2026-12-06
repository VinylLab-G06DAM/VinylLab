import json;
from datetime import date;
from pathlib import Path;

from fastapi import HTTPException;
from pydantic import BaseModel, ConfigDict, Field, field_validator;

VINYL_DDBB_PATH = Path(__file__).resolve().parent.parent / "ddbb" / "vinyls_ddbb.json";
VINYLS_KEY = "vinyls";
FIRST_LP_YEAR = 1948;

class VinylCreate(BaseModel):
    """Vinyl payload for create/update (the ID is always assigned by the system)."""

    model_config = ConfigDict(str_strip_whitespace=True);

    name:         str = Field(..., min_length=1);
    author:       str = Field(..., min_length=1);
    price:        float = Field(..., ge=0);
    is_active:    bool = True;
    genre:        str | None = Field(default=None, max_length=100);
    release_year: int | None = Field(default=None, ge=FIRST_LP_YEAR);
    cover_url:    str | None = Field(default=None, pattern=r"^https?://");
    stock:        int = Field(default=0, ge=0);
    description:  str | None = Field(default=None, max_length=2000);
    label:        str | None = Field(default=None, max_length=100);
    rental_price: float | None = Field(default=None, ge=0);
    rental_days: int = Field(default=7, gt=0, le=30);
    rental_available: bool = True;

    @field_validator("release_year")
    @classmethod
    def releaseYearNotInFuture(cls, value: int | None) -> int | None:
        if value is not None and value > date.today().year:
            raise ValueError("release_year cannot be in the future");
        return value;

class Vinyl(VinylCreate):
    id: int;

def readVinyls() -> list[Vinyl]:
    if not VINYL_DDBB_PATH.exists():
        return [];

    raw = VINYL_DDBB_PATH.read_text(encoding="utf-8").strip();
    if not raw:
        return [];

    return [Vinyl.model_validate(item) for item in json.loads(raw).get(VINYLS_KEY, [])];

def saveVinyls(vinyls: list[Vinyl]) -> None:
    VINYL_DDBB_PATH.parent.mkdir(parents=True, exist_ok=True);
    data = {VINYLS_KEY: [v.model_dump() for v in vinyls]};
    VINYL_DDBB_PATH.write_text(json.dumps(data, indent=4, ensure_ascii=False) + "\n", encoding="utf-8");

def findIndex(vinyls: list[Vinyl], id: int) -> int:
    matches = [i for i, v in enumerate(vinyls) if v.id == id];

    if not matches:
        raise HTTPException(status_code=404, detail="Vinyl not found");

    if len(matches) > 1:
        raise HTTPException(status_code=500, detail=f"Multiple vinyls have id {id}");

    return matches[0];

def getVinyl(id: int) -> Vinyl:
    vinyls = readVinyls();
    return vinyls[findIndex(vinyls, id)];

def insertVinyl(data: VinylCreate) -> Vinyl:
    vinyls = readVinyls();
    vinyl = Vinyl(id=max((v.id for v in vinyls), default=0) + 1, **data.model_dump());

    vinyls.append(vinyl);
    saveVinyls(vinyls);
    return vinyl;

def updateVinyl(id: int, data: VinylCreate) -> Vinyl:
    vinyls = readVinyls();
    index = findIndex(vinyls, id);

    vinyls[index] = Vinyl(id=id, **data.model_dump());
    saveVinyls(vinyls);
    return vinyls[index];

def deleteVinyl(id: int) -> Vinyl:
    vinyls = readVinyls();
    deleted = vinyls.pop(findIndex(vinyls, id));

    saveVinyls(vinyls);
    return deleted;

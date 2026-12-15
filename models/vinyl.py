import json;
import os
from contextlib import contextmanager
from datetime import date;
from pathlib import Path;

from psycopg import DataError, Error as DatabaseError
from psycopg.errors import ForeignKeyViolation
from fastapi import HTTPException;
from pydantic import BaseModel, ConfigDict, Field, field_validator;

from models.database import database_connection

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


class VinylUpdate(VinylCreate):
    expected_stock: int | None = Field(default=None, ge=0)


VINYL_FIELDS = tuple(VinylCreate.model_fields)
VINYL_COLUMNS = ", ".join(VINYL_FIELDS)


def uses_postgres() -> bool:
    return bool(os.environ.get("VINYLLAB_DATABASE_URL", "").strip())


@contextmanager
def vinyl_connection():
    try:
        with database_connection() as connection:
            yield connection
    except ForeignKeyViolation as error:
        raise HTTPException(status_code=409, detail="Vinyl has orders or rentals; deactivate it instead") from error
    except DataError as error:
        raise HTTPException(status_code=422, detail="Vinyl data exceeds the supported limits") from error
    except (DatabaseError, RuntimeError) as error:
        raise HTTPException(status_code=503, detail="Vinyl catalog is temporarily unavailable") from error


def readVinyls() -> list[Vinyl]:
    if uses_postgres():
        with vinyl_connection() as connection:
            rows = connection.execute(f"SELECT id, {VINYL_COLUMNS} FROM vinyls ORDER BY id").fetchall()
        return [Vinyl.model_validate(row) for row in rows]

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
    if uses_postgres():
        with vinyl_connection() as connection:
            row = connection.execute(f"SELECT id, {VINYL_COLUMNS} FROM vinyls WHERE id = %s", (id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Vinyl not found")
        return Vinyl.model_validate(row)

    vinyls = readVinyls();
    return vinyls[findIndex(vinyls, id)];

def insertVinyl(data: VinylCreate) -> Vinyl:
    if uses_postgres():
        placeholders = ", ".join("%s" for _ in VINYL_FIELDS)
        with vinyl_connection() as connection:
            row = connection.execute(
                f"INSERT INTO vinyls ({VINYL_COLUMNS}) VALUES ({placeholders}) RETURNING id, {VINYL_COLUMNS}",
                tuple(getattr(data, field) for field in VINYL_FIELDS),
            ).fetchone()
            return Vinyl.model_validate(row)

    vinyls = readVinyls();
    vinyl = Vinyl(id=max((v.id for v in vinyls), default=0) + 1, **data.model_dump());

    vinyls.append(vinyl);
    saveVinyls(vinyls);
    return vinyl;

def updateVinyl(id: int, data: VinylUpdate) -> Vinyl:
    values = data.model_dump(exclude={"expected_stock"})
    if uses_postgres():
        with vinyl_connection() as connection:
            current = connection.execute("SELECT stock FROM vinyls WHERE id = %s FOR UPDATE", (id,)).fetchone()
            if current is None:
                raise HTTPException(status_code=404, detail="Vinyl not found")
            _resolve_stock(values, data.expected_stock, current["stock"], "stock" in data.model_fields_set)
            assignments = ", ".join(f"{field} = %s" for field in VINYL_FIELDS)
            row = connection.execute(
                f"UPDATE vinyls SET {assignments} WHERE id = %s RETURNING id, {VINYL_COLUMNS}",
                (*(values[field] for field in VINYL_FIELDS), id),
            ).fetchone()
            return Vinyl.model_validate(row)

    vinyls = readVinyls();
    index = findIndex(vinyls, id);

    _resolve_stock(values, data.expected_stock, vinyls[index].stock, "stock" in data.model_fields_set)
    vinyls[index] = Vinyl(id=id, **values);
    saveVinyls(vinyls);
    return vinyls[index];


def _resolve_stock(values: dict, expected: int | None, current: int, supplied: bool) -> None:
    if not supplied or values["stock"] == expected:
        values["stock"] = current
    elif expected is not None and current != expected:
        raise HTTPException(status_code=409, detail=f"Stock changed to {current} units. Reload the vinyl before adjusting stock.")


def deleteVinyl(id: int) -> Vinyl:
    if uses_postgres():
        with vinyl_connection() as connection:
            row = connection.execute(
                f"DELETE FROM vinyls WHERE id = %s RETURNING id, {VINYL_COLUMNS}", (id,),
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Vinyl not found")
            return Vinyl.model_validate(row)

    vinyls = readVinyls();
    deleted = vinyls.pop(findIndex(vinyls, id));

    saveVinyls(vinyls);
    return deleted;

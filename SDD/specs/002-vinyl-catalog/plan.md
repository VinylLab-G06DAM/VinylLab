# Plan técnico: Catálogo de Vinilos

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Victor
- **Estado:** In Progress

## 1. Resumen
Lógica y acceso a datos en `models/vinyl.py` sobre `ddbb/vinyls_ddbb.json`. Routers en `movil/vinyl_movil_api.py` (lectura) y `desktop/vinyl_desktop_api.py` (CRUD).

## 2. Estado actual
Implementado (issues #7 y #8):
- `ddbb/vinyls_ddbb.json` creado con datos de ejemplo (incluye un vinilo agotado y uno inactivo).
- Rutas REST `/vinyls` con body JSON; el ID lo asigna el sistema (máx + 1) e ignora cualquier `id` enviado.
- `HTTPException(404)` desde el modelo; antes el `404` del detalle se convertía en `500` al capturarse con `except Exception`.
- `is_active` (RF-4) y campos de RF-5 con sus validaciones.
- Fichero vacío o inexistente → lista vacía; IDs duplicados en el fichero → `500` con mensaje explícito.

## 3. Constitution Check
- [x] III. Entidad en su propio archivo
- [x] IV. Acceso a datos vía funciones del modelo
- [x] V. Body JSON en POST/PUT y códigos 201/404
- [x] VIII. Tests en `tests/test_vinyls.py` (CA-1..CA-9)
- [x] IX. Sin dependencias nuevas (validaciones con `Field` de Pydantic)

## 4. Modelo de datos
```python
class VinylCreate(BaseModel):
    name: str = Field(..., min_length=1)
    author: str = Field(..., min_length=1)
    price: float = Field(..., ge=0)
    is_active: bool = True
    # RF-5 (opcionales)
    genre: str | None = Field(default=None, max_length=100)
    release_year: int | None = Field(default=None, ge=1948)    # + validador: <= año actual (RN-6)
    cover_url: str | None = Field(default=None, pattern=r"^https?://")
    stock: int = Field(default=0, ge=0)
    description: str | None = Field(default=None, max_length=2000)
    label: str | None = Field(default=None, max_length=100)

class Vinyl(VinylCreate):
    id: int
```

El límite superior de `release_year` depende del año en curso, por lo que se valida con un `field_validator` y no con una constante.

## 5. Contrato de API
| Cliente | Método | Ruta | Body | Respuesta | Errores |
|---------|--------|------|------|-----------|---------|
| Móvil | GET | `/vinyls` | — | 200 list[Vinyl] (activos, también con `stock = 0`) | — |
| Móvil | GET | `/vinyls/{id}` | — | 200 Vinyl | 404 (inexistente o inactivo) |
| Desktop | GET | `/vinyls` | — | 200 list[Vinyl] | — |
| Desktop | GET | `/vinyls/{id}` | — | 200 Vinyl | 404 |
| Desktop | POST | `/vinyls` | VinylCreate | 201 Vinyl | 422 |
| Desktop | PUT | `/vinyls/{id}` | VinylCreate | 200 Vinyl | 404, 422 |
| Desktop | DELETE | `/vinyls/{id}` | — | 200 `{message, vinyl}` | 404 |

Desactivar un vinilo (RF-4) = `PUT` con `is_active: false`.

> Las rutas antiguas (`/getvinyls`, `/postvinyl/{vinyl}`, ...) se eliminan sin alias: ningún cliente las consume todavía (las apps quedan fuera de alcance) y `POST /postvinyl/{vinyl}` no respetaba el principio V.

## 6. Archivos afectados
- `models/vinyl.py` · `movil/vinyl_movil_api.py` · `desktop/vinyl_desktop_api.py` · `ddbb/vinyls_ddbb.json` · `tests/test_vinyls.py`

## 7. Migración a PostgreSQL (borrador)
```sql
CREATE TABLE vinyls (
    id           SERIAL PRIMARY KEY,
    name         VARCHAR(200)  NOT NULL CHECK (btrim(name) <> ''),
    author       VARCHAR(200)  NOT NULL CHECK (btrim(author) <> ''),
    price        NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    is_active    BOOLEAN       NOT NULL DEFAULT TRUE,
    genre        VARCHAR(100),
    release_year SMALLINT      CHECK (release_year >= 1948),  -- límite superior validado en la API (RN-6)
    cover_url    TEXT          CHECK (cover_url ~ '^https?://'),
    stock        INTEGER       NOT NULL DEFAULT 0 CHECK (stock >= 0),
    description  VARCHAR(2000),
    label        VARCHAR(100)
);
```

## 8. Decisiones
| Decisión | Motivo |
|----------|--------|
| Campos de RF-5 opcionales con valores por defecto | Compatibilidad con datos existentes y con clientes que aún no los envían |
| `stock = 0` no oculta el vinilo | El usuario ve que existe y que está agotado; la visibilidad depende solo de `is_active` |
| Género y sello como texto libre | Evita tablas de catálogo hasta que se necesiten (principio IX) |
| Detalle móvil de un vinilo inactivo → `404` | Coherente con RF-1: el móvil no ve vinilos inactivos |
| Eliminar rutas antiguas sin alias | No hay clientes que las usen; simplifica la API (T032) |

## 9. Riesgos
- Las rutas cambian (`/getvinyls` → `/vinyls`): actualizar `notes.txt` y la colección de Postman (T041).
- Con JSON, dos escrituras simultáneas pueden pisarse (se resuelve al migrar a PostgreSQL).

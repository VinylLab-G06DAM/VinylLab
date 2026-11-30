# Plan técnico: Catálogo de Vinilos

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Victor
- **Estado:** Draft

## 1. Resumen
Lógica y acceso a datos en `models/vinyl.py` sobre `ddbb/vinyls_ddbb.json`. Routers en `movil/vinyl_movil_api.py` (lectura) y `desktop/vinyl_desktop_api.py` (CRUD).

## 2. Estado actual detectado
- `ddbb/vinyls_ddbb.json` **no existe** todavía (lo referencia `VINYL_DDBB_PATH`).
- `POST /postvinyl/{vinyl}` recibe el vinilo como parámetro de path → incumple el principio V (debe ir en el body).
- El ID lo envía el cliente → incumple RN-1.
- `update*/delete*` lanzan `ValueError`; deben traducirse a `404` en el router o lanzar `HTTPException`.
- Falta `is_active` (RF-4).

## 3. Constitution Check
- [x] III. Entidad en su propio archivo
- [x] IV. Acceso a datos vía funciones del modelo
- [ ] V. Body JSON en POST/PUT y códigos 201/404
- [ ] VIII. Tests pendientes

## 4. Modelo de datos
```python
class VinylCreate(BaseModel):
    name: str = Field(..., min_length=1)
    author: str = Field(..., min_length=1)
    price: float = Field(..., ge=0)
    is_active: bool = True

class Vinyl(VinylCreate):
    id: int
```

## 5. Contrato de API (objetivo)
| Cliente | Método | Ruta | Body | Respuesta | Errores |
|---------|--------|------|------|-----------|---------|
| Móvil | GET | `/vinyls` | — | 200 list[Vinyl] (activos) | — |
| Móvil | GET | `/vinyls/{id}` | — | 200 Vinyl | 404 |
| Desktop | GET | `/vinyls` | — | 200 list[Vinyl] | — |
| Desktop | GET | `/vinyls/{id}` | — | 200 Vinyl | 404 |
| Desktop | POST | `/vinyls` | VinylCreate | 201 Vinyl | 422 |
| Desktop | PUT | `/vinyls/{id}` | VinylCreate | 200 Vinyl | 404, 422 |
| Desktop | DELETE | `/vinyls/{id}` | — | 200 | 404 |

> Las rutas actuales (`/getvinyls`, `/postvinyl`, ...) pueden mantenerse temporalmente como alias hasta que móvil/desktop migren.

## 6. Archivos afectados
- `models/vinyl.py` · `movil/vinyl_movil_api.py` · `desktop/vinyl_desktop_api.py` · `ddbb/vinyls_ddbb.json` · `tests/test_vinyls.py`

## 7. Migración a PostgreSQL (borrador)
```sql
CREATE TABLE vinyls (
    id        SERIAL PRIMARY KEY,
    name      VARCHAR(200) NOT NULL,
    author    VARCHAR(200) NOT NULL,
    price     NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);
```

## 8. Riesgos
- Cambiar rutas rompe a quien ya consuma la API → mantener alias durante la transición.

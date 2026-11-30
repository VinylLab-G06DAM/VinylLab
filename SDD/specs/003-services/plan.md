# Plan técnico: Catálogo de Servicios

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Victor
- **Estado:** Draft

## 1. Resumen
Lógica en `models/service.py` sobre `ddbb/services_ddbb.json`. Routers en `movil/service_movil_api.py` y `desktop/service_desktop_api.py`.

## 2. Estado actual detectado
- El modelo ya incluye `is_active` (RF-3 parcialmente cubierto).
- `POST /postservice/{service}` recibe el servicio por path → mover al body (principio V).
- Falta `GET` por ID en móvil y desktop (RF-2).
- El listado móvil debe filtrar inactivos (CA-1).
- `ValueError` en update/delete → traducir a `404`.

## 3. Constitution Check
- [x] III / IV
- [ ] V. Body JSON y códigos 201/404
- [ ] VIII. Tests pendientes

## 4. Modelo de datos
```python
class ServiceCreate(BaseModel):
    name: str = Field(..., min_length=1)
    description: str = ""
    price: float = Field(..., ge=0)
    is_active: bool = True

class Service(ServiceCreate):
    id: int
```

## 5. Contrato de API (objetivo)
| Cliente | Método | Ruta | Body | Respuesta | Errores |
|---------|--------|------|------|-----------|---------|
| Móvil | GET | `/services` | — | 200 list[Service] (activos) | — |
| Móvil | GET | `/services/{id}` | — | 200 Service | 404 |
| Desktop | GET | `/services` | — | 200 list[Service] | — |
| Desktop | GET | `/services/{id}` | — | 200 Service | 404 |
| Desktop | POST | `/services` | ServiceCreate | 201 Service | 422 |
| Desktop | PUT | `/services/{id}` | ServiceCreate | 200 Service | 404, 422 |
| Desktop | PATCH | `/services/{id}/deactivate` | — | 200 Service | 404 |
| Desktop | DELETE | `/services/{id}` | — | 200 | 404 |

## 6. Archivos afectados
- `models/service.py` · `movil/service_movil_api.py` · `desktop/service_desktop_api.py` · `tests/test_services.py`

## 7. Migración a PostgreSQL (borrador)
```sql
CREATE TABLE services (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(150) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);
```

## 8. Riesgos
- Borrar servicios con reservas rompe la integridad referencial (RN-4).

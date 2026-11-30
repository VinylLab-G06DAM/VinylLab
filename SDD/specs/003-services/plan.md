# Plan técnico: Catálogo de Servicios

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Victor
- **Estado:** Done

## 1. Resumen
Lógica en `models/service.py` sobre `ddbb/services_ddbb.json`. Routers en `movil/service_movil_api.py` y `desktop/service_desktop_api.py`.

## 2. Estado actual
Implementado (issues #11 y #12):
- Rutas REST `/services` con body JSON; el ID lo asigna el sistema (máx + 1) e ignora el `id` enviado.
- `GET /services/{id}` en móvil (`404` si está inactivo) y desktop; listado móvil solo con activos.
- `duration_minutes` (RF-4) y `PATCH /services/{id}/deactivate`.
- `HTTPException(404)` desde el modelo; `DELETE` → `409` si el servicio tiene reservas (RN-4).
- `ddbb/services_ddbb.json` con 6 servicios de ejemplo cuyas duraciones coinciden con las reservas existentes (el 3 está inactivo y sin reservas).
- Rutas antiguas (`/getallservices`, `/postservice/{service}`, ...) eliminadas sin alias, igual que en vinilos.
- CA-6 (issue #13): `checkService` en `models/reservation.py` se ejecuta al crear y editar reservas. Servicio inexistente → `404`; servicio inactivo → `400` en reservas nuevas o al cambiar a ese servicio. Las reservas existentes de un servicio desactivado después se pueden seguir editando o cancelando.

## 3. Constitution Check
- [x] III / IV
- [x] V. Body JSON y códigos 201/404/409
- [x] VIII. Tests en `tests/test_services.py` (CA-1..CA-9)
- [x] II. La comprobación de reservas (RN-4) usa una función de `models/reservation.py`, sin duplicar lógica

## 4. Modelo de datos
```python
class ServiceCreate(BaseModel):
    name: str = Field(..., min_length=1)
    description: str = ""
    price: float = Field(..., ge=0)
    duration_minutes: int = Field(..., gt=0, le=1440)   # RF-4, RN-5
    is_active: bool = True

class Service(ServiceCreate):
    id: int
```

RN-4: `models/reservation.py` expone `serviceHasReservations(service_id) -> bool` (cualquier estado). El router de desktop la llama antes de `deleteService` y responde `409` si devuelve `True`. Se llama desde el router y no desde `models/service.py` para evitar una importación circular, porque la spec 004 hará que `models/reservation.py` importe `models/service.py` para validar la duración.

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
| Desktop | DELETE | `/services/{id}` | — | 200 | 404, 409 (tiene reservas) |

## 6. Archivos afectados
- `models/service.py` · `models/reservation.py` (`serviceHasReservations`) · `movil/service_movil_api.py` · `desktop/service_desktop_api.py` · `tests/test_services.py`

## 7. Migración a PostgreSQL (borrador)
```sql
CREATE TABLE services (
    id               SERIAL PRIMARY KEY,
    name             VARCHAR(150) NOT NULL,
    description      TEXT NOT NULL DEFAULT '',
    price            NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
    is_active        BOOLEAN NOT NULL DEFAULT TRUE
);
```
RN-4 en base de datos: `reservations.service_id REFERENCES services(id) ON DELETE RESTRICT` (ver plan de 004), así que PostgreSQL también impide borrar un servicio con reservas.

## 8. Decisiones
| Decisión | Motivo |
|----------|--------|
| Duración fija por servicio | Simplifica la agenda: el cliente elige solo la hora de inicio |
| Bloquear el borrado con reservas de cualquier estado | Conserva el historial íntegro; desactivar cubre el caso de retirar el servicio |
| Límite de 1440 minutos | Una reserva tiene una sola `reservation_date` |

## 9. Riesgos
- Si se cambia `duration_minutes`, las reservas antiguas quedan con otra duración (aceptado, RN-6).

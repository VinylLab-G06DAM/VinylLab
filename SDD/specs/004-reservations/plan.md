# Plan técnico: Reservas y Agenda

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Eric
- **Estado:** In Progress

## 1. Resumen
Lógica centralizada en `models/reservation.py` (`checkSlot`, `insertReservation`, `updateReservation`, `deleteReservation`) sobre `ddbb/reservations_ddbb.json`. Routers en `movil/reservation_movil_api.py` y `desktop/reservation_desktop_api.py`.

## 2. Estado actual detectado
- `checkSlot` ya implementa RN-1, RN-2, RN-3 y CA-6 (excluye su propio ID); adyacencia permitida.
- Móvil ya valida que el cliente existe y devuelve `403` si se modifica una reserva de otro cliente; solo permite pasar a `CANCELLED`.
- Validación del servicio hecha (`checkService`: inexistente → `404`, inactivo → `400`, ver 003). Falta validar la existencia del cliente en desktop (RN-4).
- Falta validar que la duración coincida con `duration_minutes` del servicio (RN-8, depende de 003).
- Falta validar `status` contra la lista de RN-5 (usar `Literal`/`Enum`).
- Desktop `GET /getreservations` aún no tiene filtros `date`/`client_id` (RF-3).

## 3. Constitution Check
- [x] II. Regla de solape centralizada en `models/`
- [x] V. `201`, `400`, `404`, `409`
- [x] VII. Regla de consistencia de reservas
- [ ] VIII. Tests pendientes

## 4. Modelo de datos
```python
ReservationStatus = Literal["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"]

class Reservation(BaseModel):
    id: int = 0
    client_id: int
    service_id: int
    reservation_date: date
    starts_at: time
    ends_at: time
    status: ReservationStatus = "PENDING"
    notes: str | None = None
```

## 5. Contrato de API
| Cliente | Método | Ruta | Query/Body | Respuesta | Errores |
|---------|--------|------|------------|-----------|---------|
| Móvil | GET | `/getreservations` | `?client_id=` | 200 list | 404 |
| Móvil | POST | `/postreservation` | Reservation | 201 | 400, 404, 409 |
| Móvil | PUT | `/putreservation/{id}` | Reservation | 200 | 400, 403, 404, 409 |
| Desktop | GET | `/getreservations` | `?date=&client_id=` | 200 list | — |
| Desktop | GET | `/getreservations/{id}` | — | 200 | 404 |
| Desktop | POST | `/postreservation` | Reservation | 201 | 400, 404, 409 |
| Desktop | PUT | `/putreservation/{id}` | Reservation | 200 | 400, 404, 409 |
| Desktop | DELETE | `/deletereservation/{id}` | — | 200 | 404 |

## 6. Archivos afectados
- `models/reservation.py` · `movil/reservation_movil_api.py` · `desktop/reservation_desktop_api.py` · `tests/test_reservations.py`

## 7. Decisiones
| Decisión | Motivo |
|----------|--------|
| Cancelar = `status CANCELLED` (no borrar) | Mantener historial del cliente |
| Intervalos semiabiertos `[inicio, fin)` | Permite reservas adyacentes |

## 8. Migración a PostgreSQL (borrador)
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE reservations (
    id               SERIAL PRIMARY KEY,
    client_id        INT REFERENCES users(id) ON DELETE SET NULL, -- NULL si el cliente fue borrado (RN-4 de 001)
    service_id       INT NOT NULL REFERENCES services(id) ON DELETE RESTRICT, -- no se borra un servicio con reservas (RN-4 de 003)
    reservation_date DATE NOT NULL,
    starts_at        TIME NOT NULL,
    ends_at          TIME NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING','CONFIRMED','CANCELLED','COMPLETED')),
    notes            TEXT,
    CHECK (starts_at < ends_at),
    EXCLUDE USING gist (
        tsrange(reservation_date + starts_at, reservation_date + ends_at) WITH &&
    ) WHERE (status IN ('PENDING','CONFIRMED'))
);
```

## 9. Riesgos
- Condiciones de carrera con escrituras concurrentes al JSON (mitigado en PostgreSQL con la restricción `EXCLUDE`).

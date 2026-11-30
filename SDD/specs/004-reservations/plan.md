# Plan técnico: Reservas y Agenda

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Eric
- **Estado:** In Progress

## 1. Resumen
Lógica centralizada en `models/reservation.py` (`checkSlot`, `insertReservation`, `updateReservation`, `deleteReservation`) sobre `ddbb/reservations_ddbb.json`. Routers en `movil/reservation_movil_api.py` y `desktop/reservation_desktop_api.py`.

## 2. Estado actual detectado
- `checkSlot` ya implementa RN-1, RN-2, RN-3, RN-6 (solape global, sin mirar el servicio) y CA-6 (excluye su propio ID); adyacencia permitida.
- Móvil ya valida que el cliente existe y devuelve `403` si se modifica una reserva de otro cliente; solo permite pasar a `CANCELLED`.
- Validación del servicio hecha (`checkService`: inexistente → `404`, inactivo → `400`, ver 003). Falta validar la existencia del cliente en desktop (RN-4).
- Falta validar que la duración coincida con `duration_minutes` del servicio (RN-8, depende de 003).
- Falta validar `status` contra la lista de RN-5 (usar `Literal`/`Enum`).
- Desktop `GET /getreservations` aún no tiene filtros `date`/`client_id` (RF-3).
- Falta `checkSchedule` (RN-7): días, horario y fechas pasadas.

RN-7 en `models/reservation.py`:
```python
OPENING_TIME, CLOSING_TIME = time(10, 0), time(20, 0)
CLOSED_WEEKDAYS = {6}  # domingo (date.weekday())

def checkSchedule(r: Reservation, previous: Reservation | None = None) -> None:
    moved = previous is None or (previous.reservation_date, previous.starts_at, previous.ends_at) != (r.reservation_date, r.starts_at, r.ends_at)
    if not moved:
        return  # cambiar solo el estado/notas de una reserva (aunque sea pasada) está permitido
    if r.reservation_date.weekday() in CLOSED_WEEKDAYS: 400
    if r.starts_at < OPENING_TIME or r.ends_at > CLOSING_TIME: 400
    if datetime.combine(r.reservation_date, r.starts_at) < datetime.now(): 400
```
Se llama en `insertReservation` y `updateReservation`, antes de `checkSlot`. `datetime.now()` usa la hora local del servidor.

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
| Solape global (RN-6) | Un único estudio: un servicio ocupa el local entero |
| Validar RN-7 solo si cambian fecha u hora | Permite cerrar (`COMPLETED`) o cancelar reservas pasadas sin bloquearlas |
| Fechas pasadas solo en la API, no en SQL | `now()` no puede usarse en un `CHECK` de forma fiable |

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
    CHECK (starts_at >= TIME '10:00' AND ends_at <= TIME '20:00'),  -- RN-7: horario
    CHECK (EXTRACT(ISODOW FROM reservation_date) <> 7),             -- RN-7: domingo cerrado
    EXCLUDE USING gist (                                             -- RN-6: solape global
        tsrange(reservation_date + starts_at, reservation_date + ends_at) WITH &&
    ) WHERE (status IN ('PENDING','CONFIRMED'))
);
```
La regla de fechas pasadas de RN-7 se valida en la API, no en SQL.

## 9. Riesgos
- Condiciones de carrera con escrituras concurrentes al JSON (mitigado en PostgreSQL con la restricción `EXCLUDE`).

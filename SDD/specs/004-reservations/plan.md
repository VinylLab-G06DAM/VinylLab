# Plan técnico: Reservas y Agenda

- **Spec:** [spec.md](./spec.md)
- **Responsable:** Eric
- **Estado:** In Progress

## 1. Resumen
Lógica centralizada en `models/reservation.py` (`checkSlot`, `insertReservation`, `updateReservation`, `deleteReservation`) sobre `ddbb/reservations_ddbb.json`. Routers en `movil/reservation_movil_api.py` y `desktop/reservation_desktop_api.py`.

## 2. Estado actual
Implementado (issues #15 y #16) en `models/reservation.py`:
- `validateReservation()` se ejecuta en `insertReservation` y `updateReservation`, en este orden:
  1. `checkClient`: el cliente existe al crear o al cambiar de cliente (RN-4) → `404`.
  2. `checkService`: servicio inexistente → `404`; inactivo → `400` (CA-6 de 003).
  3. RN-1: `starts_at < ends_at` → `400`.
  4. `checkSchedule`, **solo si cambian fecha, horas o servicio**: domingo, fuera de 10:00–20:00, inicio en el pasado (RN-7) o duración distinta de `duration_minutes` (RN-8) → `400`.
  5. `checkSlot`: solape global entre reservas activas (RN-2, RN-3, RN-6) → `409`.
- `status` tipado con `Literal` (RN-5) → valores desconocidos dan `422`.
- `now()` envuelve `datetime.now()` (hora local del servidor) para poder fijarla en los tests.
- Desktop `GET /getreservations?date=&client_id=` con filtros opcionales (RF-3) y `getReservation()` para el detalle.
- Móvil mantiene sus reglas: `403` si la reserva es de otro cliente, solo puede cancelar, y las reservas nuevas siempre son `PENDING`.
- Validar solo cuando la reserva se reprograma permite cancelar o cerrar reservas pasadas, de clientes borrados o de servicios desactivados después.
- Datos: se añade la usuaria 3 (`lucia@vinyllab.com`) a `ddbb/users_ddbb.json` y `sql/dml/01_users.sql`, porque las reservas de ejemplo 3 y 6 la referenciaban sin existir.

## 3. Constitution Check
- [x] II. Regla de solape centralizada en `models/`
- [x] V. `201`, `400`, `404`, `409`
- [x] VII. Regla de consistencia de reservas
- [x] VIII. Tests en `tests/test_reservations.py` (CA-1..CA-12)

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

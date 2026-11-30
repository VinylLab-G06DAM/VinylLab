# Tareas: Reservas y Agenda

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Clarificación
- [x] T001 Resolver RN-6 (solape global o por servicio) y RN-7 (horario, fechas pasadas). → solape global; lunes a sábado de 10:00 a 20:00; sin reservas en el pasado.

## Fase 2 — Tests primero
- [x] T010 [P] Test crear reserva válida → 201 PENDING (CA-1)
- [x] T011 [P] Test rango horario inválido → 400 (CA-2)
- [x] T012 [P] Test solape con reserva activa → 409, también entre servicios distintos (CA-3, CA-12)
- [x] T013 [P] Test franja de reserva cancelada disponible → 201 (CA-4)
- [x] T014 [P] Test filtros `date` y `client_id` (CA-5)
- [x] T015 [P] Test actualizar sin conflicto consigo misma → 200 (CA-6)
- [x] T016 [P] Test ID inexistente → 404 (CA-7)
- [x] T017 [P] Test cliente/servicio inexistente o servicio inactivo (CA-8)
- [x] T018 [P] Test duración distinta de `duration_minutes` del servicio → 400 (CA-9)
- [x] T019 [P] Test domingo, fuera de horario y fechas pasadas → 400; cambiar estado de una reserva pasada → 200 (CA-10, CA-11)

## Fase 3 — Modelo y datos
- [x] T020 Modelo `Reservation` y persistencia JSON
- [x] T021 `checkSlot` con RN-1, RN-2, RN-3
- [x] T022 Tipar `status` con `Literal` (RN-5)
- [x] T023 Validar existencia de cliente y servicio activo (RN-4) — `checkClient` + `checkService`
- [x] T024 Validar que la duración coincide con `duration_minutes` del servicio (RN-8)
- [x] T025 `checkSchedule` (RN-7): domingo, horario 10:00–20:00 y fechas pasadas, solo si cambian fecha u hora

## Fase 4 — Endpoints
- [x] T030 Endpoints móviles (listar, crear, actualizar)
- [x] T031 Endpoints desktop (CRUD)
- [x] T032 Añadir filtros `date` y `client_id` en desktop `GET /getreservations`

## Fase 5 — Validación y documentación
- [x] T040 Ejecutar `pytest` y marcar CA cumplidos (CA-1..CA-12)
- [x] T041 Actualizar `/docs` y colección Postman → `docs/openapi/*_reservations.openapi.json`, `docs/postman/004_reservations.postman_collection.json`, `notes.txt`
- [x] T042 Script DDL/DML de `reservations` (con `EXCLUDE` y `CHECK` de horario) en `sql/` → `sql/ddl/04_reservations.sql`, `sql/dml/04_reservations.sql`
- [x] T043 Estado de la spec → `Done`

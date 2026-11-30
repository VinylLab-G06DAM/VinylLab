# Tareas: Reservas y Agenda

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Clarificación
- [x] T001 Resolver RN-6 (solape global o por servicio) y RN-7 (horario, fechas pasadas). → solape global; lunes a sábado de 10:00 a 20:00; sin reservas en el pasado.

## Fase 2 — Tests primero
- [ ] T010 [P] Test crear reserva válida → 201 PENDING (CA-1)
- [ ] T011 [P] Test rango horario inválido → 400 (CA-2)
- [ ] T012 [P] Test solape con reserva activa → 409, también entre servicios distintos (CA-3, CA-12)
- [ ] T013 [P] Test franja de reserva cancelada disponible → 201 (CA-4)
- [ ] T014 [P] Test filtros `date` y `client_id` (CA-5)
- [ ] T015 [P] Test actualizar sin conflicto consigo misma → 200 (CA-6)
- [ ] T016 [P] Test ID inexistente → 404 (CA-7)
- [ ] T017 [P] Test cliente/servicio inexistente o servicio inactivo (CA-8)
- [ ] T018 [P] Test duración distinta de `duration_minutes` del servicio → 400 (CA-9)
- [ ] T019 [P] Test domingo, fuera de horario y fechas pasadas → 400; cambiar estado de una reserva pasada → 200 (CA-10, CA-11)

## Fase 3 — Modelo y datos
- [x] T020 Modelo `Reservation` y persistencia JSON
- [x] T021 `checkSlot` con RN-1, RN-2, RN-3
- [ ] T022 Tipar `status` con `Literal` (RN-5)
- [ ] T023 Validar existencia de cliente y servicio activo (RN-4) — depende de specs 001 y 003. _(Parte del servicio hecha en #13 con `checkService`; falta validar el cliente en desktop)_
- [ ] T024 Validar que la duración coincide con `duration_minutes` del servicio (RN-8) — depende de 003
- [ ] T025 `checkSchedule` (RN-7): domingo, horario 10:00–20:00 y fechas pasadas, solo si cambian fecha u hora

## Fase 4 — Endpoints
- [x] T030 Endpoints móviles (listar, crear, actualizar)
- [x] T031 Endpoints desktop (CRUD)
- [ ] T032 Añadir filtros `date` y `client_id` en desktop `GET /getreservations`

## Fase 5 — Validación y documentación
- [ ] T040 Ejecutar `pytest` y marcar CA cumplidos
- [ ] T041 Actualizar `/docs` y colección Postman
- [ ] T042 Script DDL/DML de `reservations` (con `EXCLUDE` y `CHECK` de horario) en `sql/`
- [ ] T043 Estado de la spec → `Done`

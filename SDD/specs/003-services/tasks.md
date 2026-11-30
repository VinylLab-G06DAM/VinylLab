# Tareas: Catálogo de Servicios

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Clarificación
- [x] T001 Resolver RF-4 (duración) y RN-4 (borrado con reservas). → duración fija `duration_minutes`; borrar con reservas → `409`.

## Fase 2 — Tests primero
- [ ] T010 [P] Test listado móvil solo activos (CA-1)
- [ ] T011 [P] Test detalle existente/inexistente (CA-2)
- [ ] T012 [P] Test crear con body JSON → 201 (CA-3)
- [ ] T013 [P] Test validación → 422 (CA-4)
- [ ] T014 [P] Test update/delete inexistente → 404 (CA-5)
- [ ] T015 [P] Test validación de `duration_minutes` → 422 (CA-7)
- [ ] T016 [P] Test borrar servicio con reservas → 409; sin reservas → 200 (CA-8, CA-9)

## Fase 3 — Modelo y datos
- [x] T020 Campo `is_active` en `Service`
- [ ] T021 `ServiceCreate` con validaciones (incluido `duration_minutes`) e ID automático
- [ ] T022 `serviceHasReservations(service_id)` en `models/reservation.py` (RN-4)

## Fase 4 — Endpoints
- [ ] T030 Móvil: listado filtrado y detalle por ID
- [ ] T031 Desktop: CRUD con body JSON, detalle por ID y desactivación
- [ ] T032 Traducir errores a `404`
- [ ] T033 Desktop: `DELETE /services/{id}` → `409` si el servicio tiene reservas (CA-8)

## Fase 5 — Validación y documentación
- [ ] T040 Ejecutar `pytest` y marcar CA cumplidos
- [ ] T041 Actualizar `/docs` y colección Postman
- [ ] T042 Script DDL/DML de `services` en `sql/`
- [ ] T043 Estado de la spec → `Done`

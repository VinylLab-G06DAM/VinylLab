# Tareas: Catálogo de Servicios

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Clarificación
- [x] T001 Resolver RF-4 (duración) y RN-4 (borrado con reservas). → duración fija `duration_minutes`; borrar con reservas → `409`.

## Fase 2 — Tests primero
- [x] T010 [P] Test listado móvil solo activos (CA-1)
- [x] T011 [P] Test detalle existente/inexistente (CA-2)
- [x] T012 [P] Test crear con body JSON → 201 (CA-3)
- [x] T013 [P] Test validación → 422 (CA-4)
- [x] T014 [P] Test update/delete inexistente → 404 (CA-5)
- [x] T015 [P] Test validación de `duration_minutes` → 422 (CA-7)
- [x] T016 [P] Test borrar servicio con reservas → 409; sin reservas → 200 (CA-8, CA-9)

## Fase 3 — Modelo y datos
- [x] T020 Campo `is_active` en `Service`
- [x] T021 `ServiceCreate` con validaciones (incluido `duration_minutes`) e ID automático
- [x] T022 `serviceHasReservations(service_id)` en `models/reservation.py` (RN-4)

## Fase 4 — Endpoints
- [x] T030 Móvil: listado filtrado y detalle por ID
- [x] T031 Desktop: CRUD con body JSON, detalle por ID y desactivación
- [x] T032 Traducir errores a `404`
- [x] T033 Desktop: `DELETE /services/{id}` → `409` si el servicio tiene reservas (CA-8)

## Fase 5 — Validación y documentación
- [x] T040 Ejecutar `pytest` y marcar CA cumplidos (CA-1..CA-9; CA-6 con `checkService` en `models/reservation.py`)
- [x] T041 Actualizar `/docs` y colección Postman → `docs/openapi/*_services.openapi.json`, `docs/postman/003_services.postman_collection.json`, `notes.txt`
- [x] T042 Script DDL/DML de `services` en `sql/` → `sql/ddl/03_services.sql`, `sql/dml/03_services.sql`
- [x] T043 Estado de la spec → `Done`

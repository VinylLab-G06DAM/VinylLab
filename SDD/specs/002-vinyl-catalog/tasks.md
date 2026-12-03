# Tareas: Catálogo de Vinilos

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Preparación
- [x] T001 Resolver RF-5 (campos adicionales) con el equipo. → `genre`, `release_year`, `cover_url`, `stock`, `description`, `label` opcionales; `stock = 0` visible en móvil.
- [x] T002 Crear `ddbb/vinyls_ddbb.json` con `{"vinyls": []}` y datos de ejemplo (incluyendo los campos de RF-5).

## Fase 2 — Tests primero
- [x] T010 [P] Test listado móvil solo activos (CA-1)
- [x] T011 [P] Test detalle existente/inexistente → 200/404 (CA-2)
- [x] T012 [P] Test crear con body JSON → 201 e ID asignado (CA-3)
- [x] T013 [P] Test validación de precio/campos → 422 (CA-4)
- [x] T014 [P] Test update/delete inexistente → 404 (CA-5)
- [x] T015 [P] Test desactivar oculta en móvil (CA-6)
- [x] T016 [P] Test valores por defecto de RF-5 (CA-7)
- [x] T017 [P] Test validación de `stock`, `release_year` y `cover_url` → 422 (CA-8)
- [x] T018 [P] Test vinilo activo con `stock = 0` visible en móvil (CA-9)

## Fase 3 — Modelo y datos
- [x] T020 Añadir `VinylCreate`, `is_active`, campos de RF-5 y validaciones (`min_length`, `ge`, `max_length`, `pattern`, validador de año)
- [x] T021 Asignar ID automático en `insertVinyl` (máx + 1)
- [x] T022 Tratar fichero vacío/inexistente como lista vacía

## Fase 4 — Endpoints
- [x] T030 Móvil: `GET /vinyls`, `GET /vinyls/{id}` con filtro de activos
- [x] T031 Desktop: CRUD con body JSON y códigos 201/404
- [x] T032 Mantener alias de las rutas antiguas (opcional) → descartado: ningún cliente las usa (ver plan §8)

## Fase 5 — Validación y documentación
- [x] T040 Ejecutar `pytest` y marcar CA cumplidos (CA-1..CA-9)
- [x] T041 Actualizar `/docs`, colección Postman y [../../../notes.txt](../../../notes.txt) → `docs/openapi/*_vinyls.openapi.json`, `docs/postman/002_vinyl_catalog.postman_collection.json`
- [x] T042 Script DDL/DML de `vinyls` en `sql/` → `sql/ddl/02_vinyls.sql`, `sql/dml/02_vinyls.sql`
- [x] T043 Estado de la spec → `Done`

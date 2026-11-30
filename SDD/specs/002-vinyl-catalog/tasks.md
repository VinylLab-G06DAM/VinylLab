# Tareas: Catálogo de Vinilos

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Preparación
- [x] T001 Resolver RF-5 (campos adicionales) con el equipo. → `genre`, `release_year`, `cover_url`, `stock`, `description`, `label` opcionales; `stock = 0` visible en móvil.
- [ ] T002 Crear `ddbb/vinyls_ddbb.json` con `{"vinyls": []}` y datos de ejemplo (incluyendo los campos de RF-5).

## Fase 2 — Tests primero
- [ ] T010 [P] Test listado móvil solo activos (CA-1)
- [ ] T011 [P] Test detalle existente/inexistente → 200/404 (CA-2)
- [ ] T012 [P] Test crear con body JSON → 201 e ID asignado (CA-3)
- [ ] T013 [P] Test validación de precio/campos → 422 (CA-4)
- [ ] T014 [P] Test update/delete inexistente → 404 (CA-5)
- [ ] T015 [P] Test desactivar oculta en móvil (CA-6)
- [ ] T016 [P] Test valores por defecto de RF-5 (CA-7)
- [ ] T017 [P] Test validación de `stock`, `release_year` y `cover_url` → 422 (CA-8)
- [ ] T018 [P] Test vinilo activo con `stock = 0` visible en móvil (CA-9)

## Fase 3 — Modelo y datos
- [ ] T020 Añadir `VinylCreate`, `is_active`, campos de RF-5 y validaciones (`min_length`, `ge`, `max_length`, `pattern`, validador de año)
- [ ] T021 Asignar ID automático en `insertVinyl` (máx + 1)
- [ ] T022 Tratar fichero vacío/inexistente como lista vacía

## Fase 4 — Endpoints
- [ ] T030 Móvil: `GET /vinyls`, `GET /vinyls/{id}` con filtro de activos
- [ ] T031 Desktop: CRUD con body JSON y códigos 201/404
- [ ] T032 Mantener alias de las rutas antiguas (opcional)

## Fase 5 — Validación y documentación
- [ ] T040 Ejecutar `pytest` y marcar CA cumplidos
- [ ] T041 Actualizar `/docs`, colección Postman y [../../../notes.txt](../../../notes.txt)
- [ ] T042 Script DDL/DML de `vinyls` en `sql/`
- [ ] T043 Estado de la spec → `Done`

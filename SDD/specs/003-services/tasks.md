# Tareas: Catálogo de Servicios

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Clarificación
- [ ] T001 Resolver RF-4 (duración) y RN-4 (borrado con reservas).

## Fase 2 — Tests primero
- [ ] T010 [P] Test listado móvil solo activos (CA-1)
- [ ] T011 [P] Test detalle existente/inexistente (CA-2)
- [ ] T012 [P] Test crear con body JSON → 201 (CA-3)
- [ ] T013 [P] Test validación → 422 (CA-4)
- [ ] T014 [P] Test update/delete inexistente → 404 (CA-5)

## Fase 3 — Modelo y datos
- [x] T020 Campo `is_active` en `Service`
- [ ] T021 `ServiceCreate` con validaciones e ID automático

## Fase 4 — Endpoints
- [ ] T030 Móvil: listado filtrado y detalle por ID
- [ ] T031 Desktop: CRUD con body JSON, detalle por ID y desactivación
- [ ] T032 Traducir errores a `404`

## Fase 5 — Validación y documentación
- [ ] T040 Ejecutar `pytest` y marcar CA cumplidos
- [ ] T041 Actualizar `/docs` y colección Postman
- [ ] T042 Script DDL/DML de `services` en `sql/`
- [ ] T043 Estado de la spec → `Done`

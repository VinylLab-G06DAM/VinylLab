# Tareas: Usuarios y Clientes

- **Spec:** [spec.md](./spec.md) · **Plan:** [plan.md](./plan.md)

## Fase 1 — Clarificación
- [x] T001 Resolver RF-7 (token de login) y RN-4 (borrado vs. desactivación) con el equipo. → JWT; borrar cliente cancela sus reservas activas.

## Fase 2 — Tests primero
- [x] T010 [P] Test registro válido → 201 sin contraseña (CA-1, CA-8)
- [x] T011 [P] Test email duplicado → 409 (CA-2)
- [x] T012 [P] Test login correcto/incorrecto → 200/401 (CA-3) — la parte del token se cubre en T017/T033
- [x] T013 [P] Test cliente inexistente en desktop → 404; otro ID en móvil → 403 (CA-4)
- [x] T014 [P] Test editar perfil con email ajeno → 409 (CA-5)
- [x] T015 [P] Test cambio de contraseña con actual incorrecta → 401 (CA-6)
- [x] T016 [P] Test CRUD de clientes en desktop (CA-7)
- [x] T017 [P] Test endpoints `/users/{user_id}` sin token, inválido o caducado → 401 (CA-9)
- [x] T018 [P] Test token de otro usuario → 403 (CA-10)
- [ ] T019 [P] Test borrar cliente cancela solo sus reservas activas (CA-11)

## Fase 3 — Modelo y datos
- [x] T020 Modelos `UserPublic`, `UserRecord`, `UserRegister`, `UserLogin`, `UserProfileUpdate`
- [x] T021 Hash y verificación de contraseñas (PBKDF2)
- [x] T022 Usar un fichero JSON temporal en los tests (no tocar `ddbb/` real)
- [x] T023 Añadir `PyJWT` a `requirements.txt` y helpers de creación/validación de token con `VINYLLAB_JWT_SECRET` (RF-7, RN-5)
- [ ] T024 `cancelActiveReservationsByClient(client_id)` en `models/reservation.py` (RN-4)

## Fase 4 — Endpoints
- [x] T030 Endpoints móviles de registro, login, perfil y contraseña
- [x] T031 CRUD de clientes en desktop
- [x] T032 Aplicar RN-3 (inactivo no puede iniciar sesión → 401)
- [x] T033 Login devuelve `LoginResponse` con `access_token` (CA-3)
- [x] T034 Dependencia `get_current_user` y proteger `/users/{user_id}` (CA-9, CA-10)
- [ ] T035 `DELETE /clients/{client_id}` cancela las reservas activas del cliente (CA-11)

## Fase 5 — Validación y documentación
- [x] T040 Ejecutar `pytest` y marcar los CA cumplidos en la spec (CA-1, CA-2, CA-4..CA-8)
- [x] T041 Revisar `/docs` y añadir peticiones a la colección de Postman → `docs/postman/001_users_clients.postman_collection.json`, `docs/openapi/`
- [x] T042 Script DDL/DML de `users` en `sql/` → `sql/ddl/01_users.sql`, `sql/dml/01_users.sql`
- [ ] T043 Estado de la spec → `Done` _(bloqueada: faltan T019, T024 y T035 para CA-11)_

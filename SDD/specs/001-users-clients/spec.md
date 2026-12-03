# Feature Spec: Usuarios y Clientes

- **ID:** 001-users-clients
- **Responsable:** Qingfei
- **Estado:** In Progress
- **Clientes afectados:** Móvil (usuario) / Desktop (gestión de clientes)

## 1. Contexto y objetivo
Los clientes de VinylLab necesitan una cuenta para reservar servicios desde la app móvil, y el administrador necesita gestionar la cartera de clientes desde escritorio.

## 2. Historias de usuario
- **HU-1** — Como visitante, quiero registrarme con nombre, email y contraseña para poder reservar.
- **HU-2** — Como usuario, quiero iniciar sesión con email y contraseña.
- **HU-3** — Como usuario, quiero consultar y editar mi perfil (nombre, email, teléfono, avatar).
- **HU-4** — Como usuario, quiero cambiar mi contraseña.
- **HU-5** — Como administrador, quiero listar, consultar, crear, editar y eliminar clientes.

## 3. Requisitos funcionales
- **RF-1:** El sistema DEBE registrar usuarios con `name`, `email`, `password` y opcionalmente `phone` y `avatar`.
- **RF-2:** El sistema DEBE autenticar por email + contraseña.
- **RF-3:** El sistema DEBE permitir consultar y actualizar parcialmente el perfil.
- **RF-4:** El sistema DEBE permitir cambiar la contraseña verificando la actual.
- **RF-5:** El administrador DEBE disponer de CRUD completo de clientes.
- **RF-6:** Ninguna respuesta DEBE incluir la contraseña ni su hash.
- **RF-7:** El login DEBE devolver un token JWT de acceso junto con los datos públicos del usuario. Los endpoints móviles `/users/{user_id}` (consulta, edición y cambio de contraseña) DEBEN exigir ese token y solo permitir operar sobre el propio usuario.

## 4. Reglas de negocio
- **RN-1:** El email es único (comparación sin distinguir mayúsculas).
- **RN-2:** Contraseña mínima de 4 caracteres.
- **RN-3:** Un usuario inactivo (`is_active = false`) no puede iniciar sesión.
- **RN-4:** Se puede borrar un cliente aunque tenga reservas activas. Al borrarlo, todas sus reservas `PENDING` o `CONFIRMED` pasan a `CANCELLED`; las `CANCELLED` y `COMPLETED` se conservan sin cambios como historial.
- **RN-5:** El token JWT caduca a los 60 minutos. Un token ausente, inválido o caducado → `401`; un token válido de otro usuario → `403`.
- **RN-6:** Cambiar la contraseña invalida los tokens anteriores. Un token de una cuenta eliminada no puede reutilizarse aunque se vuelva a asignar su ID.

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| User/Client | id, name, email, phone, avatar, is_active, password_hash | Misma entidad para móvil y desktop |

## 6. Criterios de aceptación
- [x] **CA-1:** Registro válido → `201` con el usuario público (sin contraseña).
- [x] **CA-2:** Registro con email existente → `409`.
- [x] **CA-3:** Login correcto → `200` con `access_token`, `token_type = "bearer"` y el usuario público; credenciales incorrectas → `401`.
- [x] **CA-4:** Desktop: consultar cliente inexistente → `404`. Móvil: intentar consultar otro ID → `403`.
- [x] **CA-5:** Editar perfil con email de otro usuario → `409`.
- [x] **CA-6:** Cambio de contraseña con contraseña actual incorrecta → `401`.
- [x] **CA-7:** Desktop: CRUD de clientes devuelve `200/201` y `404` para IDs inexistentes.
- [x] **CA-8:** Ninguna respuesta contiene `password` ni `password_hash`.
- [x] **CA-9:** Endpoints móviles `/users/{user_id}` sin token, con token inválido o caducado → `401`.
- [x] **CA-10:** Endpoints móviles `/users/{user_id}` con token de otro usuario → `403`.
- [ ] **CA-11:** Borrar un cliente con reservas `PENDING`/`CONFIRMED` → `200`; esas reservas quedan `CANCELLED` y las `CANCELLED`/`COMPLETED` no cambian.

## 7. Casos límite y errores
- Fichero `users_ddbb.json` vacío o inexistente → se trata como lista vacía.
- Campos vacíos o demasiado cortos → `422` (validación Pydantic).
- Token de un usuario borrado o desactivado después del login → `401`.
- Borrar un cliente sin reservas → `200` sin cambios en reservas.

## 8. Fuera de alcance
- Recuperación de contraseña por email, OAuth, roles avanzados.
- Refresh tokens y revocación de tokens.
- La autenticación de administración se amplía en [005-mobile-app](../005-mobile-app/spec.md).

## 9. Preguntas abiertas
- [x] RF-7 → JWT en el login y endpoints móviles de usuario protegidos.
- [x] RN-4 → se permite borrar; las reservas activas del cliente pasan a `CANCELLED`.

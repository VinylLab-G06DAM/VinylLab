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
- **RF-7:** [NEEDS CLARIFICATION: ¿el login devuelve un token (JWT) o solo los datos del usuario en esta fase?]

## 4. Reglas de negocio
- **RN-1:** El email es único (comparación sin distinguir mayúsculas).
- **RN-2:** Contraseña mínima de 4 caracteres.
- **RN-3:** Un usuario inactivo (`is_active = false`) no puede iniciar sesión.
- **RN-4:** [NEEDS CLARIFICATION: ¿se puede borrar un cliente con reservas activas o se desactiva?]

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| User/Client | id, name, email, phone, avatar, is_active, password_hash | Misma entidad para móvil y desktop |

## 6. Criterios de aceptación
- [ ] **CA-1:** Registro válido → `201` con el usuario público (sin contraseña).
- [ ] **CA-2:** Registro con email existente → `409`.
- [ ] **CA-3:** Login correcto → `200`; credenciales incorrectas → `401`.
- [ ] **CA-4:** Consultar usuario inexistente → `404`.
- [ ] **CA-5:** Editar perfil con email de otro usuario → `409`.
- [ ] **CA-6:** Cambio de contraseña con contraseña actual incorrecta → `401`.
- [ ] **CA-7:** Desktop: CRUD de clientes devuelve `200/201` y `404` para IDs inexistentes.
- [ ] **CA-8:** Ninguna respuesta contiene `password` ni `password_hash`.

## 7. Casos límite y errores
- Fichero `users_ddbb.json` vacío o inexistente → se trata como lista vacía.
- Campos vacíos o demasiado cortos → `422` (validación Pydantic).

## 8. Fuera de alcance
- Recuperación de contraseña por email, OAuth, roles avanzados.

## 9. Preguntas abiertas
- [ ] RF-7 (tokens) · RN-4 (borrado vs. desactivación).

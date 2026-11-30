# Feature Spec: Catálogo de Servicios

- **ID:** 003-services
- **Responsable:** Victor
- **Estado:** In Progress
- **Clientes afectados:** Móvil (consulta) / Desktop (administración)

## 1. Contexto y objetivo
VinylLab ofrece servicios reservables (p. ej. sesiones de escucha, grabación, limpieza de vinilos). Los clientes deben poder verlos y el administrador gestionarlos.

## 2. Historias de usuario
- **HU-1** — Como usuario, quiero ver los servicios disponibles y su precio.
- **HU-2** — Como administrador, quiero crear, modificar, desactivar y eliminar servicios.

## 3. Requisitos funcionales
- **RF-1:** El sistema DEBE listar los servicios (móvil: solo activos; desktop: todos).
- **RF-2:** El sistema DEBE devolver el detalle de un servicio por ID.
- **RF-3:** El administrador DEBE poder crear, actualizar, desactivar (`is_active = false`) y eliminar servicios.
- **RF-4:** Cada servicio DEBE tener una duración fija `duration_minutes`. Toda reserva de ese servicio DEBE durar exactamente esa duración (`ends_at - starts_at = duration_minutes`, ver spec 004).

## 4. Reglas de negocio
- **RN-1:** ID único asignado por el sistema.
- **RN-2:** Precio ≥ 0; nombre obligatorio.
- **RN-3:** Un servicio inactivo no admite nuevas reservas.
- **RN-4:** No se puede eliminar un servicio que tenga reservas asociadas, **en cualquier estado** (también `CANCELLED` o `COMPLETED`) → `409`. Para retirarlo del catálogo hay que desactivarlo (`is_active = false`).
- **RN-5:** `duration_minutes` es obligatorio, entero, mayor que 0 y como máximo 1440 (una reserva no puede pasar de un día a otro).
- **RN-6:** Cambiar `duration_minutes` no modifica las reservas existentes; solo se aplica a las nuevas reservas y a las que se editen después.

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| Service | id, name, description, price, duration_minutes, is_active | Relacionada con Reservation |

## 6. Criterios de aceptación
- [ ] **CA-1:** Listado móvil → `200` solo servicios activos.
- [ ] **CA-2:** Detalle existente/inexistente → `200`/`404`.
- [ ] **CA-3:** Crear servicio válido (body JSON) → `201` con ID asignado.
- [ ] **CA-4:** Datos inválidos → `422`.
- [ ] **CA-5:** Actualizar/eliminar ID inexistente → `404`.
- [ ] **CA-6:** Reservar un servicio inactivo → `400` (ver spec 004).
- [ ] **CA-7:** Crear o actualizar un servicio sin `duration_minutes`, con `0`, negativo o mayor que 1440 → `422`.
- [ ] **CA-8:** Eliminar un servicio con reservas (de cualquier estado) → `409` y el servicio no se borra.
- [ ] **CA-9:** Eliminar un servicio sin reservas → `200`.

## 7. Casos límite y errores
- Fichero vacío → lista vacía.
- Desactivar un servicio con reservas activas está permitido: las reservas existentes se mantienen, pero no se admiten nuevas (RN-3).

## 8. Fuera de alcance
- Pagos online, promociones, paquetes de servicios.
- Duraciones variables por reserva o por cliente.

## 9. Preguntas abiertas
- [x] RF-4 → duración fija `duration_minutes`; la reserva debe durar exactamente eso.
- [x] RN-4 → no se puede borrar un servicio con reservas (cualquier estado) → `409`; hay que desactivarlo.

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
- **RF-4:** [NEEDS CLARIFICATION: ¿cada servicio tiene una duración fija que limite la franja de reserva?]

## 4. Reglas de negocio
- **RN-1:** ID único asignado por el sistema.
- **RN-2:** Precio ≥ 0; nombre obligatorio.
- **RN-3:** Un servicio inactivo no admite nuevas reservas.
- **RN-4:** [NEEDS CLARIFICATION: ¿se permite eliminar un servicio con reservas asociadas o solo desactivarlo?]

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| Service | id, name, description, price, is_active | Relacionada con Reservation |

## 6. Criterios de aceptación
- [ ] **CA-1:** Listado móvil → `200` solo servicios activos.
- [ ] **CA-2:** Detalle existente/inexistente → `200`/`404`.
- [ ] **CA-3:** Crear servicio válido (body JSON) → `201` con ID asignado.
- [ ] **CA-4:** Datos inválidos → `422`.
- [ ] **CA-5:** Actualizar/eliminar ID inexistente → `404`.
- [ ] **CA-6:** Reservar un servicio inactivo → `400` (ver spec 004).

## 7. Casos límite y errores
- Fichero vacío → lista vacía.

## 8. Fuera de alcance
- Pagos online, promociones, paquetes de servicios.

## 9. Preguntas abiertas
- [ ] RF-4 (duración) · RN-4 (borrado con reservas).

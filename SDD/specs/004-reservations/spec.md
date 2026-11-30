# Feature Spec: Reservas y Agenda

- **ID:** 004-reservations
- **Responsable:** Eric
- **Estado:** In Progress
- **Clientes afectados:** Móvil (reservas propias) / Desktop (agenda)

## 1. Contexto y objetivo
Los clientes reservan servicios en franjas horarias y el administrador gestiona la agenda diaria. El sistema debe impedir reservas dobles en la misma franja.

## 2. Historias de usuario
- **HU-1** — Como usuario, quiero reservar un servicio en una fecha y franja horaria.
- **HU-2** — Como usuario, quiero ver mi historial de reservas.
- **HU-3** — Como usuario, quiero modificar o cancelar mi reserva.
- **HU-4** — Como administrador, quiero consultar la agenda de un día y filtrar por fecha o cliente.
- **HU-5** — Como administrador, quiero crear, modificar y eliminar reservas.

## 3. Requisitos funcionales
- **RF-1:** El sistema DEBE crear reservas con cliente, servicio, fecha, hora inicio y hora fin.
- **RF-2:** El sistema DEBE listar las reservas de un cliente (móvil).
- **RF-3:** El sistema DEBE permitir filtrar reservas por `date` y `client_id` (desktop).
- **RF-4:** El sistema DEBE permitir modificar y cancelar (`status = CANCELLED`) reservas.
- **RF-5:** El administrador DEBE poder eliminar reservas.

## 4. Reglas de negocio
- **RN-1:** `starts_at < ends_at`; si no → `400`.
- **RN-2:** Dos reservas activas (`PENDING`/`CONFIRMED`) no pueden solaparse en la misma fecha → `409`.
- **RN-3:** Las reservas canceladas no bloquean franjas.
- **RN-4:** `client_id` y `service_id` deben existir; el servicio debe estar activo → si no `400`/`404`.
- **RN-5:** Estados válidos: `PENDING`, `CONFIRMED`, `CANCELLED`, `COMPLETED`.
- **RN-6:** [NEEDS CLARIFICATION: ¿el solape es global (un único estudio) o por servicio?]
- **RN-7:** [NEEDS CLARIFICATION: horario de apertura y si se permiten reservas en fechas pasadas.]
- **RN-8:** La duración de la reserva (`ends_at - starts_at`) DEBE ser exactamente la `duration_minutes` del servicio (RF-4 de 003); si no → `400`.

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| Reservation | id, client_id, service_id, reservation_date, starts_at, ends_at, status, notes | FK a User y Service |

## 6. Criterios de aceptación
- [ ] **CA-1:** Crear reserva válida → `201` con ID y estado `PENDING`.
- [ ] **CA-2:** Hora fin ≤ hora inicio → `400`.
- [ ] **CA-3:** Reserva que solapa con otra activa el mismo día → `409`.
- [ ] **CA-4:** Reserva en franja de una reserva cancelada → `201`.
- [ ] **CA-5:** Filtro `?date=AAAA-MM-DD&client_id=N` devuelve solo coincidencias.
- [ ] **CA-6:** Modificar una reserva sin cambiar su franja no da conflicto consigo misma → `200`.
- [ ] **CA-7:** Operar sobre ID inexistente → `404`.
- [ ] **CA-8:** Cliente o servicio inexistente / servicio inactivo → error (RN-4).
- [ ] **CA-9:** Reserva cuya duración no coincide con la `duration_minutes` del servicio → `400` (RN-8).

## 7. Casos límite y errores
- Reservas adyacentes (fin de una = inicio de otra) NO se consideran solape.
- Escrituras simultáneas sobre el JSON (riesgo en fase JSON; resuelto con transacciones en PostgreSQL).

## 8. Fuera de alcance
- Notificaciones por email/push, pagos, recordatorios.

## 9. Preguntas abiertas
- [ ] RN-6 (alcance del solape) · RN-7 (horario y fechas pasadas).

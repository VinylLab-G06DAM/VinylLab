# Feature Spec: Reservas y Agenda

- **ID:** 004-reservations
- **Responsable:** Eric
- **Estado:** Done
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
- **RN-6:** El solape es **global**: VinylLab es un único estudio, así que dos reservas activas nunca pueden solaparse, aunque sean de servicios distintos (RN-2).
- **RN-7:** Horario y fechas:
  - **Días:** de lunes a sábado; los domingos está cerrado.
  - **Horario:** de 10:00 a 20:00. La reserva debe empezar a las 10:00 o más tarde y terminar a las 20:00 o antes.
  - **Fechas pasadas:** no se puede crear una reserva cuyo inicio (`reservation_date` + `starts_at`) sea anterior al momento actual, ni mover una reserva existente al pasado.
  - **Reservas ya pasadas:** desktop puede seguir editándolas o cancelándolas sin cambiar su fecha ni su hora, por ejemplo para marcarlas como `COMPLETED`.
  - Incumplir cualquiera de estas reglas → `400`.
- **RN-8:** La duración de la reserva (`ends_at - starts_at`) DEBE ser exactamente la `duration_minutes` del servicio (RF-4 de 003); si no → `400`.
- **RN-9:** Las operaciones móviles requieren un JWT de cliente válido y solo permiten acceder a reservas propias. La edición móvil únicamente permite cancelar; no puede cambiar la franja, el cliente, el servicio ni las notas.

## 5. Entidades clave
| Entidad | Atributos | Notas |
|---------|-----------|-------|
| Reservation | id, client_id, service_id, reservation_date, starts_at, ends_at, status, notes | FK a User y Service |

## 6. Criterios de aceptación
- [x] **CA-1:** Crear reserva válida → `201` con ID y estado `PENDING`.
- [x] **CA-2:** Hora fin ≤ hora inicio → `400`.
- [x] **CA-3:** Reserva que solapa con otra activa el mismo día → `409`.
- [x] **CA-4:** Reserva en franja de una reserva cancelada → `201`.
- [x] **CA-5:** Filtro `?date=AAAA-MM-DD&client_id=N` devuelve solo coincidencias.
- [x] **CA-6:** Modificar una reserva sin cambiar su franja no da conflicto consigo misma → `200`.
- [x] **CA-7:** Operar sobre ID inexistente → `404`.
- [x] **CA-8:** Cliente o servicio inexistente / servicio inactivo → error (RN-4).
- [x] **CA-9:** Reserva cuya duración no coincide con la `duration_minutes` del servicio → `400` (RN-8).
- [x] **CA-10:** Reserva en domingo, que empieza antes de las 10:00 o termina después de las 20:00 → `400` (RN-7).
- [x] **CA-11:** Crear una reserva en el pasado, o mover una existente al pasado → `400`; cambiar solo el estado de una reserva pasada → `200` (RN-7).
- [x] **CA-12:** Dos reservas activas de **servicios distintos** en franjas que se solapan → `409` (RN-6).

## 7. Casos límite y errores
- Reservas adyacentes (fin de una = inicio de otra) NO se consideran solape.
- Una reserva de 10:00 a 11:00 o de 19:00 a 20:00 es válida (los límites del horario están incluidos).
- "Ahora" se toma de la hora local del servidor (Europe/Madrid).
- Escrituras simultáneas sobre el JSON (riesgo en fase JSON; resuelto con transacciones en PostgreSQL).

## 8. Fuera de alcance
- Notificaciones por email/push, pagos, recordatorios.
- Festivos, cierres puntuales y horarios distintos por día o por servicio.
- Varias salas o recursos en paralelo (el solape es global, RN-6).

## 9. Preguntas abiertas
- [x] RN-6 → solape global (un único estudio).
- [x] RN-7 → lunes a sábado, de 10:00 a 20:00; no se permiten reservas en el pasado (desktop puede editar o cancelar las pasadas sin moverlas).

# Feature Spec: Frontends integrados del Sprint 03

- **ID:** 006-frontend-sprint03
- **Estado:** In Progress
- **Creada:** 2026-12-03
- **Clientes afectados:** Android, Electron y APIs compartidas
- **Fuentes:** guía docente del Sprint 03, OpenAPI de `docs/openapi/`, Figma
  `Screens` para Android y `Components/Desktop (1440×1024)` para Electron, y
  specs 001–005

## 1. Contexto

La guía nueva amplía la entrega móvil de la spec 005: exige una aplicación de
escritorio para recepción, integración SDD demostrable y cuatro entregables
finales. Los contratos OpenAPI son la fuente de verdad. Una maqueta visual o un
flujo que no esté soportado por esos contratos no se presentará como funcional.

Situación de partida:

- Android ya ofrece cuenta, catálogos y reservas, con JWT seguro, validación de
  respuestas, mocks y estados de carga, éxito, error y vacío.
- La revisión visual Android continúa en `../005-mobile-app/design-review.md`.
- `desktop-app/` es todavía una navegación inicial y no satisface la agenda ni
  los flujos de recepción.
- Existen cuatro contratos OpenAPI desktop base protegidos por JWT
  administrativo (clientes, vinilos, servicios y reservas), además del contrato
  administrativo de pedidos. Este último no ofrece todavía operaciones de
  alquiler de discos.

La decisión de plataforma, los límites de proceso, la configuración, la sesión
y el mapa Figma → contrato están en
[desktop-architecture.md](./desktop-architecture.md). El equipo aprobó React +
TypeScript + Electron como aplicación instalada el 2026-12-06.

## 2. Requisitos funcionales

### 2.1 Android

- **RF-M1:** Registro e inicio de sesión consumen las APIs y conservan el token
  solo en almacenamiento seguro.
- **RF-M2:** Los catálogos muestran vinilos y servicios activos y sus detalles.
- **RF-M3:** Servicios permite consultar la disponibilidad cuando exista un
  contrato de franjas; hasta entonces debe indicar que la API valida al crear.
- **RF-M4:** El cliente consulta reservas pasadas y futuras y crea o cancela las
  permitidas, con conflicto `409` recuperable.
- **RF-M5:** El perfil consulta y actualiza datos personales sin inventar
  estadísticas, favoritos ni compras que la API no entregue.

### 2.2 Escritorio

- **RF-D1:** El personal inicia sesión con credenciales administrativas y JWT.
- **RF-D2:** La agenda diaria muestra reservas por fecha y servicio, con carga,
  vacío, error y refresco manual o reactivo documentado.
- **RF-D3:** Recepción puede crear, confirmar, cancelar y reasignar una reserva
  dentro de las operaciones expuestas por la API.
- **RF-D4:** Los conflictos de horario o datos se muestran antes o después de la
  validación del servidor sin ocultar el `400`, `404` o `409` relevante.
- **RF-D5:** Servicios permite alta, edición, desactivación y borrado cuando el
  contrato lo permita. Horarios y festivos requieren un contrato antes de UI.
- **RF-D6:** Clientes permite listado, detalle, alta, edición y baja conforme al
  OpenAPI desktop, con búsqueda o filtros que no alteren la semántica del
  servidor.
- **RF-D7:** Vinilos permite listado, detalle, alta, edición y eliminación
  conforme al OpenAPI desktop. Ningún control debe inventar una operación de
  desactivación que el contrato no publique.
- **RF-D8:** La jerarquía visual toma como referencia el nodo Figma
  `250:2179`. Las métricas, ajustes o acciones sin contrato se omiten, se
  deshabilitan con explicación o se registran como trabajo de backend.

### 2.3 SDD y estados

- **RF-S1:** DTOs o tipos de ambos clientes se derivan de los OpenAPI versionados
  o se documenta la correspondencia cuando la derivación sea manual.
- **RF-S2:** Los mocks de desarrollo y pruebas respetan los mismos esquemas.
- **RF-S3:** Las respuestas `200`, `201`, `400`, `401`, `404`, `409` y `500`,
  además de fallos de red y respuestas inválidas, tienen tratamiento uniforme.
- **RF-S4:** Cada pantalla que consuma datos representa Loading, Success, Error y
  Empty. Las escrituras muestran validación y evitan duplicados durante carga.
- **RF-S5:** No se guardan secretos ni tokens en el repositorio y producción usa
  HTTPS.

## 3. Entregables

- **E1:** Código fuente de `mobile-app/` y `desktop-app/`, con README de
  compilación y ejecución y una separación clara entre UI, transporte y DTOs.
- **E2:** Memoria técnica en PDF o DOCX con componentes, navegación de ambas
  apps, patrón de estados e integración SDD.
- **E3:** Vídeo de hasta tres minutos o guion ejecutado que muestre una reserva
  móvil apareciendo en la agenda desktop.
- **E4:** PDF o PPTX para una defensa de cinco minutos sobre retos técnicos y
  coordinación por esquemas.

## 4. Criterios de aceptación

- [x] **CA-1:** Android cubre cuenta, catálogos, perfil y reservas con las APIs
  actuales y registra las diferencias del Figma.
- [ ] **CA-2:** Android consulta franjas libres mediante un contrato aprobado o
  el equipo acepta formalmente la validación al confirmar como limitación.
- [ ] **CA-3:** Desktop cubre RF-D1–RF-D8 contra las cuatro APIs base
  configurables y no presenta como funcionales los elementos sin contrato.
- [ ] **CA-4:** Los dos clientes demuestran los cuatro estados y el tratamiento
  uniforme de HTTP y transporte con pruebas.
- [ ] **CA-5:** Los DTOs están trazados a OpenAPI y las pruebas fallan ante una
  respuesta que no cumple el esquema.
- [ ] **CA-6:** Una prueba E2E demuestra la sincronización móvil–desktop.
- [ ] **CA-7:** E1–E4 están generados, revisados y listos para el paquete
  `2DAM-GXX_Sprint03_Final.zip`.

## 5. Diferencias y bloqueos conocidos

- No existe endpoint de franjas libres, horarios especiales o festivos.
- No existe contrato para estadísticas, favoritos o recuperación de contraseña.
- La gestión de horarios lectivos/festivos de escritorio no está en OpenAPI.
- No existe un contrato administrativo para reservas o alquileres de discos;
  `desktop_orders.openapi.json` gestiona pedidos, no alquileres.
- Configuración de tienda, horario, preferencias de reserva y notificaciones no
  tienen persistencia administrativa contratada.
- El cliente móvil está en JavaScript y usa validadores de ejecución; el tipado
  estricto solicitado requiere migración a TypeScript o generación de DTOs.
- El E2E y los documentos finales necesitan un entorno con Android, desktop y
  las cuatro APIs ejecutándose simultáneamente.

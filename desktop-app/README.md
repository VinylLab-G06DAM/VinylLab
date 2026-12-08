# VinylLab Desktop

Cliente administrativo instalado, construido con React, TypeScript y Electron.
La referencia visual es el frame desktop `250:2179` de Figma y los límites de
seguridad y contratos están documentados en
[`desktop-architecture.md`](../SDD/specs/006-frontend-sprint03/desktop-architecture.md).

## Configuración

El proceso principal necesita las cuatro URL base. Copia los nombres de
`.env.example` a las variables del entorno desde el que arrancas Electron:

```powershell
$env:VINYLLAB_DESKTOP_CLIENTS_API_URL = 'http://127.0.0.1:8100'
$env:VINYLLAB_DESKTOP_VINYLS_API_URL = 'http://127.0.0.1:8101'
$env:VINYLLAB_DESKTOP_SERVICES_API_URL = 'http://127.0.0.1:8102'
$env:VINYLLAB_DESKTOP_RESERVATIONS_API_URL = 'http://127.0.0.1:8103'
$env:VINYLLAB_DESKTOP_ORDERS_API_URL = 'http://127.0.0.1:8104'  # opcional
npm run dev
```

Las URL se leen al iniciar la aplicación, por lo que pueden cambiarse por
entorno sin recompilar. Una aplicación empaquetada exige HTTPS. No uses
variables `VITE_` para estas direcciones y no guardes contraseñas, JWT,
`VINYLLAB_JWT_SECRET` ni `VINYLLAB_ADMIN_FILE` en este proyecto.

## Sesión

- `POST /admin/login` de la API de clientes es la única autoridad de acceso.
- El JWT permanece en memoria dentro del proceso principal de Electron.
- El preload expone operaciones de dominio concretas; el renderer no recibe el
  token, no usa Node y no ejecuta `fetch` contra las APIs.
- Cerrar sesión, cerrar la aplicación, alcanzar la caducidad o recibir un `401`
  elimina inmediatamente el JWT.

## Comandos

```powershell
npm install
npm run dev
npm run check
npm run build
```

`npm run check` ejecuta TypeScript, ESLint y la compilación Vite de renderer,
main y preload. `npm run build` añade el instalador de Electron.

## Catálogos de discos y servicios

- Los DTOs `VinylInput` y `ServiceInput` de `src/contracts.ts` corresponden a
  `VinylCreate` y `ServiceCreate` de `docs/openapi`; `PUT` sustituye la ficha
  completa, por lo que activar o desactivar parte de un `GET` reciente.
- Un servicio con reservas, o cualquier elemento cuya eliminación devuelva
  `409`, se marca como **No eliminable** y solo se ofrece desactivarlo.
- Los formularios se conservan ante `400`, `409` y `422`; los fallos de red
  ofrecen reintentar el envío.
- Horarios y festivos no tienen UI funcional hasta que exista contrato aprobado.

## Reservas

- La agenda consulta `GET /getreservations` con `date` y, opcionalmente,
  `client_id`; los filtros de servicio, estado y texto se aplican en local
  sobre esa respuesta.
- El día, la vista (Agenda o Listado) y el cliente se guardan en
  `sessionStorage`, así que se conservan al pulsar **Actualizar** o al recargar.
  El refresco es manual: **Actualizar** vuelve a pedir el día seleccionado.
- Transiciones ofrecidas: `PENDING → CONFIRMED | CANCELLED` y
  `CONFIRMED → COMPLETED | CANCELLED`; las canceladas y completadas son
  definitivas. Cada cambio de estado parte de un `GET` reciente porque `PUT`
  sustituye la reserva completa.
- La hora de fin se calcula con la duración del servicio. Un `409` conserva el
  formulario y lista las franjas ocupadas de ese día para elegir otra.

## Inicio, reservas de discos y configuración

- **Inicio** calcula cada contador con la respuesta actual de su API y enlaza a
  la sección de origen. Cada fuente carga y falla por separado.
- **Reservas de discos** usa la API de pedidos (`VINYLLAB_DESKTOP_ORDERS_API_URL`,
  opcional). Solo ofrece las transiciones que acepta el servidor: la entrega
  exige pago registrado y los pagos online no se registran a mano. Antes de
  cada cambio se relee el pedido para no pisar cambios de otra sesión. Los
  alquileres no tienen contrato administrativo.
- **Configuración** es una auditoría de solo lectura: ningún control guarda
  datos mientras no exista un contrato de persistencia.

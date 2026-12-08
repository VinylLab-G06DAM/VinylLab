# Arquitectura y trazabilidad de la administración desktop

- **Issue:** #53, parte de #31
- **Estado de la decisión:** aprobada por el equipo el 2026-12-06
- **Plataforma aprobada:** React + TypeScript dentro de Electron instalado
- **Referencia visual:** Figma `Components/Desktop (1440×1024)`, nodo
  [`250:2179`](https://www.figma.com/design/w4pDWJzOAFTZbUZoLuRzCV/VinylLab?node-id=250-2179)

Este documento es la fuente de verdad para los límites del cliente desktop. No
convierte en funcional una acción dibujada en Figma si no existe un contrato
OpenAPI que la soporte.

## 1. Decisión aprobada

Se mantendrá el prototipo existente como aplicación **Electron
instalada**, con React para la UI y TypeScript en renderer, preload y proceso
principal. La elección aprovecha el código existente, produce el instalador
solicitado y permite aislar credenciales y red fuera del renderer.

El equipo ratificó la decisión en #53 el 2026-12-06. Si en el futuro se elige
una web de administración, debe abrirse una nueva decisión y revisar
distribución, autenticación, CORS y almacenamiento de sesión.

## 2. Límites de responsabilidad

| Capa | Responsabilidad | No debe hacer |
|---|---|---|
| Renderer `src/` | Componentes, navegación, formularios, estado remoto y accesibilidad | Usar Node, leer secretos, guardar JWT o llamar directamente a las APIs |
| Preload `electron/preload.ts` | Exponer métodos IPC mínimos, explícitos y tipados | Exponer `ipcRenderer`, sistema de archivos o una API genérica de red |
| Main `electron/main.ts` | Validar configuración, mantener sesión en memoria, ejecutar HTTP y normalizar errores | Enviar el JWT o secretos al renderer |
| DTO/contratos | Tipos y validación derivados de `docs/openapi/desktop_*.openapi.json` | Aceptar silenciosamente respuestas incompatibles |
| FastAPI | Autenticación, autorización, reglas de negocio y persistencia | Confiar en validaciones exclusivas de la UI |

La implementación objetivo separará `ui`, `features`, `contracts` y el
transporte del proceso principal. El preload ofrecerá operaciones de dominio,
por ejemplo `clients.list()` o `reservations.update()`, nunca `fetch(url)`.

## 3. Configuración por entorno

Las cuatro API base se ejecutan en procesos independientes. En desarrollo se
reservan puertos distintos a los del flujo Android para poder probar ambos
clientes a la vez:

| Variable del proceso principal | Desarrollo | OpenAPI | Aplicación FastAPI |
|---|---|---|---|
| `VINYLLAB_DESKTOP_CLIENTS_API_URL` | `http://127.0.0.1:8100` | `desktop_clients.openapi.json` | `desktop.client_desktop_api:app` |
| `VINYLLAB_DESKTOP_VINYLS_API_URL` | `http://127.0.0.1:8101` | `desktop_vinyls.openapi.json` | `desktop.vinyl_desktop_api:app` |
| `VINYLLAB_DESKTOP_SERVICES_API_URL` | `http://127.0.0.1:8102` | `desktop_services.openapi.json` | `desktop.service_desktop_api:app` |
| `VINYLLAB_DESKTOP_RESERVATIONS_API_URL` | `http://127.0.0.1:8103` | `desktop_reservations.openapi.json` | `desktop.reservation_desktop_api:app` |
| `VINYLLAB_DESKTOP_ORDERS_API_URL` (opcional) | `http://127.0.0.1:8104` | `desktop_orders.openapi.json` | `desktop.order_desktop_api:app` |

`desktop-app/.env.example` documenta los valores locales. La carga efectiva se
implementa en #54. Las variables no usan el prefijo `VITE_`: deben ser leídas y
validadas por el proceso principal, no incorporadas al bundle del renderer.
Producción exige URL absolutas HTTPS.

`VINYLLAB_JWT_SECRET`, `VINYLLAB_ADMIN_FILE`, la contraseña administrativa y el
Bearer JWT pertenecen al servidor o a la memoria del proceso principal. Nunca
se escriben en `.env`, `localStorage`, logs, IPC de respuesta ni el repositorio.

`desktop_orders.openapi.json` es una quinta API administrativa, opcional y
añadida en #58: sin su variable, la app funciona y solo **Reservas de discos**
muestra un estado de configuración. Gestiona pedidos de discos (recogida o
envío, preparación y pago) y usa el mismo JWT administrativo. No publica
alquileres, así que la pantalla cubre los pedidos y registra los alquileres
como diferencia (sección 6).

## 4. Ciclo de sesión administrativa

1. El renderer envía usuario y contraseña a un método de login concreto del
   preload; el canal no acepta una URL elegida por la UI.
2. Main llama a `POST /admin/login` de la API de clientes, configurada como
   autoridad de entrada. Todas las API deben compartir `VINYLLAB_JWT_SECRET` y
   `VINYLLAB_ADMIN_FILE`.
3. Main conserva `access_token` solo en memoria y comunica al renderer
   únicamente `authenticated`, identidad no sensible y caducidad.
4. Main añade `Authorization: Bearer <token>` a cada solicitud de dominio.
5. El servidor declara `expires_in=3600`. La UI avisa o vuelve al acceso cuando
   vence; no intenta renovar porque no existe contrato de refresh.
6. Cualquier `401` borra inmediatamente la sesión en main. El renderer conserva
   solo datos no sensibles del formulario y ofrece iniciar sesión de nuevo.
7. Cerrar sesión o cerrar la aplicación elimina el token. Reiniciar Electron
   exige autenticarse otra vez.
8. Cambiar el archivo de credenciales invalida tokens anteriores según el
   backend. No se implementa “recordarme” sin una decisión de seguridad nueva.

## 5. Mapa reproducible de pantallas y contratos

Todos los frames se verifican a 1440×1024. Loading, Empty, Error y Success son
obligatorios para cada lectura; las escrituras añaden `busy`, bloquean duplicados
y mantienen el formulario ante errores recuperables.

| Frame Figma | Fuente contractual | Operaciones permitidas | Estados y errores | Diferencia registrada |
|---|---|---|---|---|
| `250:2180` Desktop · Inicio | Clientes, servicios, vinilos, reservas y pedidos | GET de colecciones, agenda del día y pedidos | Carga independiente por fuente, vacío, fallo con reintento, API no configurada | Contadores derivados de la respuesta y enlazados a su sección; sin porcentajes, ingresos ni alertas |
| `250:2562` Desktop · Reservas de discos | Pedidos (`desktop_orders`) + clientes | GET de pedidos y detalle; `PUT` de preparación (`PREPARING`, `READY`, `DELIVERED` con pago) y de pago en tienda (`PAID`, `REFUNDED`) | Carga, vacío, error, `409`, cambio concurrente, API no configurada | Muestra pedidos de discos; los alquileres no tienen contrato administrativo (sección 6) |
| `250:3013` Desktop · Reservas de servicios | Reservas + clientes + servicios | GET/POST/PUT/DELETE de reservas y consultas auxiliares | `200/201`, vacío, `400`, `401`, `404`, `409`, `422`, `500`, red, respuesta inválida | Vista **Listado** de `ReservationsPage`. Filtros de servicio y estado locales sobre el día cargado; no existe endpoint de disponibilidad, así que tras un `409` solo se listan las franjas ocupadas |
| `250:3327` Desktop · Reservas | Reservas + clientes + servicios | Agenda por `date`/`client_id`, detalle y operaciones contratadas | Carga, vacío, refresco, `400`, `401`, `404`, `409`, `422`, `500` | Vista **Agenda** por horas (10:00–20:00). Capacidad y porcentajes horarios no están contratados; el calendario no promete franjas libres |
| `250:3845` Desktop · Clientes | Clientes; reservas para relaciones disponibles | GET/POST/PUT/DELETE de clientes; GET de reservas filtradas | `200/201`, vacío, `400`, `401`, `404`, `409`, `422` | Total gastado, preferencias y agregados solo se muestran si pueden derivarse de contratos cargados |
| `250:4327` Desktop · Configuración | Sin OpenAPI de configuración | Ninguna escritura: auditoría de solo lectura y sesión actual | Sin controles editables | Tienda, horarios, festivos, apariencia, notificaciones y equipo no tienen persistencia; duración y alquiler se editan en Servicios y Discos |
| Navegación · Discos | Vinilos | GET/POST/PUT/DELETE; desactivar/reactivar = `PUT` completo con `is_active` (descripción del OpenAPI) partiendo de un `GET` fresco | `200/201`, vacío, `400`, `401`, `404`, `409`, `422`, red/servidor | El OpenAPI no publica `409` en `DELETE`, pero PostgreSQL restringe borrar vinilos con pedidos o alquileres; si llega un `409`, el disco se marca como no eliminable y se ofrece desactivarlo |
| Navegación · Servicios | Servicios; reservas para detectar relaciones | GET/POST/PUT/DELETE, PATCH de desactivación y reactivación con `PUT` completo | `200/201`, vacío, `400`, `401`, `404`, `409`, `422`, red/servidor | Un servicio con reservas (cualquier estado) se marca como no eliminable y solo se ofrece desactivarlo; horarios y festivos quedan fuera hasta ampliar OpenAPI |

Los `500` y cuerpos no JSON se tratan como error de servidor aunque no estén
enumerados en todos los documentos OpenAPI. Un `422` indica que la solicitud no
cumple el esquema; un `409` conserva el formulario y explica el conflicto.

## 6. Diferencias que requieren backend o decisión

Registro de diferencias con el Figma `250:2179` (#58):

| Pantalla y elemento Figma | Implementación actual | Motivo | Siguiente acción |
|---|---|---|---|
| Inicio · ocupación, ingresos y alertas | Se omiten; solo contadores derivados de las respuestas | Ninguna API publica esas métricas | Especificar y publicar endpoints de métricas si se aprueban |
| Inicio · recogidas de alquiler | Se muestran los pedidos de discos por preparar, listos y con cobro pendiente | No hay listado administrativo de alquileres | Depende del contrato de alquileres de esta tabla |
| Reservas de discos · alquileres | Nota informativa; la pantalla gestiona pedidos | `movil_orders` solo expone alquileres del propio cliente | Publicar `GET /rentals` administrativo con filtros y transiciones de recogida y devolución |
| Reservas de discos · cancelar pedido | No se ofrece | `desktop_orders` no publica cancelación administrativa | Añadir la operación al OpenAPI desktop si se necesita |
| Reservas de discos · pago online manual | No se ofrece | Solo Stripe confirma pagos online | Ninguna: es una regla del contrato |
| Configuración · tienda, horarios, festivos, notificaciones y equipo | Auditoría de solo lectura | Sin endpoints ni modelo de persistencia | Especificar cada contrato en SDD y OpenAPI (T015 para horarios y festivos) |
| Configuración · apariencia | Sin control | No hay decisión sobre persistencia local o remota | Decidir el alcance y, después, implementarlo |

Otras diferencias generales:

- Configuración compartida de tienda, horario, cierres, duración de reserva,
  avisos, equipo y notificaciones: no hay endpoints ni modelo de persistencia.
- Disponibilidad por franja, aforo y porcentajes del panel: no hay contrato de
  capacidad ni calendario de aperturas.
- Búsqueda global: solo puede ser local sobre conjuntos ya cargados; una búsqueda
  remota necesita parámetros documentados en cada OpenAPI.
- Métricas de clientes y panel: se calculan únicamente con datos completos y
  reglas documentadas; si no, se omiten.
- Persistencia del tema visual: requiere acordar si es preferencia local del
  dispositivo o configuración del administrador.

Cada ampliación se especifica primero en SDD y OpenAPI, después en backend,
mocks, pruebas y finalmente en UI.

## 7. Puerta de aprobación

- [x] El equipo ratificó Electron instalado el 2026-12-06 en #53.
- [x] `SCOPE.md` y la spec 006 incluyen la administración desktop.
- [x] Están definidos límites de UI, transporte, DTO, preload y main.
- [x] Las cuatro API base tienen variables y puertos reproducibles.
- [x] Está definido el ciclo de login, caducidad, `401` y cierre.
- [x] Los seis frames desktop están trazados a contratos o diferencias.

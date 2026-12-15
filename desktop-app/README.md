# VinylLab Desktop

Aplicación administrativa instalada para la recepción de VinylLab, hecha con React, TypeScript y
Electron. Gestiona clientes, discos, servicios, reservas de servicios y pedidos de discos contra las
APIs FastAPI desktop. Los límites de seguridad y contratos están en
[`desktop-architecture.md`](../SDD/specs/006-frontend-sprint03/desktop-architecture.md) y la revisión
visual a 1440×1024 en [`desktop-design-review.md`](../SDD/specs/006-frontend-sprint03/desktop-design-review.md).

## RequisitosYa

- Node.js 22 (CI usa 22.13.1) con su npm.
- Python 3.14 (la versión de CI) con las dependencias de `requirements.txt` para las APIs.
- PostgreSQL para compartir el catálogo y el stock con Android y gestionar pedidos de discos.
- Windows 10/11 para generar el instalador `.exe`. En macOS o Linux se generan `.dmg` o `AppImage`.


## Inicio desde 0
.\scripts\stop_desktop_apis.ps1                                                                                                   
$db = (Get-Content -Raw .\.vinyllab-runtime\state.json | ConvertFrom-Json).databaseUrl
.\scripts\start_desktop_apis.ps1 -DatabaseUrl $db

$env:VINYLLAB_DESKTOP_CLIENTS_API_URL = 'http://127.0.0.1:8100'
$env:VINYLLAB_DESKTOP_VINYLS_API_URL = 'http://127.0.0.1:8101'
$env:VINYLLAB_DESKTOP_SERVICES_API_URL = 'http://127.0.0.1:8102'
$env:VINYLLAB_DESKTOP_RESERVATIONS_API_URL = 'http://127.0.0.1:8103'
$env:VINYLLAB_DESKTOP_ORDERS_API_URL = 'http://127.0.0.1:8104'

cd .\desktop-app
npm run dev

## Puesta en marcha desde un clon limpio

1. Instala las dependencias del escritorio:

   ```powershell
   cd desktop-app
   npm ci
   ```

2. Arranca las APIs desktop desde la raíz del repositorio con la misma configuración JWT:

   ```powershell
   .\scripts\start_desktop_apis.ps1
   ```

   El script crea `.venv` si no existe, genera una `VINYLLAB_JWT_SECRET` aleatoria para esa
   ejecución, usa un único `VINYLLAB_ADMIN_FILE` (por defecto
   `%LOCALAPPDATA%\VinylLab\desktop-admin.json`; si no existe, te pide usuario y contraseña) y lanza
   clientes, vinilos, servicios y reservas en los puertos 8100–8103. Con
   `-DatabaseUrl (Read-Host "URL PostgreSQL")` conecta el catálogo al mismo inventario que Android
   y añade pedidos en el 8104. Al terminar imprime las
   variables que necesita la app. Detén las APIs con `.\scripts\stop_desktop_apis.ps1`.

   Para arrancarlas a mano, cada proceso necesita **la misma** `VINYLLAB_JWT_SECRET` y el mismo
   `VINYLLAB_ADMIN_FILE`; el detalle está en [`docs/README.md`](../docs/README.md).

3. En la terminal desde la que arrancas Electron, define las variables y abre la app:

   ```powershell
   $env:VINYLLAB_DESKTOP_CLIENTS_API_URL = 'http://127.0.0.1:8100'
   $env:VINYLLAB_DESKTOP_VINYLS_API_URL = 'http://127.0.0.1:8101'
   $env:VINYLLAB_DESKTOP_SERVICES_API_URL = 'http://127.0.0.1:8102'
   $env:VINYLLAB_DESKTOP_RESERVATIONS_API_URL = 'http://127.0.0.1:8103'
   $env:VINYLLAB_DESKTOP_ORDERS_API_URL = 'http://127.0.0.1:8104'  # opcional
   npm run dev
   ```

### Variables

| Variable | Obligatoria | Uso |
|---|---|---|
| `VINYLLAB_DESKTOP_CLIENTS_API_URL` | Sí | Clientes y `POST /admin/login` |
| `VINYLLAB_DESKTOP_VINYLS_API_URL` | Sí | Discos |
| `VINYLLAB_DESKTOP_SERVICES_API_URL` | Sí | Servicios |
| `VINYLLAB_DESKTOP_RESERVATIONS_API_URL` | Sí | Reservas de servicios |
| `VINYLLAB_DESKTOP_ORDERS_API_URL` | No | Reservas de discos (pedidos); sin ella esa pantalla muestra un estado de configuración |

`.env.example` documenta los valores locales. El proceso principal las lee y valida al iniciar, así
que se cambian por entorno sin recompilar. Una aplicación empaquetada exige HTTPS. No uses
variables `VITE_` para estas direcciones y no guardes contraseñas, JWT, `VINYLLAB_JWT_SECRET` ni
`VINYLLAB_ADMIN_FILE` en este proyecto.

### Vista previa sin APIs

```powershell
npm run dev:mock
```

Abre `http://localhost:5174/` en el navegador con datos ficticios (usuario `recepcion`, contraseña
`demo-recepcion-2026`). `?escenario=login|vacio|error|lento|sin-pedidos` fuerza cada estado. Este modo
no incluye Electron y su código nunca entra en el build.

## Pruebas

| Comando | Qué comprueba |
|---|---|
| `npm test` | Vitest: unidades, componentes, páginas, flujos integrados y contrato OpenAPI |
| `npm run check` | TypeScript, ESLint, `npm test` y build de renderer, main y preload (lo mismo que CI) |
| `npm run capture:screens` | Capturas a 1440×1024 de cada pantalla y estado para la revisión visual |

Para revisar las dependencias, ejecuta `npm audit`. Evita `npm audit fix --force`: puede instalar
versiones incompatibles. Algunos avisos afectan a dependencias transitivas de las herramientas de
compilación y pueden requerir una actualización compatible de sus mantenedores.

Organización de las pruebas:

- **Cliente HTTP, validadores y sesión** (`electron/*.test.ts`): rutas y cuerpos, normalización,
  `401` y caducidad, errores `500` y cuerpos no JSON, guardas IPC.
- **Contrato OpenAPI** (`electron/openapi-contract.test.ts`): lee `docs/openapi/desktop_*.json`,
  acepta respuestas conformes y falla ante campos requeridos ausentes, tipos incorrectos o valores
  fuera de enum. Verifica además que cada llamada usa una ruta, método y cuerpo publicados.
- **Componentes** (`src/components/StateViews.test.tsx`): Loading, Empty, Error, Success y `busy`.
- **Páginas** (`src/features/*.test.tsx`): validación, conflictos y transiciones de cada sección.
- **Flujos integrados** (`src/App.integration.test.tsx`): la app completa contra la API simulada:
  login, clientes, discos, servicios, reservas, sesión caducada y matriz `400/401/404/409/500`.
- **Smoke contra APIs reales** (`electron/live-api.test.ts`, de solo lectura, se omite por defecto):

  ```powershell
  $env:VINYLLAB_DESKTOP_LIVE = '1'
  $env:VINYLLAB_DESKTOP_ADMIN_USER = Read-Host 'Usuario administrador'
  $env:VINYLLAB_DESKTOP_ADMIN_PASSWORD = Read-Host 'Contraseña'
  npx vitest run electron/live-api.test.ts
  ```

- **E2E móvil–desktop**: [`docs/desktop-e2e.md`](../docs/desktop-e2e.md) y
  `tests/test_mobile_desktop_e2e.py` en la raíz (`python -m pytest tests/test_mobile_desktop_e2e.py`).

## Compilación e instalación

```powershell
npm run build
```

Ejecuta TypeScript, el build de Vite y electron-builder. El instalador queda en
`release/<versión>/` (ignorado por git):

- Windows: `VinylLab-Windows-<versión>-Setup.exe` (NSIS, por usuario, permite elegir carpeta).
- macOS: `VinylLab-Mac-<versión>-Installer.dmg`. Linux: `VinylLab-Linux-<versión>.AppImage`.

Instala ejecutando el `.exe` y define las variables `VINYLLAB_DESKTOP_*_API_URL` con URL **HTTPS** en
el entorno del usuario antes de abrir la aplicación instalada.

En Windows sin Modo de desarrollador, electron-builder puede fallar al extraer `winCodeSign` con
«Cannot create symbolic link». Activa el Modo de desarrollador o extrae una vez el archivo en la caché
ignorando esos dos enlaces de macOS:

```powershell
$cache = "$env:LOCALAPPDATA\electron-builder\Cache\winCodeSign"
$archive = Get-ChildItem $cache -Filter *.7z | Select-Object -First 1
.\node_modules\7zip-bin\win\x64\7za.exe x -y $archive.FullName "-o$cache\winCodeSign-2.6.0"
```

## Sesión

- `POST /admin/login` de la API de clientes es la única autoridad de acceso; el token sirve en todas
  las APIs desktop porque comparten clave JWT y archivo de administrador.
- El JWT permanece en memoria dentro del proceso principal de Electron.
- El preload expone operaciones de dominio concretas; el renderer no recibe el token, no usa Node y
  no ejecuta `fetch` contra las APIs.
- Cerrar sesión, cerrar la aplicación, alcanzar la caducidad o recibir un `401` elimina
  inmediatamente el JWT y vuelve al acceso con el motivo.

## Comportamiento por sección

### Catálogos de discos y servicios

- Los DTOs `VinylInput` y `ServiceInput` de `src/contracts.ts` corresponden a `VinylCreate` y
  `ServiceCreate` de `docs/openapi`; `PUT` sustituye la ficha completa, por lo que activar o
  desactivar parte de un `GET` reciente.
- Un servicio con reservas, o cualquier elemento cuya eliminación devuelva `409`, se marca como
  **No eliminable** y solo se ofrece desactivarlo.
- Los formularios se conservan ante `400`, `409` y `422`; los fallos de red ofrecen reintentar el envío.
- Horarios y festivos no tienen UI funcional hasta que exista contrato aprobado.

### Reservas

- La agenda consulta `GET /getreservations` con `date` y, opcionalmente, `client_id`; los filtros de
  servicio, estado y texto se aplican en local sobre esa respuesta.
- El día, la vista (Agenda o Listado) y el cliente se guardan en `sessionStorage`, así que se
  conservan al pulsar **Actualizar** o al recargar. El refresco es manual: **Actualizar** vuelve a
  pedir el día seleccionado.
- Transiciones ofrecidas: `PENDING → CONFIRMED | CANCELLED` y `CONFIRMED → COMPLETED | CANCELLED`;
  las canceladas y completadas son definitivas. Cada cambio de estado parte de un `GET` reciente.
- La hora de fin se calcula con la duración del servicio. Un `409` conserva el formulario y lista
  las franjas ocupadas de ese día para elegir otra.

### Inicio, reservas de discos y configuración

- **Inicio** calcula cada contador con la respuesta actual de su API y enlaza a la sección de origen.
  Cada fuente carga y falla por separado.
- **Reservas de discos** usa la API de pedidos. Solo ofrece las transiciones que acepta el servidor:
  la entrega exige pago registrado y los pagos online no se registran a mano. Antes de cada cambio se
  relee el pedido para no pisar cambios de otra sesión. Los alquileres no tienen contrato administrativo.
- **Configuración** es una auditoría de solo lectura: ningún control guarda datos mientras no exista
  un contrato de persistencia.

# VinylLab — Documentación técnica

## OpenAPI (`openapi/`)
Especificaciones exportadas de cada API. FastAPI también las sirve en vivo en `/openapi.json` y `/docs`.

| Archivo | App |
|---------|-----|
| `openapi/movil_users.openapi.json` | `movil.user_movil_api:app` |
| `openapi/desktop_clients.openapi.json` | `desktop.client_desktop_api:app` |
| `openapi/movil_vinyls.openapi.json` | `movil.vinyl_movil_api:app` |
| `openapi/desktop_vinyls.openapi.json` | `desktop.vinyl_desktop_api:app` |
| `openapi/movil_services.openapi.json` | `movil.service_movil_api:app` |
| `openapi/desktop_services.openapi.json` | `desktop.service_desktop_api:app` |
| `openapi/movil_reservations.openapi.json` | `movil.reservation_movil_api:app` |
| `openapi/desktop_reservations.openapi.json` | `desktop.reservation_desktop_api:app` |
| `openapi/movil_orders.openapi.json` | `movil.order_movil_api:app` |
| `openapi/desktop_orders.openapi.json` | `desktop.order_desktop_api:app` |

Para regenerarlas tras cambiar endpoints:

```bash
python -c "import json; from movil.user_movil_api import app; open('docs/openapi/movil_users.openapi.json','w',encoding='utf-8').write(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + '\n')"
```

Las APIs móviles de usuarios, reservas y pedidos y las cinco APIs desktop requieren la misma clave
`VINYLLAB_JWT_SECRET` (mínimo 32 bytes) en su entorno al arrancar. El login
devuelve un Bearer JWT válido 60 minutos; cambiar la contraseña invalida los
tokens anteriores. Las rutas de perfil y reservas exigen ese token.
En PowerShell, configura una clave aleatoria y privada en cada terminal antes
de arrancar cada API; debe ser la misma para ambas:

```powershell
$env:VINYLLAB_JWT_SECRET = Read-Host "Clave JWT"
```

No incluyas la clave en el código ni la compartas.

Los pedidos usan PostgreSQL y dos APIs adicionales. Sus contratos, migración,
configuración, reglas de stock e idempotencia están en [orders-api.md](./orders-api.md).

Las APIs desktop también requieren una cuenta administrativa. Define
`VINYLLAB_ADMIN_FILE` con la ruta absoluta de un archivo **fuera del proyecto**
y dentro de un directorio con permisos restringidos a la cuenta que ejecuta el
servidor. Créalo una sola vez en una terminal local:

```powershell
$env:VINYLLAB_ADMIN_FILE = Read-Host "Ruta absoluta del archivo de administrador"
.\.venv\Scripts\python.exe -m models.admin_auth
```

El comando pide usuario y contraseña sin pasar esta última por argumentos; no
sobrescribe un archivo existente. Configura la misma ruta y clave JWT en cada
proceso desktop. En Windows, comprueba los permisos del directorio y del
archivo mediante sus propiedades de seguridad; el modo de creación no garantiza
por sí solo una ACL privada. Guarda las credenciales fuera del repositorio.
`POST /admin/login` devuelve el token administrativo, que debe enviarse como
`Authorization: Bearer ...` a las rutas desktop. Un token de cliente no sirve.
Al sustituir las credenciales se invalidan los tokens administrativos anteriores.

El login no incluye limitación de intentos. No expongas directamente las APIs
a Internet: para un despliegue real se necesitan HTTPS, control de acceso de
red, limitación de intentos y una solución transaccional para los datos.

### Levantar juntas las APIs desktop

`scripts/start_desktop_apis.ps1` arranca clientes, vinilos, servicios y reservas
(puertos 8100–8103) y, con `-DatabaseUrl`, pedidos (8104). Genera una
`VINYLLAB_JWT_SECRET` aleatoria compartida por todos los procesos de esa
ejecución y usa un único `VINYLLAB_ADMIN_FILE` (por defecto
`%LOCALAPPDATA%\VinylLab\desktop-admin.json`; si no existe, lanza
`python -m models.admin_auth`). Así, el token de `POST /admin/login` de
cualquiera de ellas sirve en todas. La clave y los PID se guardan en
`%LOCALAPPDATA%\VinylLab\desktop-apis`, fuera del repositorio; los registros, en
su subcarpeta `logs`. `scripts/stop_desktop_apis.ps1` los detiene.

```powershell
.\scripts\start_desktop_apis.ps1
.\scripts\stop_desktop_apis.ps1
```

El recorrido completo móvil–desktop con datos ficticios está en
[desktop-e2e.md](./desktop-e2e.md).

## Postman (`postman/`)
Una colección por spec. Cada petición incluye tests de código de estado. Cada colección necesita sus dos APIs (móvil en el puerto 8000 y desktop en el 8001):

| Colección | Spec | Arrancar |
|-----------|------|----------|
| `postman/001_users_clients.postman_collection.json` | `001-users-clients` | `uvicorn movil.user_movil_api:app --port 8000` y `uvicorn desktop.client_desktop_api:app --port 8001` |
| `postman/002_vinyl_catalog.postman_collection.json` | `002-vinyl-catalog` | `uvicorn movil.vinyl_movil_api:app --port 8000` y `uvicorn desktop.vinyl_desktop_api:app --port 8001` |
| `postman/003_services.postman_collection.json` | `003-services` | `uvicorn movil.service_movil_api:app --port 8000` y `uvicorn desktop.service_desktop_api:app --port 8001` |
| `postman/004_reservations.postman_collection.json` | `004-reservations` | `uvicorn movil.reservation_movil_api:app --port 8000` y `uvicorn desktop.reservation_desktop_api:app --port 8001` |

La colección de usuarios obtiene el token en la petición de login. Para la
colección de reservas, inicia también la API de usuarios con la misma clave,
inicia sesión con el cliente de ID 1 y coloca su `access_token` en la variable
de colección homónima. No guardes ni compartas el token en el repositorio.
La colección de reservas calcula las fechas al ejecutarse (un lunes con al menos
dos semanas de antelación) y borra al final las reservas que crea. Ejecuta la
carpeta *Mobile* antes que *Desktop*.

Cada carpeta *Desktop* inicia sesión antes de las demás peticiones. Define
`admin_username` y `admin_password` en un entorno local de Postman; no exportes
ni subas esos valores o los tokens. Las colecciones usan `admin_access_token`
para las peticiones desktop.

Importa la colección en Postman (variables `movil_url` y `desktop_url` ya configuradas) o ejecútala con Newman:

```bash
npx newman run docs/postman/002_vinyl_catalog.postman_collection.json
```

> Las colecciones **escriben** en `ddbb/`. Utiliza una copia aislada de los datos para probarlas; no restaures archivos sin preservar antes los cambios que quieras conservar.

Usuarios de ejemplo: `ana@vinyllab.com`, `carlos@vinyllab.com` y `lucia@vinyllab.com`, contraseña `password123`.

## SQL (`../sql/`)
Scripts PostgreSQL numerados por entidad, para ejecutarlos en orden (las FK dependen del orden):

```bash
psql -d vinyllab -f sql/ddl/01_users.sql
psql -d vinyllab -f sql/ddl/02_vinyls.sql
psql -d vinyllab -f sql/ddl/03_services.sql
psql -d vinyllab -f sql/ddl/04_reservations.sql
psql -d vinyllab -f sql/ddl/05_orders.sql
psql -d vinyllab -f sql/dml/01_users.sql
psql -d vinyllab -f sql/dml/02_vinyls.sql
psql -d vinyllab -f sql/dml/03_services.sql
psql -d vinyllab -f sql/dml/04_reservations.sql
psql -d vinyllab -f sql/dml/05_orders.sql
```

`04_reservations.sql` necesita la extensión `btree_gist` (el script la crea) para la restricción `EXCLUDE` que impide solapes.

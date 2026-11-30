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

Para regenerarlas tras cambiar endpoints:

```bash
python -c "import json; from movil.user_movil_api import app; open('docs/openapi/movil_users.openapi.json','w',encoding='utf-8').write(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + '\n')"
```

Las APIs móviles de usuarios y reservas requieren la misma clave
`VINYLLAB_JWT_SECRET` (mínimo 32 bytes) en su entorno al arrancar. El login
devuelve un Bearer JWT válido 60 minutos; cambiar la contraseña invalida los
tokens anteriores. Las rutas de perfil y reservas exigen ese token.
En PowerShell, configura una clave aleatoria y privada en cada terminal antes
de arrancar cada API; debe ser la misma para ambas:

```powershell
$env:VINYLLAB_JWT_SECRET = Read-Host "Clave JWT"
```

No incluyas la clave en el código ni la compartas.

**Seguridad pendiente:** las APIs desktop aún no requieren autenticación. No
expongas estas APIs ni datos personales a redes no confiables o producción hasta
implementar y comprobar la protección administrativa.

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
psql -d vinyllab -f sql/dml/01_users.sql
psql -d vinyllab -f sql/dml/02_vinyls.sql
psql -d vinyllab -f sql/dml/03_services.sql
psql -d vinyllab -f sql/dml/04_reservations.sql
```

`04_reservations.sql` necesita la extensión `btree_gist` (el script la crea) para la restricción `EXCLUDE` que impide solapes.

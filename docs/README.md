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

## Postman (`postman/`)
Una colección por spec. Cada petición incluye tests de código de estado. Cada colección necesita sus dos APIs (móvil en el puerto 8000 y desktop en el 8001):

| Colección | Spec | Arrancar |
|-----------|------|----------|
| `postman/001_users_clients.postman_collection.json` | `001-users-clients` | `uvicorn movil.user_movil_api:app --port 8000` y `uvicorn desktop.client_desktop_api:app --port 8001` |
| `postman/002_vinyl_catalog.postman_collection.json` | `002-vinyl-catalog` | `uvicorn movil.vinyl_movil_api:app --port 8000` y `uvicorn desktop.vinyl_desktop_api:app --port 8001` |
| `postman/003_services.postman_collection.json` | `003-services` | `uvicorn movil.service_movil_api:app --port 8000` y `uvicorn desktop.service_desktop_api:app --port 8001` |
| `postman/004_reservations.postman_collection.json` | `004-reservations` | `uvicorn movil.reservation_movil_api:app --port 8000` y `uvicorn desktop.reservation_desktop_api:app --port 8001` |

La colección de reservas calcula las fechas al ejecutarse (un lunes con al menos dos semanas de antelación) y borra al final las reservas que crea. Ejecuta la carpeta *Mobile* antes que *Desktop*.

Importa la colección en Postman (variables `movil_url` y `desktop_url` ya configuradas) o ejecútala con Newman:

```bash
npx newman run docs/postman/002_vinyl_catalog.postman_collection.json
```

> Las colecciones **escriben** en `ddbb/` (la de usuarios crea un usuario de prueba; las de vinilos, servicios y reservas crean y borran sus propios registros, pero reescriben el JSON). Restaura los datos con `git checkout -- ddbb/`.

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

# VinylLab — Documentación técnica

## OpenAPI (`openapi/`)
Especificaciones exportadas de cada API. FastAPI también las sirve en vivo en `/openapi.json` y `/docs`.

| Archivo | App |
|---------|-----|
| `openapi/movil_users.openapi.json` | `movil.user_movil_api:app` |
| `openapi/desktop_clients.openapi.json` | `desktop.client_desktop_api:app` |

Para regenerarlas tras cambiar endpoints:

```bash
python -c "import json; from movil.user_movil_api import app; open('docs/openapi/movil_users.openapi.json','w',encoding='utf-8').write(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + '\n')"
```

## Postman (`postman/`)
`postman/001_users_clients.postman_collection.json` cubre la spec `001-users-clients`. Cada petición incluye tests de código de estado y comprueba que no se expone ninguna contraseña (CA-8).

1. Arranca las APIs:
   ```bash
   uvicorn movil.user_movil_api:app --port 8000
   uvicorn desktop.client_desktop_api:app --port 8001
   ```
2. Importa la colección en Postman (variables `movil_url` y `desktop_url` ya configuradas) o ejecútala con Newman:
   ```bash
   npx newman run docs/postman/001_users_clients.postman_collection.json
   ```

> La colección **escribe** en `ddbb/users_ddbb.json` (crea un usuario de prueba). Restaura los datos con `git checkout -- ddbb/users_ddbb.json`.

Usuarios de ejemplo: `ana@vinyllab.com` y `carlos@vinyllab.com`, contraseña `password123`.

## SQL (`../sql/`)
Scripts PostgreSQL numerados por entidad, para ejecutarlos en orden (las FK dependen del orden):

```bash
psql -d vinyllab -f sql/ddl/01_users.sql
psql -d vinyllab -f sql/dml/01_users.sql
```

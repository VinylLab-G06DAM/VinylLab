# Constitución de VinylLab

Principios no negociables. Todo `plan.md` debe comprobar que los cumple (sección *Constitution Check*). Cualquier excepción debe justificarse por escrito en el plan.

## I. La especificación primero
Ningún endpoint, modelo o tabla se implementa sin una `spec.md` aprobada (estado `Clarified` o posterior). Los cambios de comportamiento se reflejan primero en la spec.

## II. Una API, dos clientes
- La API FastAPI sirve a **Móvil** (`movil/`, cliente final) y **Desktop** (`desktop/`, administrador).
- Ambos comparten los modelos de `models/` y la misma capa de datos. La lógica de negocio vive en `models/` (o en un servicio compartido), nunca duplicada en los routers.

## III. Una entidad por archivo
`user`, `vinyl`, `service` y `reservation` viven en archivos separados para evitar conflictos de Git entre responsables (ver [../TASK.md](../TASK.md)).

## IV. Datos: JSON ahora, PostgreSQL después
- Fase actual: persistencia en `ddbb/*.json`.
- Toda lectura/escritura pasa por funciones de acceso a datos (`read*`, `insert*`, `update*`, `delete*`). Los routers nunca abren ficheros directamente, para que la migración a PostgreSQL solo cambie esa capa.

## V. Convenciones HTTP / JSON
- JSON en todas las peticiones y respuestas; cuerpos validados con modelos Pydantic.
- Separación clara de parámetros: **path** (`/vinyls/{id}`), **query** (`?date=...&client_id=...`) y **body**.
- Códigos de estado:
  - `200` lectura/actualización correcta · `201` creación
  - `400` datos inválidos o regla de negocio incumplida
  - `401` credenciales ausentes o inválidas
  - `404` recurso inexistente
  - `409` duplicado o solape de franja horaria

## VI. Seguridad
- Las contraseñas se guardan siempre con hash (PBKDF2 + salt); nunca en texto plano ni en respuestas.
- Las respuestas públicas usan modelos sin campos sensibles (p. ej. `UserPublic`).

## VII. Consistencia de reservas
Regla centralizada: dos reservas activas (`PENDING`/`CONFIRMED`) no pueden solaparse en la misma fecha. Se valida en la API y, tras la migración, también con restricciones/transacciones en PostgreSQL.

## VIII. Verificable
Cada criterio de aceptación de una spec debe poder comprobarse con un test `pytest` (`fastapi.testclient`) o una petición documentada en `/docs`.

## IX. Simplicidad
Se implementa lo que pide la spec, nada más. Sin dependencias nuevas sin justificarlas en el plan.

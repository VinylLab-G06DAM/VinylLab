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

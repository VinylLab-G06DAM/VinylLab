# Plan técnico: Frontends integrados del Sprint 03

- **Spec:** [spec.md](./spec.md)
- **Estado:** In Progress

## 1. Fuente de verdad

Los JSON de `docs/openapi/` gobiernan rutas, DTOs y errores. Cualquier cambio de
contrato se realiza primero allí y después en API, mocks y clientes. Figma
gobierna la jerarquía visual, salvo diferencias registradas por accesibilidad o
por ausencia de contrato.

## 2. Arquitectura objetivo

```text
Android (Expo) ─┐
                ├─ HTTPS/JWT ─ APIs FastAPI ─ persistencia
Desktop         ┘
       ↑                    ↑
  DTOs/estados        OpenAPI + tests
```

- Android mantiene pantalla, transporte y validación de contratos separados.
- Desktop usará React, TypeScript y Electron, con un cliente HTTP tipado y URLs
  de las cuatro APIs por entorno.
- Los estados remotos se modelan como `loading | success | empty | error`; las
  escrituras tienen un estado `busy` y deshabilitan reenvíos.
- `401` limpia o invalida la sesión; `409` conserva el formulario y ofrece una
  recuperación; `400/404/500` muestran mensajes contextualizados.

## 3. Fases

1. Cerrar la revisión visual móvil y aceptar diferencias.
2. Derivar o definir DTOs desde OpenAPI y centralizar errores.
3. Implementar login, agenda diaria y reservas de recepción en desktop.
4. Implementar CRUD de servicios; abrir un cambio de contrato para horarios.
5. Añadir pruebas de estados y un E2E de sincronización.
6. Generar memoria, demostración y defensa; empaquetar ambas apps.

## 4. Verificación

- Tests unitarios de validadores y transporte.
- Tests de componentes para Loading, Empty, Error, Success y validación.
- Tests de API existentes más prueba de conflicto y autenticación administrativa.
- Recorrido E2E: crear reserva desde Android, refrescar la fecha en desktop,
  confirmar o cancelar desde recepción y comprobar el nuevo estado en Android.

## 5. Riesgos

- Las cuatro APIs desktop deben ejecutarse a la vez con la misma clave JWT y
  credenciales administrativas; las URLs deben ser distintas y configurables.
- JSON no ofrece sincronización transaccional segura para uso concurrente real.
- No se debe fabricar disponibilidad o gestión de horarios sin OpenAPI.
- La validación visual final depende de recuperar acceso detallado a Figma.

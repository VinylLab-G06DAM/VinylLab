# Plan técnico: Frontends integrados del Sprint 03

- **Spec:** [spec.md](./spec.md)
- **Estado:** In Progress

## 1. Fuente de verdad

Los JSON de `docs/openapi/` gobiernan rutas, DTOs y errores. Cualquier cambio de
contrato se realiza primero allí y después en API, mocks y clientes. Figma
gobierna la jerarquía visual, salvo diferencias registradas por accesibilidad o
por ausencia de contrato.

La arquitectura detallada, las variables por entorno, el ciclo de sesión y la
trazabilidad de los nodos desktop están versionados en
[desktop-architecture.md](./desktop-architecture.md). La plataforma aprobada el
2026-12-06 es React + TypeScript dentro de una aplicación Electron instalada.

## 2. Arquitectura objetivo

```text
Android (Expo) ─┐
                ├─ HTTPS/JWT ─ APIs FastAPI ─ persistencia
Desktop         ┘
       ↑                    ↑
  DTOs/estados        OpenAPI + tests
```

- Android mantiene pantalla, transporte y validación de contratos separados.
- Desktop usará React, TypeScript y Electron. El renderer solo contiene UI y
  estado; el preload publica una superficie IPC mínima y tipada; el proceso
  principal valida la configuración, conserva la sesión en memoria y realiza
  las solicitudes HTTP a las cuatro APIs base.
- Las URL se configuran mediante `VINYLLAB_DESKTOP_*_API_URL`, sin prefijo
  `VITE_`, y nunca se exponen junto con credenciales o JWT al renderer.
- Los estados remotos se modelan como `loading | success | empty | error`; las
  escrituras tienen un estado `busy` y deshabilitan reenvíos.
- `401` limpia o invalida la sesión; `409` conserva el formulario y ofrece una
  recuperación; `400/404/500` muestran mensajes contextualizados.

## 3. Fases

1. Aplicar los límites aprobados para renderer, preload y main.
2. Cerrar la revisión visual móvil y aceptar diferencias.
3. Derivar o definir DTOs desde OpenAPI y centralizar errores.
4. Implementar login, agenda diaria y reservas de recepción en desktop.
5. Implementar CRUD de clientes, vinilos y servicios; abrir cambios de contrato
   para alquileres administrativos, horarios y configuración.
6. Añadir pruebas de estados y un E2E de sincronización.
7. Generar memoria, demostración y defensa; empaquetar ambas apps.

## 4. Verificación

- Tests unitarios de validadores y transporte.
- Tests de componentes para Loading, Empty, Error, Success y validación.
- Tests de API existentes más prueba de conflicto y autenticación administrativa.
- Recorrido E2E: crear reserva desde Android, refrescar la fecha en desktop,
  confirmar o cancelar desde recepción y comprobar el nuevo estado en Android.

## 5. Riesgos

- Las cuatro APIs base desktop deben ejecutarse a la vez con la misma clave JWT
  y credenciales administrativas; las URL deben ser distintas y configurables.
- El contrato de pedidos es una quinta API administrativa, pero no cubre la
  pantalla Figma de reservas de discos; esa pantalla permanece bloqueada hasta
  aprobar un contrato de alquiler administrativo.
- JSON no ofrece sincronización transaccional segura para uso concurrente real.
- No se debe fabricar disponibilidad o gestión de horarios sin OpenAPI.
- La referencia visual desktop está localizada en Figma Components, nodo
  `250:2179`; la revisión final requiere comparar cada frame a 1440×1024.

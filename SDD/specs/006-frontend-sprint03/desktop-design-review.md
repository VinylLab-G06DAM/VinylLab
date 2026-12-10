# Revisión visual desktop a 1440×1024

- **Issue:** #59, parte de #31
- **Referencia:** Figma `Components/Desktop (1440×1024)`, nodo
  [`250:2179`](https://www.figma.com/design/w4pDWJzOAFTZbUZoLuRzCV/VinylLab?node-id=250-2179)
- **Evidencia:** [`evidence/desktop-1440x1024/`](./evidence/desktop-1440x1024/), generada el 2026-12-08
- **Estado:** capturas reproducibles y diferencias registradas. La superposición píxel a píxel con
  los frames está **pendiente**: el archivo de Figma exige sesión (respuesta `403` sin ella) y no se
  pudieron exportar los frames desde este entorno. Debe completarla una persona del equipo con acceso.

## 1. Cómo reproducir las capturas

Desde `desktop-app/`, con las dependencias instaladas:

```powershell
npm run capture:screens
```

El script [`scripts/capture-screens.mjs`](../../../desktop-app/scripts/capture-screens.mjs) arranca
Vite en modo `mock`, abre una ventana de Electron cuyo contenido mide exactamente 1440×1024
(`useContentSize`, factor de zoom 1) y recorre cada escenario. Si una captura no mide 1440×1024,
el script falla. Los datos son ficticios ([`src/mocks/fakeDesktopApi.ts`](../../../desktop-app/src/mocks/fakeDesktopApi.ts))
y aplican las mismas reglas que las APIs (solapes, horario, transiciones de pedidos, `409` de borrado).

Para revisar a mano: `npm run dev:mock` y abrir `http://localhost:5174/`. El parámetro
`?escenario=` admite `login`, `vacio`, `error`, `lento` y `sin-pedidos`. El usuario ficticio es
`recepcion` / `demo-recepcion-2026`. Este modo nunca se incluye en el build de Electron.

Para comparar con Figma: exportar cada frame a 1x y superponerlo al 50 % de opacidad sobre la
captura con el mismo nombre. Anotar en la tabla las diferencias que no estén ya registradas.

## 2. Pantallas

Todas las capturas miden 1440×1024 px.

| Pantalla | Frame Figma | Captura | Diferencias aceptadas | Tipo |
|---|---|---|---|---|
| Acceso | — | `00-login-401.png`, `14-sesion-caducada.png` | El error se muestra como alerta enfocable y explica si la sesión caducó o la API la rechazó. | Accesibilidad |
| Inicio | `250:2180` | `01-inicio.png` | Sin porcentajes de ocupación, ingresos ni alertas; solo contadores derivados de las APIs y enlazados a su sección. | Contrato |
| Servicios | Navegación | `02-servicios.png`, `02b-servicios-validacion.png` | Sin horarios ni festivos. Los servicios con reservas se marcan «No eliminable» y solo se ofrece desactivarlos. | Contrato / alcance |
| Discos | Navegación | `03-discos.png`, `03b-discos-no-eliminable.png` | «Sin stock» y «No eliminable» se muestran como texto, no solo como color. Un `409` al borrar ofrece desactivar. | Accesibilidad / contrato |
| Reservas (agenda) | `250:3327` | `04-reservas-agenda.png` | Agenda por horas como lista ordenada, sin calendario de huecos libres ni capacidad: no existe endpoint de disponibilidad. | Contrato / accesibilidad |
| Reservas de servicios (listado) | `250:3013` | `05-reservas-listado.png`, `06-reservas-conflicto-409.png` | Tras un `409` se listan las franjas ocupadas del día, no las libres. Fecha y hora con controles nativos accesibles. | Contrato / accesibilidad |
| Reservas de discos | `250:2562` | `07-reservas-de-discos.png`, `07b-reservas-de-discos-detalle.png`, `13-pedidos-sin-configurar.png` | Muestra pedidos de discos (`desktop_orders`); los alquileres no tienen contrato administrativo. La entrega se bloquea, con su motivo, hasta registrar el pago. | Contrato |
| Clientes | `250:3845` | `08-clientes.png`, `11-estado-vacio.png` | Sin total gastado ni preferencias: no se derivan de los contratos. | Contrato |
| Configuración | `250:4327` | `09-configuracion.png` | Auditoría de solo lectura, sin controles que prometan guardar. | Alcance |

Diferencias comunes: los textos de estado tienen equivalente para lector de pantalla, los diálogos
atrapan el foco y lo devuelven al cerrarse, y los formularios marcan los campos con `aria-invalid` y
mensajes asociados. El registro de diferencias de contrato con motivo y siguiente acción está en
[`desktop-architecture.md`](./desktop-architecture.md#6-diferencias-que-requieren-backend-o-decisión).

Ajustes visuales hechos durante esta revisión: las etiquetas de estado ya no se fuerzan a mayúscula
inicial («Sin stock», no «Sin Stock»), los estados de la auditoría no se parten en dos líneas y el
placeholder de búsqueda de Discos cabe completo a 1440 px.

## 3. Evidencia de estados y errores

| Caso | Captura | Prueba automatizada |
|---|---|---|
| Loading | `10-estado-carga.png` | `src/components/StateViews.test.tsx`; `App.integration.test.tsx` (matriz por sección) |
| Empty | `11-estado-vacio.png` | `App.integration.test.tsx` (Clientes, Discos, Servicios, Reservas, Reservas de discos) |
| Error `500` y reintento | `12-estado-error-500.png` | `App.integration.test.tsx`; `electron/api-client.test.ts` |
| Success | `01`–`09` | Pruebas de cada página y flujos integrados |
| Validación local | `02b-servicios-validacion.png` | Pruebas de página y de `*-utils` |
| `400` de regla de negocio | — | `App.integration.test.tsx` (domingo cerrado, formulario conservado) |
| `401` y sesión caducada | `00-login-401.png`, `14-sesion-caducada.png` | `App.integration.test.tsx`; `electron/api-client.test.ts` |
| `404` | — | `App.integration.test.tsx` (ficha eliminada por otra sesión) |
| `409` | `03b-discos-no-eliminable.png`, `06-reservas-conflicto-409.png` | `App.integration.test.tsx`; pruebas de Discos, Servicios, Reservas y pedidos |
| API de pedidos sin configurar | `13-pedidos-sin-configurar.png` | `DiscReservationsPage.test.tsx`; `electron/api-client.test.ts` |
| Respuesta incompatible con OpenAPI | — | `electron/openapi-contract.test.ts` |

## 4. Pendiente

- Superponer cada captura con su frame de Figma y anotar diferencias de espaciado, tipografía o color.
- Registrar la aceptación del equipo en #59.

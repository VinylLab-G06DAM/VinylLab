# E2E móvil–desktop: una reserva de Android en la agenda de recepción

Comprueba que una reserva creada desde Android aparece en el escritorio y que los cambios
administrativos vuelven a Android. Todos los datos son ficticios.

## 1. E2E automatizado (APIs reales, sin interfaz)

[`tests/test_mobile_desktop_e2e.py`](../tests/test_mobile_desktop_e2e.py) ejecuta las aplicaciones
FastAPI reales con almacenamiento temporal y repite las mismas peticiones que hacen
`mobile-app/src/personalApi.js` y `desktop-app/electron/api-client.ts`:

1. Android registra a «Elena Prueba» (`elena.prueba@ejemplo.test`), inicia sesión y reserva
   «Limpieza de vinilos» para el viernes 2026-12-04 de 10:00 a 10:45 (`POST /postreservation`).
2. Recepción inicia sesión una sola vez en `POST /admin/login` de la API de clientes y usa el mismo
   token en reservas, servicios y clientes. Ve la reserva `PENDING` en `GET /getreservations?date=…`.
3. Recepción la confirma (`PUT /putreservation/{id}` con `CONFIRMED`) y Android la lee confirmada.
4. Recepción la mueve de 10:00 a 11:00 y Android recibe la nueva franja.
5. Una cancelación desde Android libera la franja en el escritorio; un solape previo devolvía `409`.
6. Con reservas asociadas, borrar el servicio devuelve `409` y recepción lo desactiva.
7. Un token de cliente no sirve en las APIs desktop, ni uno administrativo en las móviles (`401`).

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_mobile_desktop_e2e.py -q
```

La prueba se ejecuta también en CI con el resto de `tests/`. No modifica `ddbb/`.

## 2. E2E manual con las dos aplicaciones

Preparación, con una copia de los datos de `ddbb/` si quieres conservarlos:

1. Arranca el flujo Android: `.\scripts\start_android_flow.ps1` (APIs móviles 8000–8004, emulador y Metro).
2. En otra terminal arranca las APIs desktop: `.\scripts\start_desktop_apis.ps1` (8100–8103, y 8104 con
   `-DatabaseUrl`). Ambos grupos leen los mismos archivos `ddbb/`, así que comparten reservas.
3. Arranca el escritorio en esa misma terminal con las variables que imprime el script y `npm run dev`
   desde `desktop-app/`.

Recorrido y resultado esperado:

| Paso | Aplicación | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Android | Crear cuenta «Elena Prueba», `elena.prueba@ejemplo.test`, contraseña ficticia | Sesión iniciada |
| 2 | Android | Reservar «Limpieza de vinilos» el próximo día laborable a las 10:00 | Reserva «Pendiente» |
| 3 | Escritorio | Reservas → elegir ese día → **Actualizar** | Aparece a las 10:00 con Elena Prueba y estado «Pendiente» |
| 4 | Escritorio | Abrir la ficha → **Confirmar** | Estado «Confirmada» |
| 5 | Android | Mis reservas → refrescar | La reserva aparece «Confirmada» |
| 6 | Escritorio | **Editar o reasignar** → hora 11:00 → Guardar | Franja 11:00–11:45 |
| 7 | Android | Mis reservas → refrescar | Muestra 11:00–11:45 |
| 8 | Escritorio | Nueva reserva de otro cliente a las 11:15 | `409`: «Franja no disponible», formulario conservado y franjas ocupadas listadas |

Evidencia a conservar: una captura por paso en cada aplicación, con la hora del sistema visible.
Al terminar, ejecuta `.\scripts\stop_desktop_apis.ps1` y `.\scripts\stop_android_flow.ps1`.

## 3. Estado de la ejecución

- **Automatizado:** ejecutado el 2026-12-08, 3 pruebas en verde.
- **APIs desktop reales con el cliente del escritorio:** ejecutado el 2026-12-08 con
  `start_desktop_apis.ps1` y `electron/live-api.test.ts`. Un único login sirvió en las cuatro APIs y
  todas las respuestas superaron la validación del cliente.
- **Manual con emulador:** pendiente. No se ha ejecutado todavía; requiere el emulador Android y una
  persona que recorra las dos interfaces. Debe registrarse la evidencia en #59.

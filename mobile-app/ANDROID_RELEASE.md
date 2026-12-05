# Compilación Android interna

Seguimiento de la issue de despliegue derivada de [#30](https://github.com/VinylLab-G06DAM/VinylLab/issues/30) y de la [PR #32](https://github.com/VinylLab-G06DAM/VinylLab/pull/32).

## Decisiones del equipo

| Decisión | Valor |
|---|---|
| Versión mínima | Android 7.0 (API 24), mínimo de Expo SDK 58. |
| Canal de pruebas | Ejecución manual de `Android internal APK`; publica durante 14 días una APK `release`, su checksum, el manifiesto de URL y el informe de entorno. No se distribuye por Play Store. |
| Responsable de compilación y entrega | Mantenedor de `mobile-app/` (`@YangpengNi` en esta entrega). |
| Responsable de URL, proxy y certificado | Responsable de infraestructura del entorno de pruebas. Debe mantener las cinco variables de repositorio y el certificado HTTPS. |
| Responsable del JWT y APIs | Responsable de backend. Configura la misma `VINYLLAB_JWT_SECRET` privada en usuarios, reservas y pedidos; nunca la entrega al cliente. |
| Responsable de aceptación | Revisor de la issue: ejecuta el recorrido ficticio y completa el registro inferior. |

La versión mínima procede del SDK fijado en `package.json`. Si se cambia Expo,
se debe revisar antes de volver a distribuir una APK.

## Configuración del entorno

La acción lee cinco variables de GitHub Actions. Sus valores son direcciones
públicas de configuración, no secretos, pero deben apuntar al entorno aislado
del equipo y usar HTTPS. No se proporciona un valor por defecto para evitar
generar por error una APK conectada a otro entorno.

| Variable del repositorio | URL HTTPS exacta | Estado |
|---|---|---|
| `ANDROID_VINYL_API_URL` | Pendiente de configurar por infraestructura | Bloquea la compilación |
| `ANDROID_SERVICE_API_URL` | Pendiente de configurar por infraestructura | Bloquea la compilación |
| `ANDROID_USER_API_URL` | Pendiente de configurar por infraestructura | Bloquea la compilación |
| `ANDROID_RESERVATION_API_URL` | Pendiente de configurar por infraestructura | Bloquea la compilación |
| `ANDROID_ORDER_API_URL` | Pendiente de configurar por infraestructura | Bloquea la compilación |

Cada valor puede incluir el prefijo publicado por el proxy, por ejemplo
`https://HOST_DEL_EQUIPO/vinyls`, pero el ejemplo no es una URL operativa. El
validador rechaza HTTP, credenciales, query, fragmentos o una variable ausente.
Las variables se integran en el bundle porque empiezan por `EXPO_PUBLIC_`;
por ello solo contienen direcciones. `VINYLLAB_JWT_SECRET` vive en el servidor.

## Generar y descargar la APK

1. En GitHub, abrir **Settings → Secrets and variables → Actions → Variables**
   y definir las cinco variables de la tabla.
2. Abrir **Actions → Android internal APK → Run workflow** sobre la rama que se
   quiera probar. Mantener activada **Crear datos ficticios y comprobar las
   cinco APIs** para la ejecución de aceptación.
3. La acción ejecuta las pruebas, valida HTTPS y realiza el recorrido automático
   de catálogos, registro, acceso, perfil y creación, listado y cancelación de
   una reserva y un pedido ficticio. Después genera el proyecto nativo y compila `app-release.apk`.
4. Descargar el artefacto `vinyllab-android-internal`, descomprimirlo y verificar
   que el SHA-256 coincide con `app-release.apk.sha256`.

El artefacto incluye `android-release-manifest.json`, que registra el commit,
la referencia y las cinco URL integradas, y `team-smoke-report.json`, que
registra el resultado automático. Ninguno contiene la contraseña ficticia, el
token ni la clave JWT. La cuenta ficticia permanece en el entorno para poder
auditar la prueba y el responsable de backend puede eliminarla después.

Las pull requests solo ejecutan las pruebas unitarias y de interfaz. La APK se
crea exclusivamente mediante `workflow_dispatch`, para que no se publique una
compilación sin las variables del entorno acordado.

## Instalar

El teléfono debe admitir Android 7.0 o posterior. Habilitar temporalmente la
instalación desde la aplicación que abre el APK o instalarlo con ADB:

```powershell
adb devices -l
adb install -r .\app-release.apk
```

La APK es solo para datos ficticios. Tras terminar la prueba, se puede borrar
desde Ajustes de Android. No compartirla fuera del equipo: contiene las cinco
URL del entorno, aunque no contiene la clave JWT ni contraseñas.

## Recorrido de aceptación

El informe automático demuestra que las cinco APIs responden con la misma
configuración que se empaqueta. No sustituye el recorrido desde la APK: el
revisor debe instalar exactamente el artefacto de esa ejecución y completar:

1. Confirmar que Discos y Servicios cargan desde el entorno del equipo.
2. Crear una cuenta ficticia e iniciar sesión.
3. Abrir Perfil, editar un dato ficticio, guardar y volver a cargarlo.
4. Crear una reserva futura, comprobarla en Próximas y cancelarla.
5. Abrir Historial y comprobar que la reserva figura como Cancelada.
6. Cerrar sesión y comprobar que Perfil y Reservas vuelven a exigir acceso.
7. Añadir un disco a la cesta, modificar la cantidad y quitarlo; volver a
   añadirlo y confirmar una recogida con pago en tienda.
8. Repetir con envío, completar la dirección española y comprobar que la
   confirmación muestra 5 EUR de envío y el total devuelto por la API.
9. Abrir **Mis pedidos**, comprobar el historial y entrar en el detalle. Verificar
   líneas, subtotal, envío, total, modalidad, preparación y pago.
10. Cancelar un pedido cancelable después de confirmar el diálogo. Si estaba
    pagado, comprobar que primero indica **Reembolso solicitado** y que solo
    muestra **Reembolso confirmado** cuando la API devuelve `REFUNDED`.

## Registro

| Campo | Resultado |
|---|---|
| Compilación local | Correcta el 4 de diciembre de 2026 con Expo SDK 58, `minSdk 24`, `compileSdk 37` y `targetSdk 36`. |
| APK de verificación | 68.711.551 bytes; SHA-256 `911C1001AE7BDE3896DD291C1FBF16203566C4B5587EE1F3DF9D4C63A2A37F63`. Se generó con direcciones `android-test.example`, no operativas, y no se distribuye. |
| Pruebas automatizadas | 23 pruebas del cliente y 11 de interfaz superadas; incluyen cesta, importes de API, conflicto de stock, sesión caducada, listado y detalle de pedidos propios, cancelación, estados de reembolso, historial vacío, manifiesto, recorrido del entorno simulado y rechazo del secreto JWT. |
| Bundle y secreto JWT | El bundle no contiene `VINYLLAB_JWT_SECRET`; la acción repite esta comprobación antes de publicar el artefacto. |
| Commit y ejecución de Actions | Pendiente de subir el cambio y ejecutar el workflow con el entorno del equipo. |
| Cinco URL HTTPS | El validador, el manifiesto y la prueba automática quedaron implementados; faltan los cinco valores reales del entorno. |
| Android probado | Pendiente |
| Catálogos | Pendiente |
| Registro y perfil | Pendiente |
| Crear, consultar y cancelar reserva | Pendiente |
| Cesta y confirmar pedido | Pendiente |
| Consultar detalle y cancelar pedido | Pendiente |
| Resultado global | Compilación instalable y recorrido automático implementados; la aceptación desde la APK queda bloqueada hasta configurar las cinco URL del equipo. |

Para un fallo se anotan: paso, usuario ficticio, respuesta HTTP sin token,
resultado visible y si se reproduce después de reinstalar la APK.

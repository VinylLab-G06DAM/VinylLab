# Arranque reproducible de VinylLab en Android

Esta guía lleva un clon limpio del repositorio hasta la aplicación abierta en
un emulador o en un teléfono conectado por USB. El script prepara el entorno
del proyecto, PostgreSQL, las cinco APIs, ADB y Expo. No contiene claves del
servidor ni modifica la configuración global de Android.

## 1. Preparar un ordenador nuevo

Se necesita Windows 10 u 11 con virtualización habilitada y estas herramientas:

1. **Python 3.11 o posterior**, disponible como `python.exe`.
2. **Node.js LTS**, con `node.exe` y `npm.cmd` en `PATH`.
3. **Docker Desktop**, iniciado y con contenedores Linux habilitados.
4. **Android Studio**, con el Android SDK instalado.
5. En **Android Studio → SDK Manager**:
   - SDK Platform de Android 36;
   - Android SDK Platform-Tools;
   - Android Emulator;
   - Android SDK Command-line Tools (latest).

No hace falta crear el emulador a mano. Si no existe ninguno, el script acepta
las licencias del SDK, descarga la imagen `google_apis` de API 36 y crea
`VinylLab_API_36`. La primera ejecución necesita conexión a Internet para las
dependencias, la imagen de Android y la imagen de PostgreSQL.

Tras clonar el repositorio, abre PowerShell en su raíz. Si Windows bloquea los
scripts descargados, habilítalos únicamente para esa consola:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
```

Se puede comprobar el ordenador sin iniciar servicios:

```powershell
.\scripts\start_android_flow.ps1 -CheckOnly
```

## 2. Emulador desde cero

Ejecuta:

```powershell
.\scripts\start_android_flow.ps1 -Target emulator
```

Si Docker Desktop está instalado pero detenido, el script lo inicia en segundo
plano y espera hasta tres minutos a que su motor Linux esté disponible.

Si ya hay un único AVD, se reutiliza. Para elegir uno concreto:

```powershell
.\scripts\start_android_flow.ps1 -Target emulator -AvdName NAMI_API_36
```

La automatización realiza, en orden:

1. valida Python, Node.js, Docker, Android SDK, ADB y Emulator;
2. crea `.venv` e instala `requirements.txt` cuando faltan;
3. ejecuta `npm ci` cuando falta `mobile-app/node_modules`;
4. crea y arranca PostgreSQL 16 mediante `compose.android-dev.yaml`;
5. aplica los cinco DDL y migra los usuarios y vinilos actuales solo mientras
   no existan pedidos ni alquileres;
6. genera claves locales aleatorias para PostgreSQL y JWT;
7. crea o arranca Android y espera `sys.boot_completed=1`;
8. verifica Android 7.0 / API 24 o posterior;
9. arranca y comprueba las APIs de los puertos 8000–8004;
10. configura `adb reverse` para las APIs y Metro;
11. arranca Expo en el puerto 8081 e instala o abre Expo Go en Android.

Cada operación ADB tiene un límite de tiempo. Si el servidor ADB se bloquea, la
automatización termina el proceso atascado, reinicia el servidor y repite el
comando una vez; nunca queda esperando indefinidamente.

El primer arranque tarda más por las descargas. El script no termina con éxito
hasta que las cinco APIs y Metro están escuchando.

## 3. Teléfono Android nuevo por USB

Android exige que tres pasos se hagan físicamente en el teléfono y no permite
automatizarlos: desbloquearlo, habilitar la depuración y aceptar la huella RSA.

1. En **Ajustes → Información del teléfono**, pulsa siete veces **Número de
   compilación**.
2. En **Opciones de desarrollador**, activa **Depuración USB**.
3. Conecta el cable de datos, desbloquea el teléfono y acepta **Permitir
   depuración USB**. Marca la confianza permanente solo si es un ordenador del
   equipo.
4. Comprueba que aparezca con estado `device`:

```powershell
adb devices -l
```

5. Ejecuta el mismo flujo para dispositivo físico:

```powershell
.\scripts\start_android_flow.ps1 -Target device
```

Con varios teléfonos conectados, selecciona el número de serie mostrado por
ADB:

```powershell
.\scripts\start_android_flow.ps1 -Target device -DeviceSerial SERIE_ADB
```

El script usa `adb reverse`, por lo que un teléfono conectado por USB consume
`127.0.0.1:8000–8004` y `127.0.0.1:8081` del ordenador. No hay que exponer los
puertos a la red Wi-Fi ni modificar el firewall.

## 4. Comprobar y detener

Para revisar procesos, puertos, dispositivo, arranque de Android y aplicación
en primer plano:

```powershell
.\scripts\status_android_flow.ps1
```

Para detener Metro y las cinco APIs, conservando el emulador y PostgreSQL:

```powershell
.\scripts\stop_android_flow.ps1
```

Para detener también el emulador y el contenedor, conservando los datos de la
base en su volumen:

```powershell
.\scripts\stop_android_flow.ps1 -StopEmulator -StopDatabase
```

Cuando cambien `requirements.txt` o `package-lock.json`, fuerza la reinstalación:

```powershell
.\scripts\start_android_flow.ps1 -Target emulator -RefreshDependencies
```

Solo para descartar intencionadamente los pedidos, alquileres y demás datos
locales de PostgreSQL, vuelve a crear su volumen:

```powershell
.\scripts\start_android_flow.ps1 -Target emulator -ResetDatabase
```

`-ResetDatabase` es irreversible para esa base local y nunca debe utilizarse
con datos del equipo o de producción.

## 5. Estado, registros y secretos

Los archivos de ejecución quedan en `.vinyllab-runtime/`:

- `state.json`: destino, PIDs y claves locales aleatorias;
- `logs/api-*.out.log` y `logs/api-*.err.log`: APIs;
- `logs/metro.out.log` y `logs/metro.err.log`: Expo.

La carpeta está excluida de Git. Las claves sirven únicamente para el entorno
local, no se imprimen y no deben copiarse a la APK, a una incidencia ni a una
pull request. El cliente recibe solo las cinco URL HTTP locales.

Las credenciales de Stripe no son necesarias para catálogo, cuenta, reservas,
alquileres ni recogida con pago en tienda. Para probar un pago online, define
las variables de prueba `VINYLLAB_STRIPE_SECRET_KEY`,
`VINYLLAB_STRIPE_PUBLISHABLE_KEY` y `VINYLLAB_STRIPE_WEBHOOK_SECRET` en la
consola antes del arranque; nunca utilices claves `live`.

## 6. Resolución de problemas

| Síntoma | Comprobación y solución |
|---|---|
| `unauthorized` en ADB | Desbloquea el teléfono y acepta la huella RSA. Si no aparece, revoca las autorizaciones USB y reconecta el cable. |
| `offline` o ningún dispositivo | Ejecuta `adb kill-server`, `adb start-server` y vuelve a conectar o arrancar el AVD. |
| Faltan Command-line Tools | Instálalas en Android Studio → SDK Manager → SDK Tools y repite el comando. |
| Docker no responde | Abre Docker Desktop y espera a que el motor Linux esté iniciado. |
| Puerto 5432, 8000–8004 o 8081 ocupado | Ejecuta el script de parada y revisa `status_android_flow.ps1`; no mates procesos desconocidos. |
| Expo no abre la app | Revisa `metro.err.log`, confirma que Android está desbloqueado y ejecuta de nuevo el arranque. |
| Una API no responde | Revisa su archivo `api-<nombre>.err.log`. El script no continúa con un servicio incompleto. |
| Contraseña de PostgreSQL no coincide | Conserva `.vinyllab-runtime/state.json`; si se perdió y la base era desechable, usa explícitamente `-ResetDatabase`. |

Para una compilación instalable y el entorno HTTPS del equipo, continúa con
[ANDROID_RELEASE.md](../mobile-app/ANDROID_RELEASE.md). Este arranque está
destinado al desarrollo local con Expo Go.

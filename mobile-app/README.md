# VinylLab Android

Aplicación Android con React Native y Expo. Incluye catálogos, cuenta,
reservas, cesta, confirmación e historial de pedidos propios. El historial permite
abrir el detalle, consultar preparación y pago, y cancelar cuando la API lo admite;
distingue el reembolso solicitado del confirmado. Consulta el [registro de diferencias con Figma](../SDD/specs/005-mobile-app/design-review.md)
y la [configuración de seguridad de las APIs](../docs/README.md). La generación,
instalación y aceptación de la APK del equipo se documentan en
[ANDROID_RELEASE.md](./ANDROID_RELEASE.md).

## Requisitos

Node.js compatible con el SDK fijado en `package.json`, Python y un emulador
o dispositivo Android con una versión de Expo Go compatible con ese SDK.
El proceso de reservas usa la hora local del servidor. Configúrala en
`Europe/Madrid` para que coincida con el horario de la aplicación.

## Arranque automatizado desde cero

La guía reproducible para preparar un ordenador nuevo, crear o arrancar un
emulador, conectar un teléfono por USB y levantar PostgreSQL, las cinco APIs y
Expo está en [docs/android-startup.md](../docs/android-startup.md).

Con Python, Node.js, Docker Desktop y Android Studio/SDK instalados, normalmente
basta con ejecutar este único comando desde la raíz del repositorio:

```powershell
.\scripts\start_android_flow.ps1 -Target emulator
```

El script prepara las dependencias, arranca Docker y PostgreSQL, levanta las
cinco APIs, crea o inicia el emulador y abre la aplicación mediante Expo. Si
PowerShell bloquea la ejecución de scripts, habilítala solo para la consola
actual y vuelve a arrancar el flujo:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\start_android_flow.ps1 -Target emulator
```

Para comprobar previamente que el ordenador cumple los requisitos sin iniciar
ningún servicio:

```powershell
.\scripts\start_android_flow.ps1 -CheckOnly
```

Para un teléfono con depuración USB autorizada:

```powershell
.\scripts\start_android_flow.ps1 -Target device
```

El estado y la parada también están automatizados:

```powershell
.\scripts\status_android_flow.ps1
.\scripts\stop_android_flow.ps1 -StopEmulator -StopDatabase
```

Los secretos locales, PIDs y registros se guardan en `.vinyllab-runtime/`, que
Git ignora. La automatización no introduce secretos en el cliente.

## Ejecución manual

Prepara el entorno Python desde la raíz del repositorio:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Arranca estas cinco APIs en terminales separadas. Para un emulador Android en
el mismo ordenador, usa `127.0.0.1`:

Cuando uses pedidos o alquileres, configura la misma URL de PostgreSQL en la API
del catálogo y en la de pedidos para que ambas lean el stock disponible.

```powershell
$env:VINYLLAB_DATABASE_URL = Read-Host "URL PostgreSQL" -MaskInput
.\.venv\Scripts\python.exe -m uvicorn movil.vinyl_movil_api:app --host 127.0.0.1 --port 8000
```

```powershell
.\.venv\Scripts\python.exe -m uvicorn movil.service_movil_api:app --host 127.0.0.1 --port 8001
```

Para usuarios y reservas, configura la **misma** clave JWT privada (mínimo
32 bytes) en ambas terminales antes de arrancar cada API:

```powershell
$env:VINYLLAB_JWT_SECRET = Read-Host "Clave JWT" -MaskInput
.\.venv\Scripts\python.exe -m uvicorn movil.user_movil_api:app --host 127.0.0.1 --port 8002
```

```powershell
$env:VINYLLAB_JWT_SECRET = Read-Host "Clave JWT" -MaskInput
.\.venv\Scripts\python.exe -m uvicorn movil.reservation_movil_api:app --host 127.0.0.1 --port 8003
```

La API de pedidos usa la misma clave JWT y PostgreSQL. Antes del primer
arranque, crea el esquema y migra los datos como indica
[orders-api.md](../docs/orders-api.md). Las credenciales de Stripe en modo de
pruebas solo son necesarias para probar el pago online:

```powershell
$env:VINYLLAB_JWT_SECRET = Read-Host "Clave JWT" -MaskInput
$env:VINYLLAB_DATABASE_URL = Read-Host "URL PostgreSQL" -MaskInput
# Opcional, solo para el pago online:
# $env:VINYLLAB_STRIPE_SECRET_KEY = Read-Host "sk_test_..." -MaskInput
# $env:VINYLLAB_STRIPE_PUBLISHABLE_KEY = "pk_test_..."
# $env:VINYLLAB_STRIPE_WEBHOOK_SECRET = Read-Host "whsec_..." -MaskInput
.\.venv\Scripts\python.exe -m uvicorn movil.order_movil_api:app --host 127.0.0.1 --port 8004
```

En otra terminal:

```powershell
cd mobile-app
npm.cmd ci
npm.cmd start
```

Pulsa `a` para abrir el emulador Android, o escanea el QR con Expo Go.
El valor predeterminado `10.0.2.2` corresponde al ordenador anfitrión desde el
emulador Android. Para un teléfono físico, cambia los cinco `--host` a
`0.0.0.0` en una red de desarrollo confiable. Copia `.env.example` a
`.env.local` y cambia las cinco direcciones a la IP local del ordenador,
o define las variables antes de arrancar Expo:

```powershell
$env:EXPO_PUBLIC_VINYL_API_URL = "http://IP_DEL_ORDENADOR:8000"
$env:EXPO_PUBLIC_SERVICE_API_URL = "http://IP_DEL_ORDENADOR:8001"
$env:EXPO_PUBLIC_USER_API_URL = "http://IP_DEL_ORDENADOR:8002"
$env:EXPO_PUBLIC_RESERVATION_API_URL = "http://IP_DEL_ORDENADOR:8003"
$env:EXPO_PUBLIC_ORDER_API_URL = "http://IP_DEL_ORDENADOR:8004"
npm.cmd start
```

El teléfono y el ordenador deben estar en la misma red. Si el firewall
bloquea el acceso, limita la apertura de los puertos a esa red de desarrollo.

Si el emulador no puede acceder a `10.0.2.2`, reenvía los puertos con ADB y
reinicia Metro con `127.0.0.1` en las cinco URL:

```powershell
8000..8004 | ForEach-Object { adb reverse "tcp:$_" "tcp:$_" }
```

## Despliegue

Define las cinco URL públicas con HTTPS antes de generar la compilación Android.
Si el proxy da a cada API un prefijo distinto, inclúyelo en su URL base.
Expo integra las variables `EXPO_PUBLIC_*` al empaquetar la app, así que
deben contener solo las direcciones. Guarda `VINYLLAB_JWT_SECRET` en el servidor.
El cliente exige HTTPS para las cinco APIs en producción. Con las variables
de despliegue ya configuradas, puedes comprobar el paquete JavaScript desde
`mobile-app` con `npx.cmd expo export --platform android`. La exportación
comprueba el empaquetado. La prueba contra el servidor se hace desde una
compilación Android conectada al entorno de pruebas del equipo.
Los catálogos y la cesta pueden usarse sin cuenta. Perfil, reservas, confirmación
e historial de pedidos requieren JWT. El cliente valida que cada pedido devuelto
pertenezca a la identidad del token y la API aplica el mismo aislamiento.
La edición de perfil y las reservas usan la persistencia JSON del prototipo.
El despliegue con escrituras concurrentes debe validarse con la persistencia
transaccional definida en la spec antes de abrirlo a clientes reales.

La acción `Android internal APK` es el canal acordado para pruebas instalables.
Lee las cinco URL HTTPS de variables del repositorio, ejecuta
`npm run validate:release-env` y, en la ejecución de aceptación, recorre las
cinco APIs con datos ficticios mediante `npm run test:team-env`. Publica
temporalmente la APK, su checksum, un manifiesto de configuración y el informe
de la prueba. No existe una URL de respaldo: una variable ausente impide
construir. Las pull requests ejecutan las pruebas, pero solo una ejecución
manual publica la APK configurada.

## Pruebas

```powershell
npm.cmd test
npm.cmd run test:ui
```

Desde la raíz, ejecuta también `.\.venv\Scripts\python.exe -m pytest -q`.
Las pruebas de interfaz simulan las APIs y cubren listado, detalle, cancelación,
estados de reembolso, carga e historial vacío. Las pruebas del cliente comprueban
además el rechazo de pedidos ajenos, acceso denegado y sesión caducada; las de
Python verifican los contratos y los conflictos de reserva, stock y pago.

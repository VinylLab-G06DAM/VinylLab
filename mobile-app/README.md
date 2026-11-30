# VinylLab Android

Primer incremento: catálogo público de vinilos y servicios. El diseño es
provisional; falta contrastarlo con capturas detalladas del Figma. Registro,
perfil, reservas, cesta y pedidos aún no están disponibles.
La autenticación administrativa del backend sigue pendiente; no se deben
exponer las APIs desktop ni datos personales a redes no confiables.

## Requisitos

Node.js compatible con Expo, Android Emulator o un dispositivo Android con Expo Go,
y las dependencias Python del proyecto.

## Ejecutar

En dos terminales, desde la raíz del repositorio:

```powershell
.\.venv\Scripts\python.exe -m uvicorn movil.vinyl_movil_api:app --host 0.0.0.0 --port 8000
```

```powershell
.\.venv\Scripts\python.exe -m uvicorn movil.service_movil_api:app --host 0.0.0.0 --port 8001
```

En una tercera terminal:

```powershell
cd mobile-app
npm.cmd install
npm.cmd start
```

Pulsa `a` para abrir el emulador Android, o escanea el QR con Expo Go.
El valor predeterminado `10.0.2.2` corresponde al ordenador anfitrión desde el
emulador Android. En un teléfono físico configura ambas direcciones con la IP
local del ordenador antes de arrancar Expo:

```powershell
$env:EXPO_PUBLIC_VINYL_API_URL = "http://IP_DEL_ORDENADOR:8000"
$env:EXPO_PUBLIC_SERVICE_API_URL = "http://IP_DEL_ORDENADOR:8001"
npm.cmd start
```

El teléfono y el ordenador deben tener conectividad entre sí; permite los
puertos en el firewall si es necesario. `--host 0.0.0.0` expone las APIs a la
red, por lo que solo debe usarse en una red de desarrollo confiable. En
despliegue usa HTTPS y servicios protegidos. Las variables `EXPO_PUBLIC_*` son
públicas y no deben contener secretos.

## Pruebas

```powershell
npm.cmd test
```

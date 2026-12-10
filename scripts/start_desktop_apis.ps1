<#
.SYNOPSIS
  Arranca juntas las APIs desktop de VinylLab con la misma configuración JWT.

.DESCRIPTION
  Genera una clave VINYLLAB_JWT_SECRET aleatoria para esta ejecución, usa un único
  VINYLLAB_ADMIN_FILE (lo crea de forma interactiva si no existe) y lanza en segundo
  plano clientes, vinilos, servicios y reservas en los puertos 8100-8103. Si se indica
  una URL de PostgreSQL, arranca también pedidos en el 8104.

  El token administrativo obtenido en POST /admin/login de cualquiera de ellas es
  válido en todas, porque comparten clave y archivo de administrador.

  La clave JWT y los PID se guardan en %LOCALAPPDATA%\VinylLab\desktop-apis, fuera del
  repositorio. Detén los procesos con scripts\stop_desktop_apis.ps1.

.EXAMPLE
  .\scripts\start_desktop_apis.ps1

.EXAMPLE
  .\scripts\start_desktop_apis.ps1 -DatabaseUrl (Read-Host "URL PostgreSQL")
#>
param(
  [string]$AdminFile = (Join-Path $env:LOCALAPPDATA "VinylLab\desktop-admin.json"),
  [string]$DatabaseUrl = $env:VINYLLAB_DATABASE_URL,
  [string]$StateRoot = (Join-Path $env:LOCALAPPDATA "VinylLab\desktop-apis")
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$StateFile = Join-Path $StateRoot "state.json"
$LogRoot = Join-Path $StateRoot "logs"

$apis = @(
  @{ Name = "clients"; Module = "desktop.client_desktop_api:app"; Port = 8100; Variable = "VINYLLAB_DESKTOP_CLIENTS_API_URL" },
  @{ Name = "vinyls"; Module = "desktop.vinyl_desktop_api:app"; Port = 8101; Variable = "VINYLLAB_DESKTOP_VINYLS_API_URL" },
  @{ Name = "services"; Module = "desktop.service_desktop_api:app"; Port = 8102; Variable = "VINYLLAB_DESKTOP_SERVICES_API_URL" },
  @{ Name = "reservations"; Module = "desktop.reservation_desktop_api:app"; Port = 8103; Variable = "VINYLLAB_DESKTOP_RESERVATIONS_API_URL" }
)
if ($DatabaseUrl) {
  $apis += @{ Name = "orders"; Module = "desktop.order_desktop_api:app"; Port = 8104; Variable = "VINYLLAB_DESKTOP_ORDERS_API_URL" }
}

function Test-TcpPort([int]$Port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync("127.0.0.1", $Port)
    return $task.Wait(300) -and $client.Connected
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

if (Test-Path -LiteralPath $StateFile) {
  $previous = Get-Content -Raw -LiteralPath $StateFile | ConvertFrom-Json
  $alive = @($previous.processes | Where-Object { Get-Process -Id $_.pid -ErrorAction SilentlyContinue })
  if ($alive.Count -gt 0) {
    throw "Las APIs desktop ya están en marcha. Ejecuta scripts\stop_desktop_apis.ps1 antes de volver a arrancarlas."
  }
}
foreach ($api in $apis) {
  if (Test-TcpPort $api.Port) { throw "El puerto $($api.Port) ya está ocupado; libéralo antes de arrancar $($api.Name)." }
}

$python = Join-Path $RepoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python)) {
  Write-Host "Creando el entorno Python en .venv..."
  & python -m venv (Join-Path $RepoRoot ".venv")
  if ($LASTEXITCODE -ne 0) { throw "No se pudo crear .venv." }
  & $python -m pip install -r (Join-Path $RepoRoot "requirements.txt")
  if ($LASTEXITCODE -ne 0) { throw "No se pudieron instalar las dependencias de requirements.txt." }
}

$AdminFile = [System.IO.Path]::GetFullPath($AdminFile)
if ($AdminFile.StartsWith($RepoRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "VINYLLAB_ADMIN_FILE debe estar fuera del repositorio."
}
$env:VINYLLAB_ADMIN_FILE = $AdminFile
if (-not (Test-Path -LiteralPath $AdminFile)) {
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $AdminFile) | Out-Null
  Write-Host "No existe $AdminFile. Crea la cuenta administrativa (la contraseña no se muestra):"
  Push-Location $RepoRoot
  try { & $python -m models.admin_auth } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { throw "No se pudo crear el archivo de administrador." }
}

$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$env:VINYLLAB_JWT_SECRET = -join ($bytes | ForEach-Object { $_.ToString("x2") })
if ($DatabaseUrl) { $env:VINYLLAB_DATABASE_URL = $DatabaseUrl }

New-Item -ItemType Directory -Force -Path $LogRoot | Out-Null
$processes = @()
foreach ($api in $apis) {
  $log = Join-Path $LogRoot "$($api.Name).log"
  $process = Start-Process -FilePath $python -WorkingDirectory $RepoRoot -WindowStyle Hidden -PassThru `
    -ArgumentList @("-m", "uvicorn", $api.Module, "--host", "127.0.0.1", "--port", [string]$api.Port) `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err"
  $processes += [pscustomobject]@{ name = $api.Name; pid = $process.Id; port = $api.Port }
}
[pscustomobject]@{ startedAt = (Get-Date).ToString("o"); adminFile = $AdminFile; processes = $processes } |
  ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 -LiteralPath $StateFile

foreach ($api in $apis) {
  $deadline = (Get-Date).AddSeconds(30)
  while (-not (Test-TcpPort $api.Port)) {
    if ((Get-Date) -gt $deadline) { throw "$($api.Name) no respondió en el puerto $($api.Port). Revisa $LogRoot\$($api.Name).log.err" }
    Start-Sleep -Milliseconds 300
  }
  Write-Host ("  {0,-13} http://127.0.0.1:{1}" -f $api.Name, $api.Port)
}

Write-Host ""
Write-Host "APIs desktop en marcha con la misma clave JWT y el administrador de $AdminFile."
Write-Host "Configura la app de escritorio en la terminal desde la que la arranques:"
foreach ($api in $apis) { Write-Host "  `$env:$($api.Variable) = 'http://127.0.0.1:$($api.Port)'" }
if (-not $DatabaseUrl) { Write-Host "  # Pedidos no se ha arrancado: indica -DatabaseUrl para habilitar Reservas de discos." }
Write-Host "Detén las APIs con: .\scripts\stop_desktop_apis.ps1"

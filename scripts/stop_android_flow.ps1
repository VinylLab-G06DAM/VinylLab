[CmdletBinding()]
param(
    [switch]$StopEmulator,
    [switch]$StopDatabase
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "android_flow_adb.ps1")

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RuntimeRoot = Join-Path $RepoRoot ".vinyllab-runtime"
$StatePath = Join-Path $RuntimeRoot "state.json"
$ComposeFile = Join-Path $RepoRoot "compose.android-dev.yaml"
if (-not (Test-Path -LiteralPath $StatePath)) {
    Write-Host "No hay un arranque de VinylLab registrado."
    exit 0
}
$state = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json

if ($state.PSObject.Properties.Name -contains "processes") {
    foreach ($property in $state.processes.PSObject.Properties) {
        $processId = [int]$property.Value
        $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
        if ($null -ne $process -and $process.ProcessName -in @("python", "node")) {
            Stop-Process -Id $processId -Force
            Write-Host "Detenido $($property.Name) (PID $processId)"
        }
    }
}

$sdkRoot = $env:ANDROID_SDK_ROOT
if (-not $sdkRoot) { $sdkRoot = $env:ANDROID_HOME }
if (-not $sdkRoot) { $sdkRoot = Join-Path $env:LOCALAPPDATA "Android\Sdk" }
$adb = Join-Path $sdkRoot "platform-tools\adb.exe"
if ((Test-Path -LiteralPath $adb) -and $state.serial) {
    foreach ($port in @(8000, 8001, 8002, 8003, 8004, 8081)) {
        try {
            [void](Invoke-AdbCommand $adb @("-s", $state.serial, "reverse", "--remove", "tcp:$port") -AllowFailure)
        }
        catch { }
    }
    if ($StopEmulator -and $state.serial -like "emulator-*") {
        [void](Invoke-AdbCommand $adb @("-s", $state.serial, "emu", "kill"))
        Write-Host "Emulador detenido."
    }
}

if ($StopDatabase) {
    $docker = Get-Command docker.exe -ErrorAction SilentlyContinue
    if ($null -ne $docker) {
        $env:VINYLLAB_POSTGRES_PASSWORD = [string]$state.postgresPassword
        & $docker.Source compose -f $ComposeFile -p vinyllab-android-dev stop
        if ($LASTEXITCODE -ne 0) {
            throw "No se pudo detener PostgreSQL."
        }
        Write-Host "PostgreSQL detenido; sus datos permanecen en el volumen local."
    }
}

$state.processes = [pscustomobject]@{}
$state | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $StatePath -Encoding utf8
Write-Host "Flujo móvil detenido."

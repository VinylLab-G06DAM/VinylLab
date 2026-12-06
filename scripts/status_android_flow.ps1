[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "android_flow_adb.ps1")

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$StatePath = Join-Path $RepoRoot ".vinyllab-runtime\state.json"
$sdkRoot = $env:ANDROID_SDK_ROOT
if (-not $sdkRoot) { $sdkRoot = $env:ANDROID_HOME }
if (-not $sdkRoot) { $sdkRoot = Join-Path $env:LOCALAPPDATA "Android\Sdk" }
$adb = Join-Path $sdkRoot "platform-tools\adb.exe"

function Test-TcpPort([int]$Port) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $task = $client.ConnectAsync("127.0.0.1", $Port)
        return $task.Wait(500) -and $client.Connected
    }
    catch { return $false }
    finally { $client.Dispose() }
}

$state = $null
if (Test-Path -LiteralPath $StatePath) {
    $state = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
}

Write-Host "VinylLab Android - estado" -ForegroundColor Cyan
foreach ($port in @(5432, 8000, 8001, 8002, 8003, 8004, 8081)) {
    $status = if (Test-TcpPort $port) { "ACTIVO" } else { "INACTIVO" }
    Write-Host ("{0,5}  {1}" -f $port, $status)
}

if ($null -ne $state -and ($state.PSObject.Properties.Name -contains "processes")) {
    Write-Host "`nProcesos registrados:"
    foreach ($property in $state.processes.PSObject.Properties) {
        $process = Get-Process -Id ([int]$property.Value) -ErrorAction SilentlyContinue
        $status = if ($null -ne $process) { "ACTIVO" } else { "INACTIVO" }
        Write-Host ("{0,-12} PID {1,-8} {2}" -f $property.Name, $property.Value, $status)
    }
}

if (Test-Path -LiteralPath $adb) {
    Write-Host "`nADB:"
    Write-Host (Invoke-AdbCommand $adb @("devices", "-l"))
    if ($null -ne $state -and $state.serial) {
        try {
            $boot = (Invoke-AdbCommand $adb @("-s", $state.serial, "shell", "getprop", "sys.boot_completed")).Trim()
            Write-Host "Android iniciado: $($boot -eq '1')"
            (Invoke-AdbCommand $adb @("-s", $state.serial, "shell", "dumpsys", "window") -TimeoutSeconds 30) -split "`r?`n" |
                Select-String -Pattern "mCurrentFocus|mFocusedApp" | Select-Object -First 1
        }
        catch {
            Write-Host "Android no responde: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
}
else {
    Write-Host "ADB no encontrado en $adb" -ForegroundColor Yellow
}

if ($null -ne $state) {
    Write-Host "`nÚltimo arranque: $($state.startedAt)"
    Write-Host "Destino: $($state.target) / $($state.serial)"
}

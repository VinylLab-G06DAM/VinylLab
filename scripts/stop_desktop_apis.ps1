<#
.SYNOPSIS
  Detiene las APIs desktop arrancadas con scripts\start_desktop_apis.ps1.
#>
param(
  [string]$StateRoot = (Join-Path $env:LOCALAPPDATA "VinylLab\desktop-apis")
)

$ErrorActionPreference = "Stop"
$StateFile = Join-Path $StateRoot "state.json"

if (-not (Test-Path -LiteralPath $StateFile)) {
  Write-Host "No hay APIs desktop registradas."
  return
}

$state = Get-Content -Raw -LiteralPath $StateFile | ConvertFrom-Json
foreach ($entry in $state.processes) {
  $process = Get-Process -Id $entry.pid -ErrorAction SilentlyContinue
  if ($process) {
    Stop-Process -Id $entry.pid -Force -ErrorAction SilentlyContinue
    Write-Host ("  {0,-13} detenida (PID {1})" -f $entry.name, $entry.pid)
  } else {
    Write-Host ("  {0,-13} ya no estaba en marcha" -f $entry.name)
  }
}
Remove-Item -LiteralPath $StateFile
Write-Host "APIs desktop detenidas. La clave JWT de esa ejecución deja de existir."

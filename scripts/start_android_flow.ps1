[CmdletBinding()]
param(
    [ValidateSet("emulator", "device")]
    [string]$Target = "emulator",
    [string]$AvdName = "",
    [string]$DeviceSerial = "",
    [ValidateRange(1, 120)]
    [int]$ApiLevel = 36,
    [switch]$CheckOnly,
    [switch]$RefreshDependencies,
    [switch]$ResetDatabase
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "android_flow_adb.ps1")

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$MobileRoot = Join-Path $RepoRoot "mobile-app"
$RuntimeRoot = Join-Path $RepoRoot ".vinyllab-runtime"
$LogRoot = Join-Path $RuntimeRoot "logs"
$StatePath = Join-Path $RuntimeRoot "state.json"
$ComposeFile = Join-Path $RepoRoot "compose.android-dev.yaml"
$ComposeProject = "vinyllab-android-dev"
$ApiDefinitions = @(
    [pscustomobject]@{ Name = "vinyl"; Module = "movil.vinyl_movil_api:app"; Port = 8000 },
    [pscustomobject]@{ Name = "service"; Module = "movil.service_movil_api:app"; Port = 8001 },
    [pscustomobject]@{ Name = "user"; Module = "movil.user_movil_api:app"; Port = 8002 },
    [pscustomobject]@{ Name = "reservation"; Module = "movil.reservation_movil_api:app"; Port = 8003 },
    [pscustomobject]@{ Name = "order"; Module = "movil.order_movil_api:app"; Port = 8004 }
)

function Write-Step([string]$Message) {
    Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
    Write-Host "[OK] $Message" -ForegroundColor Green
}

function New-HexSecret([int]$Bytes = 32) {
    $buffer = New-Object byte[] $Bytes
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $generator.GetBytes($buffer)
    }
    finally {
        $generator.Dispose()
    }
    return -join ($buffer | ForEach-Object { $_.ToString("x2") })
}

function Find-Executable([string]$Name, [string[]]$Candidates = @()) {
    $command = Get-Command $Name -ErrorAction SilentlyContinue
    if ($null -ne $command) {
        return $command.Source
    }
    foreach ($candidate in $Candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }
    throw "No se encontró $Name. Consulta la sección de requisitos de mobile-app/README.md."
}

function Get-SdkRoot {
    $candidates = @(
        $env:ANDROID_SDK_ROOT,
        $env:ANDROID_HOME,
        (Join-Path $env:LOCALAPPDATA "Android\Sdk")
    ) | Where-Object { $_ }
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }
    throw "No se encontró Android SDK. Instala Android Studio y el SDK de Android $ApiLevel."
}

function Find-SdkTool([string]$SdkRoot, [string]$Tool) {
    $direct = Join-Path $SdkRoot "cmdline-tools\latest\bin\$Tool.bat"
    if (Test-Path -LiteralPath $direct) {
        return $direct
    }
    $found = Get-ChildItem (Join-Path $SdkRoot "cmdline-tools") -Recurse -Filter "$Tool.bat" -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($null -ne $found) {
        return $found.FullName
    }
    return $null
}

function Invoke-Checked([string]$Executable, [string[]]$Arguments, [string]$Description) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Description falló con código $LASTEXITCODE."
    }
}

function Test-DockerEngine([string]$Docker) {
    & $Docker info *> $null
    return $LASTEXITCODE -eq 0
}

function Ensure-DockerEngine([string]$Docker, [bool]$OnlyCheck) {
    if (Test-DockerEngine $Docker) {
        Write-Ok "Docker Desktop está iniciado"
        return
    }
    if ($OnlyCheck) {
        throw "Docker Desktop está instalado, pero su motor Linux no está iniciado."
    }

    $desktopCandidates = @(
        (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"),
        (Join-Path $env:LOCALAPPDATA "Docker\Docker Desktop.exe")
    )
    $desktop = $desktopCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $desktop) {
        throw "Docker Desktop está detenido y no se encontró su ejecutable para iniciarlo."
    }
    Write-Host "Docker Desktop está detenido; se iniciará ahora."
    Start-Process -FilePath $desktop -WindowStyle Hidden | Out-Null
    $deadline = (Get-Date).AddMinutes(3)
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 3
        if (Test-DockerEngine $Docker) {
            Write-Ok "Docker Desktop está iniciado"
            return
        }
    }
    throw "Docker Desktop no inició su motor Linux en tres minutos. Ábrelo y revisa su diagnóstico."
}

function Invoke-DockerSqlFile([string]$Docker, [string]$SqlPath) {
    $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = $Docker
    $startInfo.Arguments = "compose -f `"$ComposeFile`" -p $ComposeProject exec -T postgres psql -U vinyllab -d vinyllab_dev -v ON_ERROR_STOP=1"
    $startInfo.WorkingDirectory = $RepoRoot
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardInput = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $process = [System.Diagnostics.Process]::new()
    $process.StartInfo = $startInfo
    try {
        [void]$process.Start()
        $process.StandardInput.Write((Get-Content -LiteralPath $SqlPath -Raw))
        $process.StandardInput.Close()
        $stdout = $process.StandardOutput.ReadToEnd()
        $stderr = $process.StandardError.ReadToEnd()
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) {
            throw "No se pudo aplicar $(Split-Path $SqlPath -Leaf): $stderr $stdout"
        }
    }
    finally {
        $process.Dispose()
    }
}

function Test-TcpPort([int]$Port) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $task = $client.ConnectAsync("127.0.0.1", $Port)
        return $task.Wait(500) -and $client.Connected
    }
    catch {
        return $false
    }
    finally {
        $client.Dispose()
    }
}

function Wait-TcpPort([int]$Port, [int]$TimeoutSeconds, [string]$Name) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-TcpPort $Port) {
            Write-Ok "$Name escucha en el puerto $Port"
            return
        }
        Start-Sleep -Milliseconds 500
    }
    throw "$Name no empezó a escuchar en el puerto $Port tras $TimeoutSeconds segundos. Revisa $LogRoot."
}

function Wait-TcpPortClosed([int]$Port, [int]$TimeoutSeconds) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (-not (Test-TcpPort $Port)) {
            return
        }
        Start-Sleep -Milliseconds 250
    }
    throw "El puerto $Port sigue ocupado después de detener el proceso registrado."
}

function Wait-Http([int]$Port, [int]$TimeoutSeconds, [string]$Name) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/" -TimeoutSec 2
            if ($response.StatusCode -eq 200) {
                Write-Ok "$Name responde en http://127.0.0.1:$Port/"
                return
            }
        }
        catch {
            Start-Sleep -Milliseconds 500
        }
    }
    throw "$Name no respondió tras $TimeoutSeconds segundos. Revisa $LogRoot."
}

function Start-LoggedProcess(
    [string]$Name,
    [string]$Executable,
    [string[]]$Arguments,
    [string]$WorkingDirectory
) {
    $stdout = Join-Path $LogRoot "$Name.out.log"
    $stderr = Join-Path $LogRoot "$Name.err.log"
    $process = Start-Process -FilePath $Executable -ArgumentList $Arguments -WorkingDirectory $WorkingDirectory `
        -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    Write-Ok "$Name iniciado (PID $($process.Id))"
    return $process.Id
}

function Get-AdbDevices([string]$Adb) {
    $lines = (Invoke-AdbCommand $Adb @("devices")) -split "`r?`n"
    $result = @()
    foreach ($line in $lines) {
        if ($line -match '^([^\s]+)\s+(device|unauthorized|offline)$') {
            $result += [pscustomobject]@{ Serial = $Matches[1]; State = $Matches[2] }
        }
    }
    return $result
}

function Wait-AndroidDevice([string]$Adb, [string]$RequestedSerial, [bool]$EmulatorOnly) {
    $deadline = (Get-Date).AddMinutes(4)
    while ((Get-Date) -lt $deadline) {
        $devices = @(Get-AdbDevices $Adb)
        if ($RequestedSerial) {
            $candidate = $devices | Where-Object { $_.Serial -eq $RequestedSerial } | Select-Object -First 1
        }
        elseif ($EmulatorOnly) {
            $candidate = $devices | Where-Object { $_.Serial -like 'emulator-*' -and $_.State -eq 'device' } |
                Select-Object -First 1
        }
        else {
            $candidate = $devices | Where-Object { $_.Serial -notlike 'emulator-*' -and $_.State -eq 'device' } |
                Select-Object -First 1
        }
        if ($null -ne $candidate) {
            $booted = (Invoke-AdbCommand $Adb @("-s", $candidate.Serial, "shell", "getprop", "sys.boot_completed")).Trim()
            if ($booted -eq "1") {
                return $candidate.Serial
            }
        }
        $blocked = $devices | Where-Object { $_.State -in @('unauthorized', 'offline') } | Select-Object -First 1
        if ($null -ne $blocked -and -not $EmulatorOnly) {
            throw "El dispositivo $($blocked.Serial) está $($blocked.State). Desbloquéalo y acepta la huella RSA de depuración USB."
        }
        Start-Sleep -Seconds 2
    }
    throw "Android no terminó de arrancar o ADB no detectó un dispositivo autorizado en cuatro minutos."
}

function Get-AvailableAvds {
    $avdHome = $env:ANDROID_AVD_HOME
    if (-not $avdHome) {
        $avdHome = Join-Path $env:USERPROFILE ".android\avd"
    }
    if (-not (Test-Path -LiteralPath $avdHome)) {
        return @()
    }
    return @(Get-ChildItem -LiteralPath $avdHome -Filter "*.ini" -File | ForEach-Object { $_.BaseName })
}

function Ensure-Avd([string]$SdkRoot, [string]$RequestedName, [int]$Level) {
    $available = @(Get-AvailableAvds)
    if ($RequestedName -and $available -contains $RequestedName) {
        return $RequestedName
    }
    if (-not $RequestedName -and $available -contains "VinylLab_API_$Level") {
        return "VinylLab_API_$Level"
    }
    if (-not $RequestedName -and $available.Count -eq 1) {
        Write-Ok "Se reutilizará el AVD existente $($available[0])"
        return $available[0]
    }
    if (-not $RequestedName -and $available.Count -gt 1) {
        $matchingApi = $available | Where-Object { $_ -match "API[_-]?$Level|$Level" } | Select-Object -First 1
        if ($matchingApi) {
            Write-Ok "Se reutilizará el AVD compatible $matchingApi"
            return $matchingApi
        }
        Write-Ok "Se reutilizará el primer AVD disponible: $($available[0])"
        return $available[0]
    }

    $name = $RequestedName
    if (-not $name) {
        $name = "VinylLab_API_$Level"
    }
    $sdkManager = Find-SdkTool $SdkRoot "sdkmanager"
    $avdManager = Find-SdkTool $SdkRoot "avdmanager"
    if (-not $sdkManager -or -not $avdManager) {
        throw "Faltan Android SDK Command-line Tools. Instálalas desde Android Studio > SDK Manager > SDK Tools para poder crear $name."
    }

    Write-Step "Instalando los componentes de Android $Level necesarios"
    $licenses = (1..100 | ForEach-Object { "y" }) -join "`n"
    $licenses | & $sdkManager "--sdk_root=$SdkRoot" --licenses | Out-Null
    $image = "system-images;android-$Level;google_apis;x86_64"
    Invoke-Checked $sdkManager @("--sdk_root=$SdkRoot", "platform-tools", "emulator", "platforms;android-$Level", $image) `
        "La instalación del SDK de Android"
    "no" | & $avdManager create avd --force --name $name --package $image --device "pixel_6"
    if ($LASTEXITCODE -ne 0) {
        throw "No se pudo crear el AVD $name."
    }
    Write-Ok "AVD $name creado"
    return $name
}

function Stop-TrackedProcesses($State) {
    if ($null -eq $State -or -not ($State.PSObject.Properties.Name -contains "processes")) {
        return
    }
    foreach ($property in $State.processes.PSObject.Properties) {
        $processId = [int]$property.Value
        $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
        if ($null -ne $process -and $process.ProcessName -in @("python", "node")) {
            Stop-Process -Id $processId -Force
        }
    }
}

function Save-State($State) {
    New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null
    $State | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $StatePath -Encoding utf8
}

New-Item -ItemType Directory -Force -Path $RuntimeRoot, $LogRoot | Out-Null
$previousState = $null
if (Test-Path -LiteralPath $StatePath) {
    $previousState = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
}

Write-Step "Comprobando herramientas"
$python = Find-Executable "python.exe" @("C:\Python312\python.exe", "C:\Python311\python.exe")
$node = Find-Executable "node.exe"
$npm = Find-Executable "npm.cmd"
$docker = Find-Executable "docker.exe"
$sdkRoot = Get-SdkRoot
$adb = Find-Executable "adb.exe" @((Join-Path $sdkRoot "platform-tools\adb.exe"))
$emulator = $null
if ($Target -eq "emulator") {
    $emulator = Find-Executable "emulator.exe" @((Join-Path $sdkRoot "emulator\emulator.exe"))
}
Invoke-Checked $python @("--version") "Python"
Invoke-Checked $node @("--version") "Node.js"
Ensure-DockerEngine $docker $CheckOnly.IsPresent
Write-Ok "Python, Node.js, Docker y Android SDK disponibles"

if ($CheckOnly) {
    $devices = @(Get-AdbDevices $adb)
    Write-Host "Dispositivos ADB: $($devices.Count)"
    Write-Host "AVD disponibles: $((Get-AvailableAvds) -join ', ')"
    Write-Host "Comprobación terminada; no se ha iniciado PostgreSQL, ninguna API, el emulador ni Expo."
    exit 0
}

if ($Target -eq "emulator") {
    Write-Step "Preparando el emulador Android"
    $selectedAvd = Ensure-Avd $sdkRoot $AvdName $ApiLevel
    $runningEmulator = @(Get-AdbDevices $adb) | Where-Object { $_.Serial -like 'emulator-*' } |
        Select-Object -First 1
    $qemuProcess = Get-Process qemu-system-x86_64 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $runningEmulator -and $null -eq $qemuProcess) {
        Start-Process -FilePath $emulator -ArgumentList @("-avd", $selectedAvd, "-netdelay", "none", "-netspeed", "full") `
            -WorkingDirectory $RepoRoot | Out-Null
    }
    $serial = Wait-AndroidDevice $adb $DeviceSerial $true
}
else {
    Write-Step "Comprobando el teléfono Android"
    $serial = Wait-AndroidDevice $adb $DeviceSerial $false
    $selectedAvd = ""
}
Write-Ok "Android disponible como $serial"
$deviceApi = [int]((Invoke-AdbCommand $adb @("-s", $serial, "shell", "getprop", "ro.build.version.sdk")).Trim())
if ($deviceApi -lt 24) {
    throw "El dispositivo usa API $deviceApi; VinylLab requiere Android 7.0 / API 24 o posterior."
}
Write-Ok "Android API $deviceApi es compatible"

Write-Step "Preparando dependencias del proyecto"
$venvPython = Join-Path $RepoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $venvPython)) {
    Invoke-Checked $python @("-m", "venv", (Join-Path $RepoRoot ".venv")) "La creación del entorno Python"
    $RefreshDependencies = $true
}
$pythonDependenciesMissing = @("fastapi", "uvicorn", "psycopg", "jwt") |
    Where-Object { -not (Test-Path -LiteralPath (Join-Path $RepoRoot ".venv\Lib\site-packages\$_")) } |
    Select-Object -First 1
if ($RefreshDependencies -or $pythonDependenciesMissing) {
    Invoke-Checked $venvPython @("-m", "pip", "install", "-r", (Join-Path $RepoRoot "requirements.txt")) `
        "La instalación de dependencias Python"
}
if ($RefreshDependencies -or -not (Test-Path -LiteralPath (Join-Path $MobileRoot "node_modules\expo\bin\cli"))) {
    Push-Location $MobileRoot
    try {
        Invoke-Checked $npm @("ci") "La instalación de dependencias de Expo"
    }
    finally {
        Pop-Location
    }
}
Write-Ok "Dependencias listas"

$postgresPassword = New-HexSecret 24
$jwtSecret = New-HexSecret 32
if ($null -ne $previousState) {
    if ($previousState.PSObject.Properties.Name -contains "postgresPassword") {
        $postgresPassword = [string]$previousState.postgresPassword
    }
    if ($previousState.PSObject.Properties.Name -contains "jwtSecret") {
        $jwtSecret = [string]$previousState.jwtSecret
    }
}
$databaseUrl = "postgresql://vinyllab:$postgresPassword@127.0.0.1:5432/vinyllab_dev"
$preservedProcesses = [pscustomobject]@{}
if ($null -ne $previousState -and ($previousState.PSObject.Properties.Name -contains "processes")) {
    $preservedProcesses = $previousState.processes
}
$state = [pscustomobject]@{
    version = 1
    target = $Target
    serial = $serial
    avdName = $selectedAvd
    postgresPassword = $postgresPassword
    jwtSecret = $jwtSecret
    databaseUrl = $databaseUrl
    startedAt = (Get-Date).ToString("o")
    processes = $preservedProcesses
}
Save-State $state

Write-Step "Preparando PostgreSQL"
$env:VINYLLAB_POSTGRES_PASSWORD = $postgresPassword
if ($ResetDatabase) {
    Invoke-Checked $docker @("compose", "-f", $ComposeFile, "-p", $ComposeProject, "down", "--volumes") `
        "El reinicio de PostgreSQL"
}
Invoke-Checked $docker @("compose", "-f", $ComposeFile, "-p", $ComposeProject, "up", "-d") `
    "El arranque de PostgreSQL"
$databaseDeadline = (Get-Date).AddMinutes(2)
do {
    & $docker compose -f $ComposeFile -p $ComposeProject exec -T postgres pg_isready -U vinyllab -d vinyllab_dev *> $null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 2
} while ((Get-Date) -lt $databaseDeadline)
if ($LASTEXITCODE -ne 0) {
    throw "PostgreSQL no pasó su comprobación de salud."
}

foreach ($sqlName in @("01_users.sql", "02_vinyls.sql", "05_orders.sql", "06_stripe_payments.sql", "07_rentals.sql")) {
    $sqlPath = Join-Path $RepoRoot "sql\ddl\$sqlName"
    Invoke-DockerSqlFile $docker $sqlPath
}
$env:VINYLLAB_DATABASE_URL = $databaseUrl
$activityOutput = & $docker compose -f $ComposeFile -p $ComposeProject exec -T postgres `
    psql -U vinyllab -d vinyllab_dev -tAc "SELECT (EXISTS (SELECT 1 FROM orders) OR EXISTS (SELECT 1 FROM rentals))::int"
$hasActivity = (($activityOutput | Select-Object -Last 1).Trim() -eq "1")
if (-not $hasActivity) {
    Invoke-Checked $venvPython @((Join-Path $RepoRoot "scripts\migrate_purchases.py"), "--apply") `
        "La migración de usuarios y vinilos"
    Invoke-Checked $venvPython @((Join-Path $RepoRoot "scripts\migrate_purchases.py")) `
        "La verificación de usuarios y vinilos"
}
else {
    Write-Host "La base ya contiene pedidos o alquileres; se conserva su stock transaccional."
}
Write-Ok "PostgreSQL y migraciones listos"

Write-Step "Iniciando las cinco APIs"
Stop-TrackedProcesses $previousState
foreach ($port in @(8000, 8001, 8002, 8003, 8004, 8081)) {
    Wait-TcpPortClosed $port 10
}
$env:VINYLLAB_JWT_SECRET = $jwtSecret
$env:VINYLLAB_DATABASE_URL = $databaseUrl
$processes = [ordered]@{}
foreach ($api in $ApiDefinitions) {
    if (Test-TcpPort $api.Port) {
        throw "El puerto $($api.Port) ya está ocupado. Ejecuta scripts/stop_android_flow.ps1 o cierra el proceso que lo usa."
    }
    $processes[$api.Name] = Start-LoggedProcess "api-$($api.Name)" $venvPython `
        @("-m", "uvicorn", $api.Module, "--host", "127.0.0.1", "--port", [string]$api.Port) $RepoRoot
}
$state.processes = [pscustomobject]$processes
Save-State $state
foreach ($api in $ApiDefinitions) {
    Wait-Http $api.Port 40 "API $($api.Name)"
}

Write-Step "Conectando Android con el ordenador"
foreach ($port in @(8000, 8001, 8002, 8003, 8004, 8081)) {
    [void](Invoke-AdbCommand $adb @("-s", $serial, "reverse", "tcp:$port", "tcp:$port"))
}
$env:EXPO_PUBLIC_VINYL_API_URL = "http://127.0.0.1:8000"
$env:EXPO_PUBLIC_SERVICE_API_URL = "http://127.0.0.1:8001"
$env:EXPO_PUBLIC_USER_API_URL = "http://127.0.0.1:8002"
$env:EXPO_PUBLIC_RESERVATION_API_URL = "http://127.0.0.1:8003"
$env:EXPO_PUBLIC_ORDER_API_URL = "http://127.0.0.1:8004"

Write-Step "Iniciando Expo y abriendo VinylLab"
if (Test-TcpPort 8081) {
    throw "El puerto 8081 ya está ocupado. Ejecuta scripts/stop_android_flow.ps1 o cierra el Metro anterior."
}
$expoCli = Join-Path $MobileRoot "node_modules\expo\bin\cli"
if (-not (Test-Path -LiteralPath $expoCli)) {
    throw "No se encontró Expo CLI en node_modules. Ejecuta de nuevo con -RefreshDependencies."
}
$processes["metro"] = Start-LoggedProcess "metro" $node @($expoCli, "start", "--android", "--localhost") $MobileRoot
$state.processes = [pscustomobject]$processes
Save-State $state
Wait-TcpPort 8081 90 "Metro"

$state.processes = [pscustomobject]$processes
Save-State $state
Start-Sleep -Seconds 2
$serial = Wait-AndroidDevice $adb $serial ($Target -eq "emulator")
$foreground = $null
$foregroundDeadline = (Get-Date).AddSeconds(60)
while ((Get-Date) -lt $foregroundDeadline) {
    $windowState = Invoke-AdbCommand $adb @("-s", $serial, "shell", "dumpsys", "window") -TimeoutSeconds 30
    $foregroundMatch = $windowState -split "`r?`n" |
        Select-String -Pattern "mCurrentFocus|mFocusedApp" |
        Where-Object { $_.Line -match "com\.vinyllab\.mobile|host\.exp\.exponent" } |
        Select-Object -First 1
    if ($null -ne $foregroundMatch) {
        $foreground = $foregroundMatch.ToString().Trim()
        break
    }
    Start-Sleep -Seconds 2
}
if (-not $foreground) {
    throw "Expo está activo, pero VinylLab no apareció en primer plano en 60 segundos. Revisa metro.err.log."
}

Write-Host "`nVinylLab está listo." -ForegroundColor Green
Write-Host "Android: $serial"
Write-Host "APIs: http://127.0.0.1:8000-8004"
Write-Host "Metro: http://127.0.0.1:8081"
Write-Host "Estado visible: $foreground"
Write-Host "Logs y estado local: $RuntimeRoot"
Write-Host "Comprobar: .\scripts\status_android_flow.ps1"
Write-Host "Detener:   .\scripts\stop_android_flow.ps1 -StopEmulator -StopDatabase"

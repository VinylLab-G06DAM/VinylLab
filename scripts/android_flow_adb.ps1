function Invoke-AdbCommand {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Adb,
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments,
        [ValidateRange(1, 120)]
        [int]$TimeoutSeconds = 15,
        [switch]$AllowFailure
    )

    for ($attempt = 1; $attempt -le 3; $attempt++) {
        $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
        $startInfo.FileName = $Adb
        $startInfo.Arguments = $Arguments -join " "
        $startInfo.UseShellExecute = $false
        $startInfo.CreateNoWindow = $true
        $startInfo.RedirectStandardOutput = $true
        $startInfo.RedirectStandardError = $true
        $process = [System.Diagnostics.Process]::new()
        $process.StartInfo = $startInfo
        try {
            [void]$process.Start()
            $stdoutTask = $process.StandardOutput.ReadToEndAsync()
            $stderrTask = $process.StandardError.ReadToEndAsync()
            if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
                try { $process.Kill() } catch { }
                Get-Process adb -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
                if ($attempt -lt 3) {
                    Start-Sleep -Seconds 1
                    continue
                }
                throw "ADB no respondió en $TimeoutSeconds segundos; se reinició su servidor, pero los reintentos también agotaron el tiempo."
            }
            $process.WaitForExit()
            $stdout = $stdoutTask.GetAwaiter().GetResult()
            $stderr = $stderrTask.GetAwaiter().GetResult()
            if ($process.ExitCode -ne 0 -and -not $AllowFailure) {
                if ($attempt -lt 3 -and $stderr -match "device offline|device '.+' not found|no devices/emulators found") {
                    Start-Sleep -Seconds 3
                    continue
                }
                throw "ADB falló con código $($process.ExitCode): $stderr"
            }
            return $stdout
        }
        finally {
            $process.Dispose()
        }
    }
}

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$line = @(Get-Content (Join-Path $root 'apps/backend/.env') | Where-Object { $_ -match '^ANALYTICS_SERVICE_TOKEN=' })
if ($line.Count -ne 1) { throw 'Run setup-env.ps1 first.' }
$token = $line[0].Substring('ANALYTICS_SERVICE_TOKEN='.Length).Trim()
if ($token -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid analytics service token.' }
$previous = [Environment]::GetEnvironmentVariable('ANALYTICS_SERVICE_TOKEN', 'Process')
Push-Location (Join-Path $root 'services/analytics')
try {
    $env:ANALYTICS_SERVICE_TOKEN = $token
    & ./.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8100
    if ($LASTEXITCODE -ne 0) { throw 'Analytics process failed.' }
} finally {
    [Environment]::SetEnvironmentVariable('ANALYTICS_SERVICE_TOKEN', $previous, 'Process')
    Pop-Location
}

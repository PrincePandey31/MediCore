$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location (Join-Path $root 'services/analytics')
try {
    & ./.venv/Scripts/python.exe -m pytest -q
    if ($LASTEXITCODE -ne 0) { throw 'Python tests failed.' }
    & ./.venv/Scripts/python.exe -m benchmarks.operational
    if ($LASTEXITCODE -ne 0) { throw 'Report benchmark failed.' }
} finally { Pop-Location }
Write-Host 'Phase 10 Python analytics checks passed.'

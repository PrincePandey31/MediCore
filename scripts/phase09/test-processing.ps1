$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$Service = Join-Path $Root 'services/analytics'
$Python = Join-Path $Service '.venv/Scripts/python.exe'
if (!(Test-Path $Python)) { throw 'Create the analytics virtual environment and install requirements first.' }
Push-Location $Service
try {
    & $Python -m pytest -q
    if ($LASTEXITCODE -ne 0) { throw 'Python tests failed.' }
    & $Python -m app.processing appointments samples/appointments.csv
    if ($LASTEXITCODE -ne 0) { throw 'Appointment sample failed.' }
    & $Python -m app.processing labs samples/labs.json
    if ($LASTEXITCODE -ne 0) { throw 'Lab sample failed.' }
    # Rejected rows are expected for this fixture. The CLI uses exit 1 for a partial report.
    $mixed = & $Python -m app.processing labs samples/labs-mixed.json
    $code = $LASTEXITCODE
    if ($code -ne 1) { throw "Mixed sample returned unexpected exit code $code" }
    $report = ($mixed -join "`n") | ConvertFrom-Json
    if ($report.accepted_rows -ne 2 -or $report.rejected_rows -ne 4) { throw 'Mixed sample counts were incorrect.' }
    $mixed | Write-Output
    & $Python -m benchmarks.processing --rows 10000
    if ($LASTEXITCODE -ne 0) { throw 'Benchmark failed.' }
    Write-Host 'Phase 09 processing checks passed.'
} finally { Pop-Location }

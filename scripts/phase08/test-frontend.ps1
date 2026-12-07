$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '../..')
try {
    npm run test -w '@medicore/web'
    if ($LASTEXITCODE -ne 0) { throw 'Frontend tests failed.' }
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'Type check failed.' }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
    Write-Host 'Frontend tests, type checking and build passed.'
} finally { Pop-Location }

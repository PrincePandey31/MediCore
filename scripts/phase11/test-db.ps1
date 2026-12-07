$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$project = 'medicore-test-' + ([Guid]::NewGuid().ToString('N').Substring(0,8))
$compose = Join-Path $root 'deploy/compose.test.yml'
$previous = [Environment]::GetEnvironmentVariable('DATABASE_URL', 'Process')
function Invoke-Checked { param([scriptblock]$Command) & $Command; if ($LASTEXITCODE -ne 0) { throw "Command failed with exit $LASTEXITCODE" } }
Push-Location $root
try {
    Invoke-Checked { docker compose -p $project -f $compose up -d --wait }
    $env:DATABASE_URL = 'postgresql://medicore:medicore_test_only@127.0.0.1:55472/medicore_test?schema=public'
    Invoke-Checked { npm run db:migrate -w '@medicore/api' }
    Invoke-Checked { npm run test:integrations -w '@medicore/api' }
} finally {
    [Environment]::SetEnvironmentVariable('DATABASE_URL', $previous, 'Process')
    docker compose -p $project -f $compose down -v
    if ($LASTEXITCODE -ne 0) { Write-Warning "Test cleanup failed: $project" }
    Pop-Location
}

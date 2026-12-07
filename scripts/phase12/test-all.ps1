param(
    [ValidateSet('All','Quick','Database','Capstone','Browser')][string]$Mode = 'All',
    [switch]$IncludeBrowser
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$results = [System.Collections.Generic.List[object]]::new()
$testUrl = 'postgresql://medicore:medicore_test_only@127.0.0.1:55472/medicore_test?schema=public'
$redisUrl = 'redis://127.0.0.1:56482'
$variables = @('DATABASE_URL','REDIS_URL','MEDICORE_PHASE12')
$previous = @{}
foreach ($name in $variables) { $previous[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
function Invoke-Checked([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "Native command exited with $LASTEXITCODE" }
}
function Run-Check([string]$Name,[scriptblock]$Command) {
    Write-Host "`n=== $Name ==="
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $status = 'PASS'
    try { & $Command } catch { $status = 'FAIL'; Write-Warning "$Name failed: $($_.Exception.Message)" }
    finally {
        $watch.Stop()
        $results.Add([pscustomobject]@{ suite=$Name; status=$status; seconds=[Math]::Round($watch.Elapsed.TotalSeconds,2) })
    }
}
function Run-Isolated([string]$Task,[switch]$Capstone) {
    $project = 'medicore-p12-' + [Guid]::NewGuid().ToString('N').Substring(0,12)
    $compose = @('-p',$project,'-f','deploy/compose.test.yml')
    if ($Capstone) { $compose += @('-f','deploy/compose.phase12.yml') }
    $ports = @(55472); if ($Capstone) { $ports += 56482 }
    # Do not attach to an existing service, even if it uses the expected test port.
    foreach ($port in $ports) {
        if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw "Test port $port is already occupied. Stop the unrelated test service first." }
    }
    try {
        Invoke-Checked { docker compose @compose up -d --wait }
        $env:DATABASE_URL = $testUrl
        $env:MEDICORE_PHASE12 = 'isolated'
        $env:REDIS_URL = $redisUrl # Never fall back to the development Redis URL.
        Invoke-Checked { npm run db:migrate -w '@medicore/api' }
        if (!$Capstone) { Invoke-Checked { npm run $Task -w '@medicore/api' } }
        else {
            Invoke-Checked { npm exec --offline -w '@medicore/api' -- tsx tests/capstone.integration.ts }
            Invoke-Checked { docker compose @compose stop postgres }
            Invoke-Checked { npm exec --offline -w '@medicore/api' -- tsx tests/outage.integration.ts down }
            Invoke-Checked { docker compose @compose up -d --wait }
            Invoke-Checked { npm exec --offline -w '@medicore/api' -- tsx tests/outage.integration.ts up }
        }
    } finally {
        foreach ($name in $variables) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
        docker compose @compose down -v
        if ($LASTEXITCODE -ne 0) { throw "Isolated test cleanup failed for $project. Inspect this project only." }
    }
}
Push-Location $root
try {
    if ($Mode -in @('All','Quick','Database','Capstone')) {
        Run-Check 'Prisma generate' { Invoke-Checked { npm run db:generate -w '@medicore/api' } }
        if ($results[$results.Count - 1].status -ne 'PASS') { throw 'Stop backend and Prisma Studio, then resolve client generation before testing.' }
    }
    if ($Mode -in @('All','Quick')) {
        Run-Check 'Backend unit tests' { Invoke-Checked { npm run test -w '@medicore/api' -- --testTimeout=30000 } }
        Run-Check 'Frontend unit tests' { Invoke-Checked { npm run test -w '@medicore/web' } }
        Run-Check 'Python tests' {
            Push-Location 'services/analytics'
            try { Invoke-Checked { & ./.venv/Scripts/python.exe -m pytest -q } } finally { Pop-Location }
        }
        Run-Check 'TypeScript' { Invoke-Checked { npm run typecheck } }
        Run-Check 'Production build' { Invoke-Checked { npm run build } }
    }
    if ($Mode -in @('All','Database')) {
        foreach ($task in @('test:db','test:security','test:registry','test:appointments','test:encounters','test:lab-billing','test:analytics','test:integrations')) {
            Run-Check $task { Run-Isolated $task }
        }
    }
    if ($Mode -in @('All','Database','Capstone')) { Run-Check 'Capstone and outage recovery' { Run-Isolated 'capstone' -Capstone } }
    if ($Mode -eq 'Browser' -or $IncludeBrowser) {
        Run-Check 'Live browser role checks' {
            if (!$env:MEDICORE_E2E_PASSWORD) { throw 'Set MEDICORE_E2E_PASSWORD and start the local demo API and UI before browser checks.' }
            Invoke-Checked { npm run test:e2e -w '@medicore/web' }
        }
    }
} finally {
    foreach ($name in $variables) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    Pop-Location
    Write-Host "`n=== Phase 12 execution summary ==="
    $results | Format-Table -AutoSize | Out-Host
    $report = Join-Path ([IO.Path]::GetTempPath()) ('medicore-phase12-' + [Guid]::NewGuid().ToString('N') + '.json')
    [pscustomobject]@{ timestampUtc=[DateTime]::UtcNow.ToString('o'); mode=$Mode; browserRequested=($Mode -eq 'Browser' -or $IncludeBrowser.IsPresent); suites=$results.ToArray() } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $report -Encoding utf8
    Write-Host "Status-only report: $report"
}
if (@($results | Where-Object { $_.status -eq 'FAIL' }).Count -gt 0) { throw 'One or more suites failed. Review the output; do not mark the assessment complete.' }
Write-Host 'All requested Phase 12 checks passed.'

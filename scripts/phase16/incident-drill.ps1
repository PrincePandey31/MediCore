$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runner = Join-Path $root 'scripts/phase12/test-all.ps1'
if (!(Test-Path $runner)) { throw 'Phase 12 test runner is missing.' }
$null = Get-Command node -ErrorAction Stop
$folder = Join-Path $env:LOCALAPPDATA 'MediCoreAssessment'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
$id = [Guid]::NewGuid().ToString('N')
$stdout = Join-Path ([IO.Path]::GetTempPath()) "medicore-$id.stdout"
$stderr = Join-Path ([IO.Path]::GetTempPath()) "medicore-$id.stderr"
$report = Join-Path $folder "incident-$id.json"
Write-Host 'Running the existing isolated Phase 12 capstone. Development and demo volumes are not targeted.'
try {
    $arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $runner + '" -Mode Capstone'
    $process = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -WorkingDirectory $root -RedirectStandardOutput $stdout -RedirectStandardError $stderr -NoNewWindow -Wait -PassThru
    & node (Join-Path $PSScriptRoot 'incident-report.mjs') $stdout $process.ExitCode $report
    $reportExit = $LASTEXITCODE
    if ($reportExit -ne 0) {
        Write-Warning 'Incident checks incomplete. Review local diagnostic output; redact before sharing.'
        Get-Content -LiteralPath $stdout -Tail 100 | Out-Host
        Get-Content -LiteralPath $stderr -Tail 100 | Out-Host
        throw 'Incident drill did not pass. Do not mark the assessment complete.'
    }
    Write-Host 'All five incident scenarios confirmed by the capstone run.'
} finally {
    Remove-Item -LiteralPath $stdout,$stderr -Force -ErrorAction SilentlyContinue
}

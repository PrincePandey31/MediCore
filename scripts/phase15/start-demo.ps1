param([switch]$NoBuild)
. "$PSScriptRoot/common.ps1"
$null = Get-DemoConfig
if (!(Test-Path (Join-Path $Root 'package-lock.json'))) { throw 'A verified package-lock.json is required.' }
if (Test-Path (Join-Path $Root 'apps/frontend/public/api-docs/index.html')) { throw 'Remove generated Swagger assets using Phase 14 setup-swagger.ps1 -Remove first.' }
Invoke-CheckedDocker compose @ComposeArgs config --quiet
if (!$NoBuild) { Invoke-CheckedDocker compose @ComposeArgs --parallel 1 build api web analytics }
Invoke-CheckedDocker compose @ComposeArgs up -d --no-build --wait --wait-timeout 240
Invoke-CheckedDocker compose @ComposeArgs ps -a

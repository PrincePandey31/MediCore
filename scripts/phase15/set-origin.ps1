param([Parameter(Mandatory=$true)][string]$Origin)
. "$PSScriptRoot/common.ps1"
$null = Get-DemoConfig
if ($Origin -cne 'http://localhost:8181' -and $Origin -cnotmatch '^https://[a-z0-9-]+\.trycloudflare\.com$') { throw 'Provide the exact HTTPS quick tunnel origin, no slash or path, or http://localhost:8181.' }
$lines = [IO.File]::ReadAllLines($EnvFile) | ForEach-Object { if ($_ -match '^MEDICORE_WEB_ORIGIN=') { "MEDICORE_WEB_ORIGIN=$Origin" } else { $_ } }
[IO.File]::WriteAllLines($EnvFile,[string[]]$lines,[Text.UTF8Encoding]::new($false))
Invoke-CheckedDocker compose @ComposeArgs up -d --no-build --wait --wait-timeout 240
Write-Host "Demo origin set to $Origin. Existing demo volumes preserved."

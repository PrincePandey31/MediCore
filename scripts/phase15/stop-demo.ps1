. "$PSScriptRoot/common.ps1"
$null = Get-DemoConfig
Invoke-CheckedDocker compose @ComposeArgs down
Write-Host 'Demo stopped; volumes retained. Stop the cloudflared terminal separately.'

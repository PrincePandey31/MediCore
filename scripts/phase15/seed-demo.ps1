. "$PSScriptRoot/common.ps1"
$config = Get-DemoConfig
if ($config.MEDICORE_WEB_ORIGIN -cne 'http://localhost:8181') { throw 'Stop the tunnel and reset local origin before seeding.' }
if (Get-Process cloudflared -ErrorAction SilentlyContinue) { throw 'Stop cloudflared before seeding.' }
$secure = Read-Host 'Choose a unique private demo password (16-128 characters)' -AsSecureString
$credential = [PSCredential]::new('demo',$secure)
try {
    $env:MEDICORE_DEMO_PASSWORD = $credential.GetNetworkCredential().Password
    if ($env:MEDICORE_DEMO_PASSWORD.Length -lt 16 -or $env:MEDICORE_DEMO_PASSWORD.Length -gt 128) { throw 'Password must contain 16-128 characters.' }
    Invoke-CheckedDocker compose @ComposeArgs exec -T -e MEDICORE_LOCAL_CONTAINER_DEMO=1 -e MEDICORE_DEMO_PASSWORD api npm run db:seed:auth
} finally { Remove-Item Env:MEDICORE_DEMO_PASSWORD -ErrorAction SilentlyContinue; Remove-Variable credential,secure -ErrorAction SilentlyContinue }

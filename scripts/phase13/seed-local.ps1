$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
try {
    $c = @('-p','medicore-container','--env-file','deploy/.env.container','-f','deploy/compose.container.yml')
    $secure = Read-Host 'Choose a local-only demo password (12-128 characters)' -AsSecureString
    $credential = [PSCredential]::new('demo', $secure)
    $env:MEDICORE_DEMO_PASSWORD = $credential.GetNetworkCredential().Password
    docker compose @c exec -T -e MEDICORE_LOCAL_CONTAINER_DEMO=1 -e MEDICORE_DEMO_PASSWORD api npm run db:seed:auth
    if ($LASTEXITCODE -ne 0) { throw 'Local demo seed failed.' }
} finally {
    Remove-Item Env:MEDICORE_DEMO_PASSWORD -ErrorAction SilentlyContinue
    Remove-Variable credential,secure -ErrorAction SilentlyContinue
    Pop-Location
}

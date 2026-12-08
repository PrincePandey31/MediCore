$ErrorActionPreference = 'Stop'
$script:Root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$script:EnvFile = Join-Path $Root 'deploy/.env.demo'
$script:ComposeArgs = @('-p','medicore-demo','--env-file',$EnvFile,'-f',(Join-Path $Root 'deploy/compose.container.yml'))
function Invoke-CheckedDocker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw 'Docker command failed. Inspect service status; do not delete volumes.' }
}
function New-Secret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes); return ([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant() }
    finally { $rng.Dispose() }
}
function Get-DemoConfig {
    if (!(Test-Path $EnvFile)) { throw 'Run setup-demo.ps1 first.' }
    $values = @{}
    foreach ($line in [IO.File]::ReadAllLines($EnvFile)) {
        if ($line -notmatch '^([A-Z_]+)=(.+)$') { throw 'Invalid demo environment entry.' }
        $key = $Matches[1]; $value = $Matches[2]
        if ($values.ContainsKey($key) -or (Test-Path "Env:$key")) { throw "Duplicate or inherited variable: $key" }
        $values[$key] = $value
    }
    foreach ($key in @('POSTGRES_PASSWORD','JWT_SECRET','ANALYTICS_SERVICE_TOKEN','FHIR_MOCK_TOKEN','NOTIFICATION_WEBHOOK_SECRET')) {
        if ($values[$key] -notmatch '^[a-f0-9]{64}$') { throw "Invalid secret: $key" }
    }
    if ($values.MEDICORE_HTTP_PORT -ne '8181' -or $values.MEDICORE_IMAGE_TAG -ne 'phase15-demo') { throw 'Unexpected demo port or image tag.' }
    if ($values.MEDICORE_WEB_ORIGIN -cne 'http://localhost:8181' -and $values.MEDICORE_WEB_ORIGIN -cnotmatch '^https://[a-z0-9-]+\.trycloudflare\.com$') { throw 'Invalid demo origin.' }
    return $values
}

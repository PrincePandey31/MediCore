$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$file = Join-Path $root 'deploy/.env.container'
if (Test-Path $file) { Write-Host 'Container environment already exists; preserved.'; return }
& git -C $root check-ignore --quiet deploy/.env.container
if ($LASTEXITCODE -ne 0) { throw 'Ignore deploy/.env.container in Git before generating secrets.' }
function New-Secret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes); return ([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant() }
    finally { $rng.Dispose() }
}
$lines = @('POSTGRES_PASSWORD','JWT_SECRET','ANALYTICS_SERVICE_TOKEN','FHIR_MOCK_TOKEN','NOTIFICATION_WEBHOOK_SECRET') | ForEach-Object { "$_=$(New-Secret)" }
$lines += @('MEDICORE_WEB_ORIGIN=http://localhost:8180','MEDICORE_HTTP_PORT=8180','MEDICORE_IMAGE_TAG=local')
[IO.File]::WriteAllLines($file, [string[]]$lines, [Text.UTF8Encoding]::new($false))
Write-Host 'Container environment generated. Secret values not printed.'

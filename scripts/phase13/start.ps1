$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
try {
    if (!(Test-Path package-lock.json)) { throw 'Run npm install and commit package-lock.json first.' }
    if (!(Test-Path deploy/.env.container)) { throw 'Run scripts/phase13/setup-env.ps1 first.' }
    foreach ($key in @('POSTGRES_PASSWORD','JWT_SECRET','ANALYTICS_SERVICE_TOKEN','FHIR_MOCK_TOKEN','NOTIFICATION_WEBHOOK_SECRET')) {
        $line = @(Get-Content deploy/.env.container | Where-Object { $_ -match "^$key=[a-f0-9]{64}$" })
        if ($line.Count -ne 1) { throw "Invalid or missing generated value for $key" }
        if (Test-Path "Env:$key") { throw "Clear inherited environment variable $key before starting the container stack." }
    }
    $argsList = @('-p','medicore-container','--env-file','deploy/.env.container','-f','deploy/compose.container.yml')
    docker compose @argsList config --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Invalid Compose configuration.' }
    docker compose @argsList build api web analytics
    if ($LASTEXITCODE -ne 0) { throw 'Image build failed.' }
    docker compose @argsList up -d --no-build --wait --wait-timeout 240
    if ($LASTEXITCODE -ne 0) { throw 'Startup failed. Inspect service logs; do not reset volumes.' }
    docker compose @argsList ps -a
    if ($LASTEXITCODE -ne 0) { throw 'Could not list services.' }
} finally { Pop-Location }

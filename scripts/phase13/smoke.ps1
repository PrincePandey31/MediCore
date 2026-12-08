$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $root
try {
    $c = @('-p','medicore-container','--env-file','deploy/.env.container','-f','deploy/compose.container.yml')
    foreach ($service in @('api','web','analytics','fhir','worker','gateway','postgres','redis')) {
        $id = docker compose @c ps -q $service
        if ($LASTEXITCODE -ne 0 -or !$id) { throw "Missing service: $service" }
        $health = docker inspect --format '{{.State.Health.Status}}' $id
        if ($LASTEXITCODE -ne 0 -or $health -ne 'healthy') { throw "$service not healthy" }
        Write-Host "PASS: $service healthy"
    }
    $id = docker compose @c ps -a -q migrate
    if ($LASTEXITCODE -ne 0 -or !$id) { throw 'Migration container missing' }
    $state = docker inspect --format '{{.State.Status}}:{{.State.ExitCode}}' $id
    if ($state -ne 'exited:0') { throw 'Migration did not complete successfully' }
    foreach ($service in @('api','web','analytics','fhir','worker','postgres','redis')) {
        $id = docker compose @c ps -q $service
        $ports = docker port $id
        if ($LASTEXITCODE -ne 0 -or $ports) { throw "$service has unexpected published ports" }
    }
    $port = ((Get-Content deploy/.env.container | Where-Object { $_ -match '^MEDICORE_HTTP_PORT=' }) -replace '^MEDICORE_HTTP_PORT=','')
    if (!$port) { $port = '8180' }
    $base = "http://localhost:$port"
    $health = Invoke-RestMethod "$base/health"
    $ready = Invoke-RestMethod "$base/ready"
    if ($health.status -ne 'healthy' -or $ready.status -ne 'ready') { throw 'Gateway status incorrect' }
    $home = Invoke-WebRequest "$base/" -UseBasicParsing
    if ($home.StatusCode -ne 200 -or $home.Content -notmatch 'MediCore') { throw 'Frontend unavailable' }
    $status = curl.exe -sS -o NUL -w '%{http_code}' "$base/api/v1/auth/me"
    if ($LASTEXITCODE -ne 0 -or $status -ne '401') { throw 'Protected route should return 401' }
    $status = curl.exe -sS -o NUL -w '%{http_code}' -X POST "$base/api/v1/notifications/webhook"
    if ($LASTEXITCODE -ne 0 -or $status -ne '404') { throw 'Private webhook exposed' }
    Write-Host 'Phase 13 container smoke checks passed.' 
} finally { Pop-Location }

$ErrorActionPreference = 'Stop'
$urls = @('http://127.0.0.1:5100/health','http://127.0.0.1:5100/ready','http://127.0.0.1:5100/api/v1','http://127.0.0.1:8100/health','http://127.0.0.1:8100/ready','http://localhost:3100')
foreach ($url in $urls) {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5
    if ($response.StatusCode -ne 200) { throw "Unexpected status for $url" }
    Write-Host "OK $($response.StatusCode) $url"
}

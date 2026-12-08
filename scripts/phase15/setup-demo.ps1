. "$PSScriptRoot/common.ps1"
if (Test-Path $EnvFile) { $null = Get-DemoConfig; Write-Host 'Demo environment preserved.'; return }
& git -C $Root check-ignore --quiet deploy/.env.demo
if ($LASTEXITCODE -ne 0) { throw 'The demo environment must be Git-ignored.' }
$lines = @('POSTGRES_PASSWORD','JWT_SECRET','ANALYTICS_SERVICE_TOKEN','FHIR_MOCK_TOKEN','NOTIFICATION_WEBHOOK_SECRET') | ForEach-Object { "$_=$(New-Secret)" }
$lines += @('MEDICORE_WEB_ORIGIN=http://localhost:8181','MEDICORE_HTTP_PORT=8181','MEDICORE_IMAGE_TAG=phase15-demo')
[IO.File]::WriteAllLines($EnvFile,[string[]]$lines,[Text.UTF8Encoding]::new($false))
Write-Host 'Separate demo environment created; secrets not printed.'

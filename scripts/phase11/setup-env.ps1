$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot '../../apps/backend/.env'
if (!(Test-Path $path)) { throw 'Backend .env missing' }
foreach ($name in @('FHIR_MOCK_TOKEN','NOTIFICATION_WEBHOOK_SECRET')) {
  $lines = Get-Content $path
  $existing = @($lines | Where-Object { $_ -match "^$name=" })
  if ($existing.Count -gt 1) { throw "Duplicate setting: $name" }
  if ($existing.Count -eq 1 -and $existing[0] -match "^$name=[a-f0-9]{64}$") { continue }
  if ($existing.Count -eq 1) { throw "Invalid existing setting: $name. Remove the invalid line before running again." }
  $bytes = New-Object byte[] 32
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $value = ([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant()
  Add-Content -LiteralPath $path -Value "`n$name=$value" -Encoding ascii
}
Write-Host 'Sandbox secrets configured. Values not printed.'

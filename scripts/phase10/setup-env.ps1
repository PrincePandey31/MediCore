$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$path = Join-Path $root 'apps/backend/.env'
if (!(Test-Path $path)) { throw 'Backend .env missing. Complete Phase 3 setup first.' }
$text = [IO.File]::ReadAllText($path)
$entries = [regex]::Matches($text, '(?m)^ANALYTICS_SERVICE_TOKEN=(.*)\r?$')
if ($entries.Count -gt 1) { throw 'Remove duplicate ANALYTICS_SERVICE_TOKEN entries first.' }
if ($entries.Count -eq 0 -or $entries[0].Groups[1].Value.Trim() -eq '') {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $token = ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
    if ($entries.Count -eq 1) { $text = [regex]::Replace($text, '(?m)^ANALYTICS_SERVICE_TOKEN=.*\r?$', "ANALYTICS_SERVICE_TOKEN=$token") }
    else { $text = $text.TrimEnd() + "`r`nANALYTICS_SERVICE_TOKEN=$token`r`n" }
} elseif ($entries[0].Groups[1].Value.Trim() -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid existing analytics token. Correct it locally.' }
if ($text -notmatch '(?m)^ANALYTICS_ORIGIN=') { $text = $text.TrimEnd() + "`r`nANALYTICS_ORIGIN=http://127.0.0.1:8100`r`n" }
[IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding($false)))
Write-Host 'Analytics environment configured. Secret not printed.'

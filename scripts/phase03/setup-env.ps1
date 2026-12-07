$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$path = Join-Path $root 'apps/backend/.env'
if (!(Test-Path $path)) { throw 'Run scripts/phase02/setup-env.ps1 first.' }
$content = [IO.File]::ReadAllText($path)
$matches = [regex]::Matches($content, '(?m)^JWT_SECRET=.*$')
if ($matches.Count -gt 1) { throw 'Duplicate JWT_SECRET entries. Correct .env manually.' }
if ($matches.Count -eq 1 -and $matches[0].Value.Trim() -match '^JWT_SECRET=[a-fA-F0-9]{64}$') { Write-Host 'Existing JWT secret preserved.'; return }
if ($matches.Count -eq 1 -and $matches[0].Value.Trim() -ne 'JWT_SECRET=') { throw 'Existing JWT_SECRET has an unsupported format. Review before replacing it.' }
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $bytes = New-Object byte[] 32; $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$secret = ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
if ($matches.Count -eq 1) { $content = [regex]::Replace($content, '(?m)^JWT_SECRET=.*$', "JWT_SECRET=$secret") }
else { $content = $content.TrimEnd() + "`r`nJWT_SECRET=$secret`r`n" }
[IO.File]::WriteAllText($path, $content, (New-Object Text.UTF8Encoding($false)))
Write-Host 'Local JWT secret configured; value not printed.'

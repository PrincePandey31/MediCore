$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$previous = [Environment]::GetEnvironmentVariable('MEDICORE_DEMO_PASSWORD', 'Process')
$secure = Read-Host 'Choose a local demo password (12-128 characters)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
Push-Location $root
try {
    $env:MEDICORE_DEMO_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    if ($env:MEDICORE_DEMO_PASSWORD.Length -lt 12 -or $env:MEDICORE_DEMO_PASSWORD.Length -gt 128) { throw 'Password must have 12-128 characters.' }
    npm run db:seed:auth -w '@medicore/api'
    if ($LASTEXITCODE -ne 0) { throw 'Demo seed failed.' }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    [Environment]::SetEnvironmentVariable('MEDICORE_DEMO_PASSWORD', $previous, 'Process')
    Pop-Location
}

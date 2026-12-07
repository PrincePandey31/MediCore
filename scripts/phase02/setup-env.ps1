$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$path = Join-Path $root 'apps/backend/.env'
$example = Join-Path $root 'apps/backend/.env.example'
if (!(Test-Path $path)) { Copy-Item $example $path }
else {
    foreach ($line in Get-Content $example) {
        if ($line -match '^(DATABASE_URL|REDIS_URL)=') {
            $key = $Matches[1]
            if (!(Select-String -Path $path -Pattern ("^\s*(?:export\s+)?" + $key + "\s*=") -Quiet)) {
                Add-Content -LiteralPath $path -Value ("`r`n" + $line) -Encoding ascii
            }
        }
    }
}
Write-Host 'Backend environment configured. Existing values were preserved.'

param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$target = Join-Path $root 'apps/frontend/public/api-docs'
$generated = @('index.html','init.js','openapi.json','swagger-ui.css','swagger-ui-bundle.js','LICENSE','NOTICE')
if (!(Test-Path (Join-Path $target '.gitignore'))) { throw 'Phase 14 must be installed first.' }
if ($Remove) {
    foreach ($name in $generated) {
        $path = Join-Path $target $name
        if (Test-Path $path) { Remove-Item -LiteralPath $path -Force }
    }
    Write-Host 'Local Swagger assets removed. Source documentation preserved.'
    exit 0
}
$temp = Join-Path ([IO.Path]::GetTempPath()) ('medicore-swagger-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temp | Out-Null
try {
    & npm.cmd pack swagger-ui-dist@5.36.0 --ignore-scripts --pack-destination $temp
    if ($LASTEXITCODE -ne 0) { throw 'Swagger UI download failed.' }
    & tar.exe -xzf (Join-Path $temp 'swagger-ui-dist-5.36.0.tgz') -C $temp
    if ($LASTEXITCODE -ne 0) { throw 'Swagger UI extraction failed.' }
    foreach ($name in @('swagger-ui.css','swagger-ui-bundle.js')) {
        Copy-Item (Join-Path $temp "package/$name") (Join-Path $target $name) -Force
    }
    foreach ($name in @('LICENSE','NOTICE')) {
        $source = Join-Path $temp "package/$name"
        if (Test-Path $source) { Copy-Item $source (Join-Path $target $name) -Force }
    }
    Copy-Item (Join-Path $root 'docs/api/swagger/index.html') $target -Force
    Copy-Item (Join-Path $root 'docs/api/swagger/init.js') $target -Force
    & node (Join-Path $PSScriptRoot 'public-spec.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Public specification generation failed.' }
    Write-Host 'Swagger ready at http://localhost:3100/api-docs/index.html after starting the frontend.'
} finally { Remove-Item -LiteralPath $temp -Recurse -Force }

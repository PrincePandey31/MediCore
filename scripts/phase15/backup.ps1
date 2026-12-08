. "$PSScriptRoot/common.ps1"
$null = Get-DemoConfig
$dir = Join-Path $env:LOCALAPPDATA 'MediCoreDemoBackups'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$name = 'medicore-demo-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8) + '.dump'
$file = Join-Path $dir $name
$remote = "/tmp/$name"
try {
    Invoke-CheckedDocker compose @ComposeArgs exec -T postgres pg_dump -U medicore -d medicore_container -Fc -f $remote
    Invoke-CheckedDocker compose @ComposeArgs exec -T postgres pg_restore -l $remote | Out-Null
    Invoke-CheckedDocker compose @ComposeArgs cp "postgres:$remote" $file
    if ((Get-Item $file).Length -le 0) { throw 'Backup is empty.' }
    $hash = (Get-FileHash -Algorithm SHA256 $file).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$file.sha256",$hash,[Text.UTF8Encoding]::new($false))
    Write-Host "Backup: $file"
    Write-Host "SHA256: $hash"
} finally { & docker compose @ComposeArgs exec -T postgres rm -f $remote | Out-Null }

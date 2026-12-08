param([Parameter(Mandatory=$true)][string]$Backup)
. "$PSScriptRoot/common.ps1"
$file = (Resolve-Path -LiteralPath $Backup).Path
if (!(Test-Path -LiteralPath "$file.sha256")) { throw 'Checksum sidecar missing.' }
$expected = ([IO.File]::ReadAllText("$file.sha256")).Trim()
if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected) { throw 'Backup checksum mismatch.' }
$name = 'medicore-restore-' + [guid]::NewGuid().ToString('N').Substring(0,12)
$volume = "$name-data"
if (Test-Path Env:POSTGRES_PASSWORD) { throw 'Clear inherited POSTGRES_PASSWORD first.' }
$created = $false
try {
    $env:POSTGRES_PASSWORD = New-Secret
    Invoke-CheckedDocker volume create $volume | Out-Null
    Invoke-CheckedDocker run -d --name $name --network none -e POSTGRES_PASSWORD -e POSTGRES_DB=restore_check -e POSTGRES_USER=medicore -v "${volume}:/var/lib/postgresql/data" postgres:16-alpine | Out-Null
    $created = $true
    $ready = $false
    for ($i=0; $i -lt 60; $i++) {
        & docker exec $name pg_isready -h 127.0.0.1 -U medicore -d restore_check | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 2
    }
    if (!$ready) { throw 'Temporary restore database did not start.' }
    Invoke-CheckedDocker cp $file "${name}:/tmp/backup.dump"
    Invoke-CheckedDocker exec $name pg_restore --exit-on-error --single-transaction --no-owner --no-privileges -U medicore -d restore_check /tmp/backup.dump
    $sql = 'SELECT COUNT(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;'
    # Pass SQL over stdin to avoid PowerShell/native quote conversion.
    $count = $sql | & docker exec -i $name psql -v ON_ERROR_STOP=1 -U medicore -d restore_check -At
    if ($LASTEXITCODE -ne 0 -or [int]$count -lt 7) { throw 'Missing completed migrations in restored database.' }
    foreach ($table in @('User','Patient','Appointment','LabResult','AuditRecord','Invoice','NotificationJob')) {
        $query = 'SELECT COUNT(*) FROM "' + $table + '";'
        $rows = $query | & docker exec -i $name psql -v ON_ERROR_STOP=1 -U medicore -d restore_check -At
        if ($LASTEXITCODE -ne 0) { throw "Restored table check failed: $table" }
        Write-Host "$table rows: $rows"
    }
    Write-Host "PASS: backup restored into isolated database; $count completed migrations."
} finally {
    Remove-Item Env:POSTGRES_PASSWORD -ErrorAction SilentlyContinue
    if ($created) { & docker rm -f $name | Out-Null }
    & docker volume rm $volume | Out-Null
}

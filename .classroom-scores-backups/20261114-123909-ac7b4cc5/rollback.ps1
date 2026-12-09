[CmdletBinding()]
param()
$ErrorActionPreference = "Stop"
$metadata = Get-Content -LiteralPath (Join-Path $PSScriptRoot "rollback.json") -Raw | ConvertFrom-Json
foreach ($entry in $metadata.files) {
    $target = Join-Path $metadata.projectPath $entry.path
    if (-not (Test-Path -LiteralPath $target -PathType Leaf)) { throw "Rollback stopped: missing $($entry.path)." }
    if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne $entry.installedHash) {
        throw "Rollback stopped: $($entry.path) was changed after installation. No files restored."
    }
    if ($entry.existed -and -not (Test-Path -LiteralPath (Join-Path $PSScriptRoot ("originals\" + $entry.path)))) {
        throw "Rollback stopped: original backup missing for $($entry.path)."
    }
}
foreach ($entry in $metadata.files) {
    $target = Join-Path $metadata.projectPath $entry.path
    if ($entry.existed) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot ("originals\" + $entry.path)) -Destination $target -Force }
    else { Remove-Item -LiteralPath $target -Force }
}
Write-Host "Classroom leaderboard and settings update rolled back. Restart the server and refresh." -ForegroundColor Green
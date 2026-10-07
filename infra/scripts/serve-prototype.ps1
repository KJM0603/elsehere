param([int]$Port = 8765)
$ErrorActionPreference = 'Stop'
$repoPath = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
python (Join-Path $repoPath 'backend\server.py') --port $Port
exit $LASTEXITCODE

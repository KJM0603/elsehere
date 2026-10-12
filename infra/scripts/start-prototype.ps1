param(
    [int]$Port = 8765,
    [switch]$Voice,
    [switch]$NoBrowser
)
# One-step entry for teammates: uses the committed WebGL build, starts the server and opens the browser.
$ErrorActionPreference = 'Stop'
$repoPath = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$url = "http://127.0.0.1:$Port"

if (-not (Test-Path -LiteralPath (Join-Path $repoPath 'frontend\unity\Builds\WebGL\index.html'))) {
    throw 'WebGL build not found. Pull the latest branch, or build it with infra\scripts\build-prototype.ps1 (Unity required).'
}

$venvPython = Join-Path $repoPath '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $venvPython)) {
    $version = & python -c 'import sys; print(sys.version_info >= (3, 10))' 2>$null
    if ($LASTEXITCODE -ne 0 -or $version -ne 'True') { throw 'Python 3.10 or newer is required on PATH.' }
}

# Voice input and translation need local models (about 3 GB, downloaded once).
if ($Voice) {
    & (Join-Path $PSScriptRoot 'setup-stt.ps1')
} elseif (-not (Test-Path -LiteralPath $venvPython)) {
    Write-Host 'Text-only mode: voice input and translation are off. Run with -Voice once to install them.'
}

$client = New-Object System.Net.Sockets.TcpClient
try {
    $client.Connect('127.0.0.1', $Port)
    Write-Host "Port $Port is already in use. Opening $url"
    if (-not $NoBrowser) { Start-Process $url }
    return
} catch { } finally { $client.Dispose() }

if (-not $NoBrowser) {
    # The server loads its models before listening, so open the page once it answers.
    $null = Start-Job -ArgumentList $url -ScriptBlock {
        param($url)
        for ($i = 0; $i -lt 180; $i++) {
            try { Invoke-WebRequest -UseBasicParsing -Uri "$url/api/health" -TimeoutSec 2 | Out-Null; Start-Process $url; return }
            catch { Start-Sleep -Seconds 1 }
        }
    }
}
Write-Host "Starting Language Town at $url (Ctrl+C to stop)"
& (Join-Path $PSScriptRoot 'serve-prototype.ps1') -Port $Port

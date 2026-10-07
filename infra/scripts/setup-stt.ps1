$ErrorActionPreference = 'Stop'
$repoPath = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$venvPath = Join-Path $repoPath '.venv'
$pythonPath = Join-Path $venvPath 'Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) {
    python -m venv $venvPath
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the Python virtual environment.' }
}
& $pythonPath -m pip install -r (Join-Path $repoPath 'backend\requirements-stt.txt')
if ($LASTEXITCODE -ne 0) { throw 'Could not install the local STT dependencies.' }
Push-Location $repoPath
try {
    & $pythonPath -c 'from backend import stt; stt.warmup(); print("STT_MODEL_READY " + stt.model_name())'
    if ($LASTEXITCODE -ne 0) { throw 'Could not load the local STT model.' }
    & $pythonPath -m backend.setup_translation
    if ($LASTEXITCODE -ne 0) { throw 'Could not install the local English/Korean translation models.' }
} finally { Pop-Location }

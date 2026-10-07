param(
    [string]$UnityPath = 'C:\Program Files\Unity\Hub\Editor\6000.5.8f1\Editor\Unity.exe',
    [switch]$TestOnly
)
$ErrorActionPreference = 'Stop'
$repoPath = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$projectPath = Join-Path $repoPath 'frontend\unity'
if (-not (Test-Path -LiteralPath $UnityPath)) { throw "Unity editor not found: $UnityPath" }
New-Item -ItemType Directory -Force -Path (Join-Path $repoPath 'artifacts') | Out-Null
$method = if ($TestOnly) { 'LanguageTown.Editor.ConversationChecks.Run' } else { 'LanguageTown.Editor.PrototypeBuild.WebGL' }
$logPath = Join-Path $repoPath $(if ($TestOnly) { 'artifacts\unity-tests.log' } else { 'artifacts\unity-build.log' })
$arguments = '-batchmode -nographics -quit -buildTarget WebGL -projectPath "{0}" -executeMethod {1} -logFile "{2}"' -f $projectPath, $method, $logPath
$unityProcess = Start-Process -FilePath $UnityPath -ArgumentList $arguments -WindowStyle Hidden -PassThru -Wait
if ($unityProcess.ExitCode -ne 0) { throw "Unity failed. Inspect $logPath" }
$marker = if ($TestOnly) { 'PROTOTYPE_TESTS_OK' } else { 'PROTOTYPE_BUILD_OK' }
if (-not (Select-String -LiteralPath $logPath -Pattern $marker -Quiet)) { throw "Unity returned without completion marker. Inspect $logPath" }
Select-String -LiteralPath $logPath -Pattern $marker | ForEach-Object { $_.Line }

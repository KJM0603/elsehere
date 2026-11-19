<#
로컬 시연 백엔드를 8081에서 켠다 (시연 브랜치 worktree, 시연 퀘스트 켬).
DB 비밀번호와 워커 토큰은 실행 중인 a305-showcase-db·a305-showcase-ai 컨테이너에서 읽어 환경 변수로만 넘긴다(화면에 찍지 않음).

  .\start_showcase_backend.ps1
  .\start_showcase_backend.ps1 -Worktree <시연 브랜치 worktree 경로>
#>
param(
    [string]$Worktree = "C:\Users\SSAFY\Desktop\S15P31A305\.claude\worktrees\branch-853-practice-a7a97c",
    [int]$Port = 8081
)

$ErrorActionPreference = "Stop"

function Get-ContainerEnv([string]$container, [string]$name) {
    $line = docker inspect $container --format '{{range .Config.Env}}{{println .}}{{end}}' |
        Where-Object { $_ -like "$name=*" } | Select-Object -First 1
    if (-not $line) { throw "$container 컨테이너에 $name 값이 없습니다. 컨테이너가 켜져 있는지 확인하세요." }
    return $line.Substring($name.Length + 1)
}

docker start a305-showcase-db a305-showcase-ai | Out-Null

$env:JAVA_HOME = "$HOME\scoop\apps\temurin21-jdk\21.0.12-101.0"
$env:SERVER_PORT = "$Port"
$env:ELSEHERE_SHOWCASE_ENABLED = "true"
$env:SPRING_PROFILES_ACTIVE = "local"
$env:DB_URL = "jdbc:postgresql://localhost:5432/elsehere"
$env:DB_USERNAME = "elsehere"
$env:DB_PASSWORD = Get-ContainerEnv "a305-showcase-db" "POSTGRES_PASSWORD"
$env:AI_WORKER_BASE_URL = "http://localhost:8020"
$env:AI_WORKER_TOKEN = Get-ContainerEnv "a305-showcase-ai" "AI_WORKER_TOKEN"

Set-Location (Join-Path $Worktree "backend")
.\gradlew.bat bootRun --console=plain

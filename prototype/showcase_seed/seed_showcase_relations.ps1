<#
시연 계정의 NPC 관계 값과 게임 시각을 5분 시연 대본에 맞춰 넣는다 (로컬 a305-showcase-db 전용).
넣는 값은 seed_showcase_relations.sql 맨 위 설명을 본다.

쓰는 법
  게임에서 새 게스트 계정으로 들어간 뒤(호텔에서 시작) 게임을 끄거나 메뉴 화면에 둔 채로 실행한다.
  게임이 켜져 있으면 30초마다 서버 시각을 다시 받으므로 바뀐 시각이 곧 반영된다.

  .\seed_showcase_relations.ps1 -DryRun            # 가장 최근 계정에 넣어 보고 되돌림
  .\seed_showcase_relations.ps1                    # 가장 최근 계정에 넣음
  .\seed_showcase_relations.ps1 -UserId 5          # 계정 지정
  .\seed_showcase_relations.ps1 -LearnerName Minji # NPC가 기억하는 이름 (비우면 이름 없이)
  .\seed_showcase_relations.ps1 -PlaySeconds 237   # 게임 시각 (237초 = 1일차 오후 5시 29분)
#>
param(
    [long]$UserId = 0,
    [string]$LearnerName = "",
    [int]$PlaySeconds = 237,
    [switch]$DryRun,
    [string]$Container = "a305-showcase-db"
)

$ErrorActionPreference = "Stop"
$sqlPath = Join-Path $PSScriptRoot "seed_showcase_relations.sql"
$dry = if ($DryRun) { "true" } else { "false" }

Get-Content -Raw -Encoding UTF8 $sqlPath |
    docker exec -i $Container psql -U elsehere -d elsehere -X -q `
        -v "user_id=$UserId" -v "learner_name=$LearnerName" -v "play_seconds=$PlaySeconds" -v "dry_run=$dry"
if ($LASTEXITCODE -ne 0) {
    throw "psql 실행 실패 (exit $LASTEXITCODE)"
}

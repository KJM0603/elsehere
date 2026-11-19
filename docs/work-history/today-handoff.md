# 2026-11-06 작업 인계

사용자 요청에 따라 오늘 Claude가 진행하던 개발·검증·이슈 확인을 Codex가 이어서 담당합니다. 담당 업무의 전체 이력은 [업무 현황](README.md), 현재 남은 작업의 출발점은 아래와 같습니다. 아래 순서는 인계 점검을 위한 권장 순서이며, 사용자의 다음 작업 지시가 우선합니다.

## 먼저 보존·점검할 작업

- 현재 루트는 오래된 프로토타입 브랜치이며 코드·평가 결과·발표 자료의 미커밋 변경이 있습니다. 최신 서비스 코드는 기존 작업별 체크아웃에서 확인합니다.
- **-618 경찰 출동 작업은 병합 중입니다.** `.claude/worktrees/npc-intelligence-police-event-f74a8b`의 브랜치는 `feat/S15P31A305-618-police-dispatch-result`, HEAD는 `90f5d768`, MERGE_HEAD는 `0bc648b8175c415c1e71195c64e4e3dfb05c3d1c`입니다. 조회 당시 상태 항목은 81개이고, 인덱스 변경은 75파일·미스테이징 변경은 12파일입니다(두 집합은 겹침). 충돌 미해결 파일 목록은 비어 있지만 TownScene·경찰서 Scene·스크립트·재질·폰트 변경이 함께 있습니다. 충돌 표식이 없다는 이유만으로 병합을 완료하거나 Scene을 덮어쓰지 말고 변경 의도와 Unity 검증을 먼저 확인해야 합니다. 이번 인계 점검에서 병합 완료·취소·커밋을 수행하지 않았습니다.

## 이어받을 주요 작업

| 이슈 | 내용 | 확인한 출발점 |
| --- | --- | --- |
| [639](https://ssafy.atlassian.net/browse/S15P31A305-639) | STT both→bus 오인식 | dev 병합은 확인. Jira 진행 중. 배포·운영 재검증 여부 확인 필요 |
| [632](https://ssafy.atlassian.net/browse/S15P31A305-632) | NPC 글자·조각 음성 스트리밍 | `.claude/worktrees/elegant-noyce-f6a545`, `feat/S15P31A305-632-npc-reply-streaming`, HEAD `0b27f3e2`. 조회 당시 작업 트리 변경 없음 |
| [621](https://ssafy.atlassian.net/browse/S15P31A305-621) | GPU 의도 판정 우선 호출 | `.claude/worktrees/exciting-cori-6d76aa`, `feat/S15P31A305-621-judge-gpu-first`, HEAD `0d2a0104`. 조회 당시 작업 트리 변경 없음 |
| [618](https://ssafy.atlassian.net/browse/S15P31A305-618) | 경찰 신고 문맥·출동·해결 결과 | 위 병합 상태와 기존 변경부터 점검 |
| [635](https://ssafy.atlassian.net/browse/S15P31A305-635) | 칭찬 +7·좋은 대화 +3 | `.claude/worktrees/npc-affinity-structure-096c2a`, HEAD `f067ad30`. 관련 코드 커밋은 별도 Git 조회 자료에 기록. 조회 당시 작업 트리 변경 없음 |
| [619](https://ssafy.atlassian.net/browse/S15P31A305-619) | 표현력 있는 TTS 후보 비교 | `.claude/worktrees/npc-voice-naturalness-d846d9`, HEAD `379fce2b`. 조회 당시 작업 트리 변경 없음. 모델·샘플 산출물 및 GPU 서버 상태는 별도 확인 필요 |

위 6개 이슈는 새 Atlassian JQL 조회에서도 모두 진행 중입니다. 작업 트리가 깨끗하다는 사실은 테스트·MR 리뷰·배포가 완료되었다는 뜻이 아닙니다. 작업 경로에 `.claude`가 있어도 기존 Git 체크아웃이므로 Codex가 해당 지침을 읽고 이어서 사용할 수 있습니다.

## 이어서 작업할 때의 기준

1. 사용자 요청에 해당하는 실제 작업 브랜치·미커밋 변경·영역별 AGENTS.md를 먼저 확인합니다.
2. 기존 구현과 검증 증거를 읽고 필요한 수정과 관련 테스트를 실행합니다. 새 모델 학습·외부 API 사용·GPU 서비스 중단은 진행 중인 서비스와의 관계를 먼저 확인합니다.
3. 코드 구현, 테스트 통과, MR 병합, 서버 배포, 실제 사용 확인을 구분해 보고합니다. 기존 결과를 이번에 실행한 결과처럼 표현하지 않습니다.
4. Jira와 커밋·MR의 근거를 맞추고, 확인된 범위에서 문서를 갱신합니다. 다른 작업자의 수정·기존 실험 자료를 묶어 임의 커밋하지 않습니다.

이번 인계에서 수행한 작업은 읽기 전용 상태 점검과 이 문서 작성입니다. 서비스 코드 수정·테스트·서버 접속·배포는 아직 수행하지 않았습니다.

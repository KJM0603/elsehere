# 이정훈 담당 업무와 프로젝트 현황

2026-11-06, Asia/Seoul 기준으로 GitLab 저장소와 Jira를 대조한 업무 인계 문서입니다. 프로젝트의 서비스명은 **elsehere**이며, 영어 초보자가 Unity WebGL 마을에서 NPC와 대화하며 여행·생활 영어를 연습하는 서비스입니다.

이정훈 님의 핵심 역할은 **STT·무례 판정 모델의 직접 개발과 평가, AI 워커 구현·연동, 음성 대화의 품질·속도 개선**입니다. 실제 커밋에는 Unity 대화·음성 UI, 백엔드 대화 처리, GPU 서비스 운영까지 연결해서 해결한 이력도 있습니다. 프로젝트 전체를 혼자 구현한 것으로 해석하지 않으며, 아래 개인 기여는 Jira 담당자와 Git 작성자 이력을 대조한 범위입니다.

## 근거와 읽는 순서

- [dev 반영 지연 진단과 조치](ci-latency-2026-11-06.md): 실제 대기 기록, Docker 복구, 새 Linux Runner와 CI 로그 개선.
- [오늘의 작업 인계](today-handoff.md): Claude 작업 체크아웃과 진행 중인 병합을 확인한 인계 출발점.
- [담당 이슈 전체 목록](issues-2026-11-06.md): 129건의 제목·상태·관련 커밋·MR 링크.
- [Jira 조회 자료](jira-2026-11-06.json): 현재 담당자 기준 100건 + 29건, 마지막 페이지까지 확인한 자료.
- [Git 조회 자료](git-2026-11-06.json): 작성자 이메일이 일치하는 비병합 커밋 251개, 고정한 main/dev 포함 여부, dev 병합 메시지의 MR 링크.
- [웹 검색 연결 상태](web-search-connection.md): 새 Atlassian 연결에서 실제 검색까지 확인한 결과.

Jira 로그인 계정은 이정훈이며, Git의 `KJM0603`·`이정훈` 작성자와 같은 이메일을 사용합니다. GitLab 웹 계정의 사용자명 자체는 확인하지 않았습니다. Jira는 **현재 담당자**로 검색했으므로 과거 담당자였지만 다른 사람에게 넘어간 이슈는 누락될 수 있습니다. Git 자료는 로컬에 존재하는 참조 기준이며, `main`·`dev`의 SHA는 원격 `git ls-remote`와 직접 대조했습니다. 나머지 작업 브랜치의 현재 원격 상태는 개별 확인하지 않았습니다.

## 지금까지 진행한 업무

| 시기 | 개인 업무 | 대표 근거 |
| --- | --- | --- |
| 10/12~10/16 | 소형 회화 코치·음성 인식·전체 대화 평가 도구, 텍스트 AI 튜터, 3D 카페·Maple Town 프로토타입, 대화 재현 테스트, 녹음 수집·Kokoro 연결, 무례 기준·평가셋, NPC 기억 카드, 장소 데이터화 | Jira [81](https://ssafy.atlassian.net/browse/S15P31A305-81)·[84](https://ssafy.atlassian.net/browse/S15P31A305-84)·[86](https://ssafy.atlassian.net/browse/S15P31A305-86)·[89](https://ssafy.atlassian.net/browse/S15P31A305-89)·[92](https://ssafy.atlassian.net/browse/S15P31A305-92), 프로토타입 커밋 `d914320a`·`be80a921`·`449ac73a`·`c464b012` |
| 10/19~10/23 | Whisper small/turbo LoRA 학습·비교와 데이터 해시, 언어·프롬프트 조건별 STT 평가, KcELECTRA 확신 구간만 직접 처리하는 판정 구조, 녹음 키트·블라인드 라벨링, GMS 구성·지연·비용 비교 | Jira [215](https://ssafy.atlassian.net/browse/S15P31A305-215)·[216](https://ssafy.atlassian.net/browse/S15P31A305-216)·[223](https://ssafy.atlassian.net/browse/S15P31A305-223)·[227](https://ssafy.atlassian.net/browse/S15P31A305-227)·[230](https://ssafy.atlassian.net/browse/S15P31A305-230)·[231](https://ssafy.atlassian.net/browse/S15P31A305-231), 현재 폴더의 `docs/ai-plan/README.md`·`prototype/stt_finetune`·`prototype/guard_clf` |
| 10/22~10/23 | 프로토타입 AI 코드를 dev 서비스 워커로 이식. 요청 계약·오류·시간 상한, 추천 단어·뜻·난이도, 피드백 모듈 연결, 독립 `/v1/guard`, STT 공급자 대체, 코드 리뷰와 후속 수정 | Jira [221](https://ssafy.atlassian.net/browse/S15P31A305-221)·[222](https://ssafy.atlassian.net/browse/S15P31A305-222)·[228](https://ssafy.atlassian.net/browse/S15P31A305-228)·[229](https://ssafy.atlassian.net/browse/S15P31A305-229)·[250](https://ssafy.atlassian.net/browse/S15P31A305-250)·[254](https://ssafy.atlassian.net/browse/S15P31A305-254), dev 커밋 `ab07baf6`·`d79a02fd`·`c918be55` |
| 10/28~10/30 | 자체 학습 GPU STT 우선 호출·장애 시 공급자 전환, 무례 판정의 백엔드 연결, 학습 데이터 선택 동의·녹음 저장, Qwen LoRA 학습·평가 도구와 GPU 우선 무례 판정, TTS 이미지·읽기 전 정리·발음 사전·GPU 합성 | Jira [319](https://ssafy.atlassian.net/browse/S15P31A305-319)·[324](https://ssafy.atlassian.net/browse/S15P31A305-324)·[331](https://ssafy.atlassian.net/browse/S15P31A305-331)·[334](https://ssafy.atlassian.net/browse/S15P31A305-334)·[343](https://ssafy.atlassian.net/browse/S15P31A305-343)·[348](https://ssafy.atlassian.net/browse/S15P31A305-348)·[349](https://ssafy.atlassian.net/browse/S15P31A305-349)·[371](https://ssafy.atlassian.net/browse/S15P31A305-371) |
| 10/29~11/04 | Unity 이동·감도·힌트·대사 줄바꿈, 녹음 시작/끝내기·음성 감지·마이크 예열, 자막 기본 끔·다시 듣기, 경찰서·교통 충돌·실내 조명, 테스트 정리. 백엔드 중복 턴 요청과 호텔 예약자 이름 판정 수정 | Jira [344](https://ssafy.atlassian.net/browse/S15P31A305-344)·[373](https://ssafy.atlassian.net/browse/S15P31A305-373)·[428](https://ssafy.atlassian.net/browse/S15P31A305-428)·[467](https://ssafy.atlassian.net/browse/S15P31A305-467)·[488](https://ssafy.atlassian.net/browse/S15P31A305-488)·[489](https://ssafy.atlassian.net/browse/S15P31A305-489)·[564](https://ssafy.atlassian.net/browse/S15P31A305-564)·[591](https://ssafy.atlassian.net/browse/S15P31A305-591) |
| 10/31~11/06 | 추천 단어를 대답에서 분리, NPC별 목소리·입모양, TTS 동시 처리·동시 예열, STT 요청 묶기·GPU 메모리 할당기, NPC 응답 모델 변경·마을 안내·사적 대화 기준, 운영 GPU 터널·Jupyter 재시작 자동 복구, STT 프롬프트 오인식 수정 | Jira [396](https://ssafy.atlassian.net/browse/S15P31A305-396)·[486](https://ssafy.atlassian.net/browse/S15P31A305-486)·[508](https://ssafy.atlassian.net/browse/S15P31A305-508)·[513](https://ssafy.atlassian.net/browse/S15P31A305-513)·[540](https://ssafy.atlassian.net/browse/S15P31A305-540)·[601](https://ssafy.atlassian.net/browse/S15P31A305-601)·[607](https://ssafy.atlassian.net/browse/S15P31A305-607)·[617](https://ssafy.atlassian.net/browse/S15P31A305-617)·[639](https://ssafy.atlassian.net/browse/S15P31A305-639) |

## 모델 실험에서 서비스 구현으로 이어진 흐름

- **STT(음성을 글자로 바꾸기):** Whisper small·turbo LoRA 학습과 WER(단어 오류율) 비교 → CPU/GPU 지연·메뉴·수량·부정어 보존 평가 → 자체 GPU 모델 우선, GMS·Groq 대체 → 동시 요청 묶기와 프롬프트 오인식 개선.
- **무례 판정:** 기준·평가셋과 사람 라벨링 → KcELECTRA 확신 구간 + LLM → Qwen LoRA 학습·평가 도구와 GPU 우선 판정 → 재촉·부르기·사적 질문·오타 오탐 보정 → 여러 줄 대화를 받는 재학습 도구. 초기 모델과 최종 서비스 판정기를 같은 모델로 설명하면 안 됩니다.
- **TTS(글자를 음성으로 바꾸기):** 공개 Kokoro 모델 연결·이미지 포함 → 숫자·가격·한글을 읽기 전에 정리하고 발음 사전 적용 → GPU 합성·동시 처리·동시 예열 → NPC별 목소리와 입모양. Kokoro 자체를 직접 학습한 성과로 적지 않습니다.
- **대화 지연:** 느린 모델 호출·첫 글자에 대응 → 추천 단어를 별도 요청으로 분리 → GPU 합성·STT 동시 처리 → 의도 판정 GPU 이전과 Unity까지의 스트리밍은 별도 작업 브랜치에서 진행한 코드가 확인됩니다.

기존 10/20~10/22 AI 계획은 그때의 목표·실험 설계를 담은 역사 자료입니다. 그 일정표만으로 현재 미완료 업무를 판정하지 않고, 이 문서와 최신 Jira·실제 코드로 재확인합니다. NPC·피드백·기억은 팀원이 함께 개발한 영역이므로 개인 기여는 커밋에 확인되는 워커 이식·연동·수정 범위로 표현합니다.

## 확인 가능한 성능 개선 기록

아래 값은 **기존 문서에 기록된 과거 실측**입니다. 이번 작업에서 모델을 다시 실행하거나 운영 성능을 재측정한 값은 아닙니다.

| 작업 | 기존 기록 | 해석과 조건 |
| --- | --- | --- |
| GPU TTS 이전 | CPU 대사 한 개 약 2~3초, GPU 약 0.4~0.6초 | `ai/gpu_tts/README.md`, S15P31A305-370. CPU와 GPU 조건이 다르며 서비스 전체 응답시간 수치가 아님 |
| 동시 TTS | 15요청 약 6초 → 약 2~2.6초, 60요청 약 4.4~6.1초 | S15P31A305-486. 공용 5번 GPU 상태에 따라 변동. [MR !318](https://lab.ssafy.com/s15-final/S15P31A305/-/merge_requests/318) dev 병합 메시지 확인 |
| STT 요청 묶기 | 40건 섞음 요청: 이전 방식 + 캐시 할당기 약 22초 → 묶음 약 3.5초 | `ai/gpu_stt/README.md`, S15P31A305-513. 임시 서버에서 동시 요청 비교. 개발 대본 WER 7.9%→8.1%, 게임 낭독 8.4%→9.1%로 정확도 변화도 함께 기록해야 함. [MR !344](https://lab.ssafy.com/s15-final/S15P31A305/-/merge_requests/344) |

자료 원본: 고정한 dev [`ai/gpu_stt/README.md`](https://lab.ssafy.com/s15-final/S15P31A305/-/blob/a01182ef5b8535e462d7fdfbcee3954da4e1bb8e/ai/gpu_stt/README.md), [`ai/gpu_tts/README.md`](https://lab.ssafy.com/s15-final/S15P31A305/-/blob/a01182ef5b8535e462d7fdfbcee3954da4e1bb8e/ai/gpu_tts/README.md). 최종 테스트셋, 개발셋, 1인 낭독 실험을 서로 섞어 단일 성능으로 표현하지 않습니다.

## 현재 상태와 남은 확인

Jira 현재 담당 이슈는 **129건: 완료 79, 진행 중 45, 해야 할 일 5**입니다. 상위 스토리와 개별 작업을 함께 센 수이므로 129개의 독립 기능을 뜻하지 않습니다.

관련 Git 비병합 커밋은 **251개**이며, 그중 고정한 dev에 133개, main에 121개가 포함됩니다. main·dev에 포함되지 않은 118개에는 초기 프로토타입과 같은 변경을 다른 SHA로 옮긴 이력도 있어, 이를 미완료 작업 118개로 해석하지 않습니다. 이슈 제목·커밋의 키를 정확히 연결하면 담당 이슈 74건에 dev 포함 커밋이 있고, 이 가운데 Jira에서 아직 완료가 아닌 이슈가 26건입니다. 해당 사실은 상태 정리 후보이며 완료 판정은 아닙니다.

| 최근 업무 | 확인한 코드 상태 | 추가로 확인할 사항 |
| --- | --- | --- |
| STT both→bus 오인식 수정, -639 | 오늘 커밋 `42bd616b`, dev [MR !475](https://lab.ssafy.com/s15-final/S15P31A305/-/merge_requests/475) 병합. Jira는 진행 중 | 배포 버전·운영 빨래방 재검증과 Jira 완료 기준 |
| GPU 자동 복구, -607 | dev [MR !440](https://lab.ssafy.com/s15-final/S15P31A305/-/merge_requests/440), `97a309f4` 포함 | 이번 조사에서는 GPU 서버 설치 상태·재시작 복구를 실행하지 않음 |
| 무례 판정 재학습, -609 | 여러 줄 history 입력을 받는 학습·평가 도구 dev [MR !445](https://lab.ssafy.com/s15-final/S15P31A305/-/merge_requests/445) 반영 | 도구 반영과 새 모델 학습·평가·서비스 교체 완료를 구분 |
| 사적 질문·오타 오탐, -604 / 사적 대화 기준, -613 / 마을 길 안내, -617 | 해당 개인 커밋이 dev에 포함됨 | 실제 대화 회귀·배포 확인 및 이슈 완료 기준 |
| 경찰관의 문맥 신고·출동 결과, -618 | 작업 브랜치 커밋 `c96e2bba`·`66db1851` 등 확인. 고정한 dev/main에는 포함되지 않음 | 현재 MR·전체 테스트·통합 및 배포 상태 |
| GPU 의도 판정, -621 | 작업 브랜치 `0d2a0104`·`2ab6d7ba` 확인. dev/main 미포함 | 후보 성능·동시 지연·채택 여부·MR 상태 |
| Unity까지 글자·조각 음성 스트리밍, -632 | 작업 브랜치 백엔드 `72915a28`, Unity `f77a4b11` 등 확인. dev/main 미포함 | 재연결·중복 저장·조각 순서·첫 글자/음성 실측·통합 |
| 칭찬 +7·좋은 대화 +3, -635 | 작업 브랜치 워커 `958f8eff`·백엔드 `a5172756` 확인. dev/main 미포함 | 기억 저장 트랜잭션·호감 반영·통합·실제 대화 확인 |
| 표현력 있는 TTS 비교, -619 | Jira 진행 중, 같은 키의 개인 커밋은 조회 자료에서 확인되지 않음 | 샘플·비교표·선정 결과 확인. 기록이 없다고 작업을 하지 않았다는 뜻은 아님 |

해야 할 일 5건은 -142(사용량·비용 기록), -143(연동 요구사항), -144(내부 계약), -147(백엔드 호출 연동), -148(통합 테스트)입니다. 이후의 구현과 범위가 겹칠 수 있으므로 새로 개발하기 전에 후속 이슈·담당자·완료 기준을 대조해야 합니다. 이번 조사에서 Jira 상태를 임의로 변경하지 않았습니다.

## 이 폴더와 최신 프로젝트의 차이

| 구분 | 확인한 값 |
| --- | --- |
| 이 폴더의 작업 브랜치 | `prototype/S15P31A305-55-leejunghoon` |
| 이 폴더 HEAD | `f7b12da587601b8551d19b9ff685036565371cc8` (10/23) |
| 원격 dev와 일치한 기준 SHA | `a01182ef5b8535e462d7fdfbcee3954da4e1bb8e` (11/06 09:20:56 +09:00) |
| 원격 main과 일치한 기준 SHA | `01bb09ac5498ca5172c93f6a03e2210485d0f5f5` (11/04) |

현재 폴더의 `frontend/`·`backend/`·`infra/`가 초기 구조인 것은 이 체크아웃의 상태입니다. 최신 dev에는 UnityClient, Spring Boot 백엔드, AI 워커, GPU STT/TTS·판정 서비스 코드와 CI/CD·운영 문서가 있습니다. 최신 구조는 [고정 dev README](https://lab.ssafy.com/s15-final/S15P31A305/-/blob/a01182ef5b8535e462d7fdfbcee3954da4e1bb8e/README.md)를 참고합니다. 현재 README의 초기 설정 설명을 원격 프로젝트 전체의 현재 상태로 해석하지 않습니다.

기존 미커밋 코드·평가 결과·발표 자료는 보존했고, 이번 반영은 업무 현황 문서와 조회 자료 및 README 연결입니다. 코드 전체를 최신 dev로 바꾸는 작업은 수행하지 않았습니다. 이후 구현은 기존 변경사항과 작업 브랜치를 확인한 뒤 최신 코드가 있는 체크아웃에서 이어가야 합니다.

## 이번 확인의 범위

- 실행한 확인: Jira 인증 계정 대조, 현재 담당 이슈 전체 2페이지, 새 Atlassian 의미 검색 성공, -639 재조회, 원격 main/dev SHA 조회, 고정 SHA의 커밋 포함 여부·문서·dev 병합 메시지 대조, 생성 문서와 조회 자료의 건수·링크·형식 확인.
- GitLab MR 링크는 저장소 병합 메시지에서 추출했습니다. GitLab 웹/API의 실시간 MR 상세·승인·파이프라인 상태는 조회하지 못했습니다. 로컬 다른 작업 브랜치의 코드 존재는 확인했지만 원격 MR 상태로 바꿔 말하지 않습니다.
- 애플리케이션 테스트, 모델 학습·추론, GPU 서버 접속, 배포·재시작, 운영·실기기 검증은 이번 문서 반영에서 수행하지 않았습니다. 기존 테스트 수나 문서 속 실측을 이번 검증 결과로 주장하지 않습니다.
- 자료에는 토큰·비밀 환경변수·실제 대화·녹음 원문을 복사하지 않았습니다. 현재 담당자·작성자 이력만으로 다른 팀원의 기여를 이정훈 님의 성과로 합치지 않습니다.

갱신할 때는 Jira 같은 JQL의 마지막 페이지까지 조회하고, main/dev SHA를 먼저 고정한 뒤 그 SHA의 조상 집합으로 커밋 포함 여부를 다시 계산합니다. 이슈 키가 없는 커밋이나 초기 -55 아래 묶인 작업은 제목·설명과 실제 코드를 따로 대조합니다.

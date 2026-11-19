# dev 반영 지연 진단과 조치 — 2026-11-06

이 문서는 이정훈 담당 작업 인계를 위한 조사 기록입니다. 조회 시점 이후 파이프라인·Runner 상태는 달라질 수 있습니다.

## 실제 기록으로 확인한 원인

| 근거 | 확인 결과 | 해석 |
| --- | --- | --- |
| dev 하위 파이프라인 272311, Unity 작업 846532 | 실행 시작 없이 대기 9735초 뒤 stuck_or_timeout_failure | Unity 테스트 자체의 실행 시간 초과가 아니라 Runner 대기 실패 |
| 오늘 dev 하위 273289, Unity 작업 852452 | 대기 2114초 뒤 실행 | 약 35분의 Runner 대기가 포함됨 |
| 오늘 dev 하위 273389, Unity 작업 852937 | 대기 1204초 뒤 실행 | 약 20분의 Runner 대기가 포함됨 |
| 272311, 앱 실행 검사 846535 | Docker dind 이미지 pull 출력 이후 900초 제한으로 종료 | 실제 앱 테스트 전 실행 환경 준비에서 멈춘 사례 |
| 272311, 관측 검사 846528 | Prometheus 검증 성공 이후 600초 제한으로 종료 | 이 기록만으로 어떤 후속 Docker 명령이 멈췄는지는 확정하지 않음 |
| 오늘 273289·273389의 앱 실행·관측 검사 | 정상 성공 | 어제의 실패를 오늘도 계속 실패 중이라고 표현하지 않음 |
| 기존 Linux Runner #2271 | 조회 당시 offline | 이 PC에는 해당 Runner 컨테이너가 없으므로 이 PC의 장애로 단정하지 않음 |

대표 링크: [어제 Unity 대기 실패](https://lab.ssafy.com/s15-final/S15P31A305/-/jobs/846532), [오늘 Unity 대기](https://lab.ssafy.com/s15-final/S15P31A305/-/jobs/852452), [앱 검사 이미지 수신 정체](https://lab.ssafy.com/s15-final/S15P31A305/-/jobs/846535).

개발 서버는 기존 SSH 키로 읽기 전용 진단했습니다. 조회 당시 CPU 4개에 load average 약 8.9였고 CI 작업 컨테이너 둘이 CPU를 사용하고 있었습니다. 가용 메모리는 약 8GB, 디스크 여유는 약 200GB였으며 개발·운영 앱 컨테이너는 healthy였습니다. 단일 시점 관측이므로 상시 과부하로 일반화하지 않습니다.

## 적용한 로컬 환경 복구

Docker Desktop 시작이 다음 임시 소켓 접근 오류 때문에 실패했습니다.

- `AppData/Local/Docker/run/dockerInference`
- `AppData/Local/docker-secrets-engine/engine.sock`

초기화에 실패한 이번 실행의 Docker 프로세스만 중지하고, 경로를 확인한 뒤 임시 폴더를 같은 상위 폴더에 백업했습니다. 두 번째 폴더는 0바이트 `engine.sock` 하나만 있는 것을 확인했습니다. Docker 이미지·볼륨·WSL 디스크는 삭제하거나 초기화하지 않았습니다. 복구 뒤 Docker Engine 29.6.2의 정상 응답을 확인했습니다. 이 조치는 향후 같은 Windows 소켓 문제가 다시 발생하지 않는다는 보장은 아닙니다. 관련 원인·우회 방법은 [Docker 이슈 #554](https://github.com/docker/desktop-feedback/issues/554)에도 보고되어 있습니다.

## 추가한 실행 자리

사용자의 별도 승인과 등록 권한으로 새 프로젝트 전용 Linux Runner를 추가했습니다.

| 항목 | 적용 값 |
| --- | --- |
| GitLab Runner | #2304, `a305-junghoon-linux-ci` |
| 관리 컨테이너 | `a305-junghoon-linux-runner`, 공식 `gitlab/gitlab-runner:alpine-v18.11.4` |
| 범위 | S15P31A305 프로젝트 잠금, 태그 없는 작업 거절 |
| 태그 | `a305-linux-ci`, `a305-linux-light` — EC2 전용 태그 없음 |
| 동시 작업 | concurrent=1, limit=1 |
| 작업 상한 | CPU 2개·메모리 3GiB, 서비스 CPU 1개·메모리 2GiB |
| 관리 컨테이너 상한 | CPU 0.25개·메모리 256MiB, 로그 파일 크기·개수 제한 |
| 인증 | 전용 Docker 설정 볼륨, 토큰을 저장소·출력에 기록하지 않음 |

관리 컨테이너의 호스트 Docker 소켓 접근은 기존 Oracle 등 다른 로컬 Docker 자원까지 제어할 수 있음을 설명한 뒤 사용자가 명시적으로 승인했습니다. 일반 검사 컨테이너에는 해당 소켓이나 Windows 사용자 폴더를 넘기지 않습니다. rootless dind 서비스는 저장소 예제의 허용 목록과 자원 제한을 유지했습니다.

온라인 표시뿐 아니라 [실제 AI 검사 853284](https://lab.ssafy.com/s15-final/S15P31A305/-/jobs/853284)의 성공을 확인했습니다. 기존 대기 약 562초 뒤 새 Runner에 배정되었고, 첫 이미지 수신·소스 수신·검사까지 188.46초에 성공했습니다. 이어서 [AI 검사 853567](https://lab.ssafy.com/s15-final/S15P31A305/-/jobs/853567)도 46.65초에 성공했습니다. 동일 부하의 전후 비교는 아니므로 전체 배포 시간을 얼마나 줄였는지는 아직 수치로 주장하지 않습니다.

## 코드 개선

[Jira S15P31A305-642](https://ssafy.atlassian.net/browse/S15P31A305-642), [MR !477](https://lab.ssafy.com/s15-final/S15P31A305/-/merge_requests/477), 커밋 `24272d7d`·`56dc4529`입니다.

- Unity 실행 중 기본 30초마다 EditMode·PlayMode·WebGL 단계와 경과시간을 출력합니다.
- 검사 종료 전에도 상세 로그를 `dist/unity-ci/`로 복사하여 시간 초과·정체 진단 자료를 남깁니다.
- 기존 종료 코드·실패 판정·검사 범위는 유지합니다.
- 실패한 백엔드 검사도 Gradle 의존성·Wrapper 캐시를 저장하도록 `cache.when=always`를 추가했습니다. 테스트 보고서·JAR는 캐시가 아니라 기존 산출물로 관리하며 실패한 테스트를 성공으로 바꾸지 않습니다. 설정·운영 문서는 TDD 제외 대상으로 YAML과 회귀 검사를 수행했습니다.
- 가짜 Editor로 새 테스트가 실행 중 로그 미보존 때문에 실패하는 것을 확인한 뒤 수정 후 통과했습니다. 기존 크래시·자식 프로세스 처리 테스트도 통과했습니다.
- 로컬 인프라 회귀 147개, CI와 같은 Python 3.13의 Runner 회귀 14개, Ruff 검사·포맷, diff 검사를 통과했습니다. 처음 Python 3.12로 실행한 Runner 검사는 3.13 이상 API 차이로 실패했고, 올바른 버전에서 재검증했습니다.

MR은 리뷰 가능한 상태이며 최초 커밋의 [GitLab 파이프라인 273626](https://lab.ssafy.com/s15-final/S15P31A305/-/pipelines/273626)은 필수 CI가 모두 성공했습니다. 캐시 개선까지 추가한 최종 커밋의 [파이프라인 273735](https://lab.ssafy.com/s15-final/S15P31A305/-/pipelines/273735)은 확인 중입니다. 이 코드가 dev에 병합·배포되었다고 기록하지 않습니다. 실제 Unity 전체·WebGL 검사는 이번 로컬 가짜 프로세스 회귀 검증과 별개입니다.

새 Runner의 첫 Docker 기반 백엔드 검사 [853957](https://lab.ssafy.com/s15-final/S15P31A305/-/jobs/853957)은 실제 테스트 DB·컴파일·코드 검사·JAR 생성 후 997개 테스트를 실행했습니다. MR !465의 테스트 8개(EntitySchemaTest·FirstDayTurnTest·TownStoryTurnTest)가 실패해 356.46초에 실패로 끝났습니다. 실행 대기·Runner 준비 실패와 구분되는 테스트 실패이며, 해당 기능 코드와 테스트의 원인 수정은 별도 확인이 필요합니다.

## 남은 확인

1. MR !477 최종 커밋 CI와 작성자 외 리뷰·dev 병합.
2. 새 Runner가 여러 종류의 작업을 처리할 때 CPU·메모리와 Docker dind 네트워크가 안정적인지 확인.
3. Unity Runner 대기시간을 계속 구분하고, 중간 후보별 중복 검사 정책을 바꿀 경우 최종 후보의 필수 검사와 통합 검증을 유지하는 방안 합의.
4. 코드 구현·병합·배포·실사용 검증을 구분해 완료 상태 관리.

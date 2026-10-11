# 통합 언어학습 프로토타입

이번 프로토타입은 사용자 지정 `prototype/S15P31A305-40-unity-language-prototype`
브랜치에서 작업한다. 커밋 유형/영역/실제 이슈 키 형식은 기존 협업 규칙을 따른다.

## 범위와 실행 방식

Unity 6000.5.8f1 / C# / PC WebGL 기반이다. 교차로 중심의 작은 거리에서 Cafe,
Restaurant, Airport에 진입해 역할 대화를 수행하고 Home에서 세션 리포트를 확인한다.
Home와 Cafe는 같은 북서쪽 블록에 나란히 있고, Cafe는 유리 정면 너머로 실내가
보인다. 가운데 출입구로 들어가면 직원·카운터·테이블을 보는 실내 시점이 된다.
거리에서 Alex가 플레이어 가까이 지나가면 카페 길을 묻기 위한 초대가 나타난다.
이제 근접 시 곧바로 대화를 시작하지 않고 이름과 이유를 보여주는 요청을 띄워
수락·거절을 선택하게 한다. 거절 후 5분, 대화 종료 후 10분의 재요청 대기시간을
적용하고 NPC가 다시 멀어졌다가 접근해야 재초대한다. 장소 목록에서 요청을
끌 수 있으며 선택은 브라우저에 저장된다.
Bank와 Hospital은 확장 예정 공간으로 표시한다. 계정·멀티플레이·꾸미기는 제외한다.

키 없이 동작하는 규칙 기반 대화/추천을 기본으로 제공한다. 실제 음성 인식은
로컬 faster-whisper 다국어 모델로 연결하고, 양방향 번역은 로컬 NLLB 모델을 사용한다.
선택적으로 로컬 API 서버의
OpenAI-compatible chat completion 제공자로 응답과 추천을 생성한다.
Mock STT는 샘플 발화를 부분적으로 재생하는 테스트 입력이며 마이크 인식이 아니다.

## 선택 근거

- Unity는 기존 기획 및 설치 환경을 따른다. 기본 렌더러와 기본 도형을 사용해
  외부 에셋/렌더링 패키지 없이 작은 실행본을 만든다.
- Python 표준 라이브러리 HTTP 서버는 프로토타입 API와 WebGL 파일을 같은 origin에서
  제공한다. 대안인 FastAPI는 요청 검증/배포 기능이 필요할 때 도입한다.
- 단일 언어로 고정되는 브라우저 SpeechRecognition 대신 로컬 faster-whisper
  `large-v3-turbo`를 쓴다. 한국어·영어를 같은 녹음에서 인식할 수 있지만, 1.5초
  청크마다 누적 음성을 재전사하므로 단어 단위 스트리밍은 아니다.
- 번역은 로컬 NLLB-200 distilled 600M을 우선하고, 실패 시 지원하는 데스크톱
  Chrome의 Translator API를 사용한다. Argos와 OPUS-MT도 비교했지만 주문
  문장의 오역이 잦아 채택하지 않았다. NLLB 역시 학습용 정답으로 간주하지 않는다.
  NLLB 모델 라이선스는 CC BY-NC 4.0으로 비상업 프로토타입 한정이다.
- 외부 LLM은 서버 환경변수로만 설정한다. Unity 빌드에 키를 넣지 않는다.
- 추천/대화/리포트 경계를 분리하고 실제 제공자 실패 시 안내 후 로컬 규칙 응답을 사용한다.

## 완료 기준

- WASD 이동, 마우스 시점, V 카메라 전환, E 상호작용
- 대화 시 1인칭 및 이동 잠금, 종료 시 이전 카메라 복원
- 교차로·횡단보도·보도·버스 정류장·주변 건물과 카페 유리 정면/실내 구성
- 대화 중 상대를 가운데 보여주는 카메라와 장면을 덜 가리는 하단 UI
- 대화 중 NPC 원문은 그대로 보여주고, 한국어 문장 번역은 사용자가 힌트로
  요청한 경우에만 표시한다. 단어별 뜻은 마우스 올림·키보드 포커스로 본다.
- 프로토타입의 NPC 문장 번역은 브라우저 기준 일일 무료 한도에서 성공한
  요청만 차감한다. 실패·오래된 대사 응답은 차감하지 않는다.
- Space 토글 발화, 부분 전사별 추천, 최종 전사만 대화에 제출
- NPC/처리 중 입력 잠금 및 오류/취소 후 복구
- Cafe 주문 상태 유지, Restaurant 주문 및 Airport 체크인
- 이동 중인 Alex가 근접 시 먼저 길을 묻고, 길 안내 후 완료·리포트 생성
- Alex의 선제 대화 요청은 수락 후에만 시작하고 거절·쿨다운·요청 끄기를 지원
- Beginner/Intermediate/Advanced/Immersion 힌트 차등 제공
- 종료 후 대화 기록·목표 상태·표현·지연시간을 포함한 리포트 저장/조회
- 실제 AI 미연결 상태와 Mock/텍스트/음성 입력 방식을 UI와 리포트에서 구분

## 검증 원칙

Mock 응답 시간은 실제 AI 성능으로 보고하지 않는다. 음성이 없으면 발음 점수를
만들지 않는다. 공급자 usage가 없으면 토큰/비용을 추정한 사실처럼 표시하지 않는다.
실행 방법 및 실제 검증 결과는 아래에 기록한다.

## 실행

필수 환경은 Unity **6000.5.8f1 + WebGL Build Support**, Python **3.10 이상**이다.
텍스트/개발용 샘플 입력만 사용하면 Python 외부 패키지는 필요하지 않다. 실제 음성·번역에는
Python 가상환경과 모델 파일 다운로드가 필요하며, 설치 스크립트가 준비한다.

저장소 루트 PowerShell에서:

```powershell
# 핵심 시나리오/상태 검사
.\infra\scripts\build-prototype.ps1 -TestOnly
python -m unittest backend.test_server -v
node --test frontend/tests/browser-bridge.test.cjs

# WebGL 생성 (첫 빌드는 수 분 소요)
.\infra\scripts\build-prototype.ps1

# 실제 마이크와 오프라인 양방향 번역에 필요한 모델 준비 (첫 실행 시 다운로드)
.\infra\scripts\setup-stt.ps1

# 같은 origin에서 WebGL + API 실행
.\infra\scripts\serve-prototype.ps1
```

브라우저에서 `http://127.0.0.1:8765`를 연다. 실행본은
`frontend/unity/Builds/WebGL`에 생성되며 Git에서 제외된다.
다른 Unity 설치 위치는 `-UnityPath`로 지정한다. 서버는 Ctrl+C로 종료한다.
Unity Hub에서는 `frontend/unity`를 열고 `Assets/Scenes/Town.unity`를 실행한다.
Editor에는 간단한 영어 디버그 UI가 제공되며 한국어 웹 UI와 마이크는 WebGL에서 확인한다.
브라우저 로직 자동 검사는 Node.js 20 이상을 사용한다.

### AI 연결 (선택)

`LLM_MODEL`이 없으면 API 서버는 명시적인 로컬 fallback을 반환한다.
`LLM_API_BASE`, `LLM_MODEL`, 필요 시 `LLM_API_KEY`를 서버 실행 터미널의 환경변수로
설정한 뒤 시작 화면의 **설정된 AI 서버 연결**을 켠다. `.env.example`은 변수 안내이며
서버가 `.env`를 자동으로 읽지는 않는다. 제공자는 OpenAI-compatible
`/chat/completions`와 `response_format: json_object`를 지원해야 한다.

마이크 모드는 브라우저 MediaRecorder 지원과 사용자의 마이크 동의가 필요하다.
미지원·권한 거절 시 텍스트 또는 개발용 샘플 입력으로 계속 진행할 수 있다. 시작 화면의
AI 체크박스와 마이크 입력은 별개이므로 로컬 NPC와 실제 음성 인식을 함께 사용할 수 있다.
Space를 눌러 녹음을 시작/종료한다. 한국어·영어를 수동으로 전환하지 않는다.
발화 중 전사와 반대 언어 번역이 나타나며, 한국어 발화는 영어로 번역되어 NPC에
전달된다. 혼합 발화의 번역 방향은 한글 포함 여부를 기준으로 정한다.

## 수동 검증 흐름

1. Cafe 이동 → E 대화 → NPC 종료 후 `I'd like a latte` 제출.
2. `Hot, please` → `For here` → `Yes` → `Card, please`로 주문을 완료한다.
3. 중간 발화는 제출 전 이력/주문을 바꾸지 않으며, 처리·NPC 발화 중 입력이 잠기는지 확인한다.
4. 리포트에 미션 완료, 실제 사용자 turn 수, 입력 방식, 사용 표현과 대화 이력이 표시되는지 확인한다.
5. 새로고침 → 학습 기록에서 같은 리포트가 유지되는지 확인한다.
6. Restaurant: `Vegetarian pasta and water` → `Yes` → `Cash`.
7. Airport: `London, one bag, window seat` → `Yes` → `B12`.
8. 대화 중 종료는 미완료 리포트, Immersion은 힌트 없는 화면이어야 한다.
9. API 설정 없이 연결을 켜면 fallback 안내 후 대화가 이어져야 한다.
10. 거리에서 Alex에게 다가가면 E 없이 초대가 뜬다. 거절하면 대화가 시작되지
    않고, 수락한 뒤 `The cafe is across the square on your left.`로 응답하면
    길 안내 리포트가 생성돼야 한다.
11. 장소 목록에서 길거리 대화 요청을 끄고 새로고침해도 해제 상태가 유지되는지 확인한다.
12. 북서쪽 Cafe 외관에서 창 너머 실내를 확인하고, 가운데 문으로 들어가서만
    `E · 대화 시작`이 나타나는지 확인한다. 대화 중 상대가 화면 중앙에 있고
    종료하면 이전 3인칭/1인칭 시점으로 돌아오는지 확인한다.

## 2026-10-07 검증 결과

- Unity 시나리오/상태 검사: `PROTOTYPE_TESTS_OK checks=79`
- Python API 검사: 16개 통과
- 브라우저 연결 검사: 9개 통과
- Unity WebGL 빌드: `PROTOTYPE_BUILD_OK bytes=18266859` (약 17.4 MiB)
- 로컬 합성 음성 5.06초의 혼합 발화를 `라테 한 잔 주세요. I would like a latte, please.`로
  전사하고 영어로 번역하는 API 연계 검증을 통과했다. 사람 마이크 검증은 별개다.
- PC 브라우저에서 Cafe, Restaurant, Airport 완료 흐름과 새로고침 후 리포트 복원을 확인했다.
- 실제 사람 목소리·마이크 인식 정확도, 외부 LLM 응답 품질·비용, 모바일 성능은 아직 측정하지 않았다.

## 2026-10-11 길거리 NPC 이벤트 검증

- Unity 시나리오·근접 거리 검사: `PROTOTYPE_TESTS_OK checks=94`
- Python API 검사: 17개 통과, 브라우저 연결 검사: 10개 통과
- Unity WebGL 빌드: `PROTOTYPE_BUILD_OK bytes=18273404`
- 로컬 브라우저에서 Alex가 E 입력 없이 먼저 말을 걸고, 텍스트 길 안내 후 완료
  리포트가 생성됨을 확인했다. 마이크 기본 입력이 선택되는 것도 확인했다.
- 사람 목소리의 실시간 인식·번역 품질과 LLM 자유 대화는 이번 검증 범위가 아니다.

### 선제 대화 수락 흐름 추가 검증

- Unity 시나리오·근접·빈도 정책 검사: `PROTOTYPE_TESTS_OK checks=99`
- Python API 검사: 17개 통과, 브라우저 연결 검사: 12개 통과
- Unity WebGL 빌드: `PROTOTYPE_BUILD_OK bytes=18277725`
- 로컬 브라우저에서 초대창 표시, 거절 후 3인칭 탐색 복귀, 수락 후 Alex를
  바라보는 1인칭 대화 전환을 확인했다. 요청 끄기의 새로고침 복원은 자동 검사로 확인했다.

### 세미 스타일라이즈드 맵·카페·대화 UI 검증

- Unity 시나리오/실내 판정 검사: `PROTOTYPE_TESTS_OK checks=102`
- 브라우저 연결 검사: 12개 통과
- Unity WebGL 빌드: `PROTOTYPE_BUILD_OK bytes=18308200`
- 로컬 브라우저에서 교차로와 카페 유리창 너머 가구·직원, 카페 내부 장면,
  NPC 대화의 1인칭 중심 구도, 작은 화면에서 자막·힌트·입력 영역을 확인했다.
- 실제 키보드로 외부에서 출입구까지 연속 보행하고 창 충돌을 확인하는 수동 점검은
  아직 남아 있다.

### 건물 출입 충돌 수정 검증

- 출입구까지 이어진 정면 하단 벽을 양옆으로 분리하고, 장식 문턱과 투명 문짝의
  충돌을 비활성화했다. 모든 동일 구조 건물에 적용된다.
- Unity 물리 검사에서 문 통로의 발·몸 높이 raycast, 옆 유리창의 충돌 유지,
  `CharacterController.Move`로 카페 외부에서 내부까지 보행을 확인했다:
  `PROTOTYPE_TESTS_OK checks=106`.
- WebGL 재빌드: `PROTOTYPE_BUILD_OK bytes=18308621`. 로컬 테스트 서버는
  `http://127.0.0.1:8765/`에서 HTTP 200으로 응답한다.

### NPC 번역 자막 보완 검증

- NPC 발화가 시작되면 기존 양방향 로컬 번역 API로 대사를 번역해 원문 아래에
  표시한다. 번역 지연 중 상태를 알리고, 새 대사/대화 종료 후 늦게 도착한
  번역이 화면을 덮지 않도록 한다.
- 브라우저 연결 검사 14개, 백엔드 검사 17개 통과. 실제 로컬 NLLB API에서
  카페 첫 대사의 영어→한국어 번역 응답을 확인했다. WebGL 재빌드:
  `PROTOTYPE_BUILD_OK bytes=18310044`. 번역 품질은 아직 보장하지 않는다.

### 요청형 NPC 번역 힌트

- 자동 문장 번역은 제거했다. NPC 원문에서 단어 위에 올리면 개별 뜻을
  표시하고, 문장 전체 번역은 `번역 힌트 보기`를 눌러야 나온다.
- 사용자가 일일 무료 한도 방식을 선택했다. 현재는 동일 브라우저의 로컬
  날짜·저장소에 사용량을 기록하며, 한도는 임시로 하루 5회다. 계정·서버 사용량 검증과
  유료 충전/결제는 아직 구현하지 않는다.
- 브라우저 연결 검사 19개, 백엔드 검사 17개 통과. WebGL 재빌드:
  `PROTOTYPE_BUILD_OK bytes=18316036`. 별도 로컬 테스트 주소에서 NPC 원문의
  단어 뜻 표시, 숨겨진 전체 번역, 버튼 사용 후 실제 NLLB 번역 노출을 확인했다.

## 현재 구현의 경계

- 3D는 외부 에셋 없는 세미 스타일라이즈드 절차적 모델이다. 최종 캐릭터·건물
  아트 품질은 아니며, Alex의 근접 초대 외에 거리 보행자와 매장 NPC는
  짧은 왕복 동작만 하며 생활 AI·스케줄·충돌 회피는 없다. 실내/거리 모두 하나의 작은 씬이며
  장소별 씬 스트리밍과 모바일 최적화는 아직 적용하지 않았다.
- 로컬 NPC는 지원 메뉴·슬롯의 규칙 기반 시나리오다. 제한 없는 자유 대화는 설정된
  LLM 제공자의 품질에 의존하며, 목표 달성은 로컬 상태 머신이 결정한다.
- 전사된 한국어↔영어 발화를 번역해 보여주지만, 구어체·짧은 청크에서 오역할 수 있다.
  문법 교정·발음 평가는 하지 않는다.
- 피드백은 실제 목표 상태·사용 표현을 바탕으로 하며 자동 숙련도 점수를 만들지 않는다.
- 세션 기록은 계정 동기화 없이 브라우저별 저장이다. 최대 20개/약 700KB 이내에서
  오래된 기록부터 정리한다. JSON 내려받기로 보관할 수 있다.
- 서버 API는 usage와 설정된 단가에 따른 비용을 반환하지만, 제공자별 비용 실측과
  마이크 정확도·실제 LLM 추천 품질은 별도의 사용 환경에서 확인해야 한다.

## 기술 참고

- [Unity 런타임 도형 생성 시 필요한 컴포넌트 참조](https://docs.unity3d.com/ja/6000.0/ScriptReference/GameObject.CreatePrimitive.html)
- [Unity 브라우저→C# 통신](https://docs.unity.com/en-us/engine/6000.5/manual/platform-specific/webgl/develop/interactingwithbrowserscripting/web-interacting-browser-unity-to-js)

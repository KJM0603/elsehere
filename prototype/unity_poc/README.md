# Unity WebGL 위험 확인 PoC (S15P31A305-200)

Unity 클라이언트 MVP 1주차에 WebGL 제약을 먼저 확인해, Unity(3D)와 브라우저 JS(마이크·네트워크·대화 UI)의 분담을 근거로 정하기 위한 실험이다. 본선 `frontend/UnityClient`는 건드리지 않는다. 같은 Editor 버전·설정(dev의 `frontend/UnityClient`를 복사: Unity `6000.3.26f1`, URP `17.3.0`, 새 입력 시스템만 사용, Brotli 압축)으로 만든 별도 프로젝트다.

## 확인 항목

| | 질문 | 방법 |
|---|---|---|
| A | WebGL에서 `UnityWebRequest`(`DownloadHandlerScript`)로 SSE를 받으면 글자가 오는 대로 들어오는가 | 목업 서버가 첫 글자를 600ms에 보내고 2.3초에 끝냄. C#에서 첫 delta 도착 시각과 전송 조각 수를 잰다 |
| A | `audio_id` WAV를 Unity `AudioClip`으로 받아 순서대로 재생할 수 있는가 | audio 이벤트 도착 → 재생 시작까지 걸린 시간 |
| B | 같은 일을 브라우저 `fetch` 스트림 + Web Audio로 하고 결과를 `SendMessage`로 Unity에 넘기면 어떤가 | A와 같은 수치 |
| C | 브라우저 녹음 → 16kHz 모노 WAV(앞뒤 무음 자르기) → STT 업로드, 무음 3초·최대 15초 자동 종료, 권한 거부 | 마이크(C1)와 마이크 없는 시험음(C2, 1.5초 소리 뒤 무음) |
| D | Unity uGUI 입력창에서 한글 IME 조합이 되는가 | 입력값의 유니코드 코드포인트를 화면과 브라우저 패널에 표시. 옆의 HTML 입력창과 비교 |
| E | 빌드 크기와 첫 로딩 시간 | 브라우저 Resource Timing |

## 구조

```text
prototype/unity_poc/
├── Assets/_Project/Scripts/WebBridge/   # 본선으로 옮길 수 있는 부분
│   ├── SseEventParser.cs                # SSE 조각 해석 (EditMode 테스트 8개)
│   ├── StreamingDownloadHandler.cs      # UnityWebRequest 조각 수신 → SSE 이벤트
│   ├── BrowserBridge.cs                 # Unity ↔ window.A305Bridge
│   └── BrowserCommand / BrowserMessage / NpcReplyEventData.cs
├── Assets/_Project/Scripts/Poc/WebGlPocRunner.cs   # 시험 화면(카메라·조명·UI를 코드로 생성)
├── Assets/_Project/Scripts/Editor/PocBuild.cs      # 씬 생성 + WebGL 빌드
├── Assets/Plugins/WebGL/A305WebBridge.jslib        # Unity → 페이지 JS로 넘기기만
├── Assets/WebGLTemplates/A305Poc/                  # 페이지: poc-bridge.js(스트림·재생·녹음), 결과 패널
└── tools/dev_server.py                             # 빌드 제공 + 목업 API 또는 AI 워커 중계
```

씬(`WebGlPocScene.unity`)은 손으로 고치지 않고 `PocBuild.CreateScene()`이 다시 만든다.

### 임시 인형 (S15P31A305-201)

실제 3D 모델을 정하기 전까지 인물 디자인 시트(elsehere / B · OPEN DOOR)의 **비율과 색만** 맞춘 인형을 Unity 기본 도형으로 만든다. `Assets/_Project/Scripts/Npc/`에 있다.

- `PlaceholderDollLook`: 외형 정의(피부·머리·상의·소매·하의·신발 색, 머리 모양, 앞치마·재킷, 칼라·안경·주근깨, 키·폭 비율)
- `PlaceholderDollLooks`: 인물 시트 "elsehere NEIGHBORS"의 R1~R6 프리셋(첫 시트 B1~B4에서 바꿈). 머리 모양(웨이브·단발·긴 생머리·곱슬·묶은 머리·은발), 재킷·앞치마·칼라·안경·주근깨를 맞췄다. 색은 시트에서 눈으로 고른 값이며 확정 팔레트가 아니다
- `PlaceholderDollBuilder`: 머리 높이 0.4에 키 약 1.2(약 3등신, 사용자 요청으로 2.5등신에서 늘림). 기본 도형에 URP Lit을 복제한 무광 재질을 입힌다
- `DollIdleSway`: 애니메이션 대신 살짝 흔들리는 대기 동작

실제 모델이 오면 인형을 만드는 자리에 모델 프리팹을 넣으면 된다. 장면 쪽 코드는 그대로 둔다.

## 거리·카페 대화 한 바퀴 (S15P31A305-202)

PoC로 정한 분담대로 만든 최소 게임 장면이다. 3D·이동·카메라·대화 전환은 Unity가, 대화창·녹음·음성은 HTML이 맡는다.

| 범위 | 내용 |
|---|---|
| 마을 (`World/GreyboxTown`) | 도로 하나, 보도, 건물, 들어갈 수 있는 카페 하나(카운터·테이블·메뉴판). 꾸밈은 아래 "벽돌 상점가 꾸미기" 참고. 카페 2층·지붕은 플레이어가 안에 들어가면 숨는다(3인칭 카메라가 실내를 위에서 보게) |
| 플레이어 (`Player/`) | R3 인형. WASD·방향키 이동, Shift 달리기. 시점(`MouseLook`)은 클릭 없이 마우스를 움직이기만 하면 돈다. 이때 커서는 숨기고 가운데 조준점을 쓴다. 커서가 화면 끝에 닿아 있으면 그쪽으로 계속 돈다. 브라우저는 클릭 없이 마우스를 잠글 수 없어서 이렇게 했다. 빈 곳을 클릭하면 잠겨서 끝없이 돌릴 수 있고, Esc를 누르면 잠시 멈췄다가 클릭하면 이어진다. 감도는 0.11°/px로, 웹 프로토타입의 0.17보다 약 35% 낮췄다(사용자 요청). 올려다볼 때는 카메라가 허리 높이에서 멈추고 시선만 든다. 휠로 확대·축소한다. 가운데 조준점으로 NPC를 겨누고 클릭하면, 가까우면 말을 걸고 멀면 걸어가서 말을 건다(카페 안팎은 문을 거쳐 간다). 벽에 막히면 카메라를 당긴다 |
| NPC | 카페 직원 Emma(R4, 카운터 뒤), 행인 Alex(R1, 보도. 3.5m 안에 오면 먼저 말을 검), 말 걸기 없는 이웃(카페 손님 R6, 카페 앞 보도 R2, 벤치 옆 R5) |
| 대화 전환 (`Dialogue/DialogueDirector`) | 가까이 앞에 있으면 "F 대화하기" 안내 → F로 1인칭(눈높이에서 상대 얼굴)·이동 잠금 → 대화창이 닫히면 3인칭 복귀 |
| 대화창 (`WebGLTemplates/A305Game/game.js`) | 처음 인사는 NPC가 먼저 한다. 🎤 녹음(무음 3초·최대 15초) → STT → 입력칸에 넣어 확인·수정 후 Enter(REQ-12). 대답 스트림을 말풍선에 붙이고, Kokoro 음성을 순서대로 재생하며, NPC가 말하는 동안 인형이 들썩인다. Esc나 "대화 끝내기"로 닫는다 |
| 서버 (`tools/dev_server.py`) | 빌드 제공, `/game/npcs`(웹 프로토타입 `places/cafe.json`·`street.json`의 npc), `/v1/*` → AI 워커 중계. 토큰은 서버에서만 붙는다 |

### 벽돌 상점가 꾸미기 (S15P31A305-213)

사용자가 보여 준 참고 그림 "BRICK MAINSTREET v2"의 분위기를 기본 도형으로 옮겼다. 이동·충돌·NPC 자리·걸어가기 경로는 그대로다.

- 무늬(`World/TownTextures`): 벽돌·사암·사이딩·보도블록·아스팔트·잔디·마룻바닥을 실행할 때 그린다. 상자 크기만큼 UV를 늘려(`TownKit.SurfaceBox`) 벽돌 크기가 일정하다. 텍스처 에셋은 없다.
- 건물(`World/TownFacades`): 크림 돌림띠·모서리 기둥·창틀·창턱, 진열창, 문, 줄무늬 차양(물결 드림), 반원 차양, 세로 간판. 북쪽은 서점·잡화점·카페·호텔·울타리 집, 남쪽은 빵집·꽃집·우체국·세탁소다.
- 소품(`World/TownProps`): 몽실한 나무, 가로등, 벽등, 소화전, 볼라드, 화분·꽃 상자, 교차로 표지판(MAIN ST / MAPLE AVE), 파란 픽업트럭, 흰 울타리, 구름. 가는 기둥·차양·잎에는 충돌체가 없어 카메라가 걸리지 않는다.
- 도로: 노란 겹선, 횡단보도 둘과 노란 점자 블록, 연석. 거리 양끝과 뒤쪽은 배경 건물 줄·큰 나무·먼 언덕으로 막았다.
- 카페: 2층 벽돌 건물에 초록 차양 "MAPLE CAFE", 바깥 탁자·입간판. 실내는 벽돌 벽, 나무 바닥, 에스프레소 기계, 진열장, 선반, 매단 등, 의자. 플레이어가 안에 있으면 `CutawayWhenInside`가 2층과 지붕을 숨긴다. 그래서 밖에서는 지붕 때문에 Emma가 위에서 보이지 않고, 문으로 들어가야 보인다.
- 빛: 하늘색 배경, 따뜻한 햇빛.
- 카메라와 플레이어 사이를 가리거나 카메라가 파고든 잎·가로등·표지판·차양·매단 등은 `SeeThroughOccluders`가 잠깐 숨긴다(충돌체가 없어 카메라가 뚫고 들어가기 때문).
- 렉 줄이기(사용자가 Chrome에서 렉 지적): 움직이지 않는 조각 수천 개를 `TownMeshMerger`가 재질·16m 구역별 메시로 합친다(숨겼다 보였다 하는 묶음은 묶음 안에서만). 페이지는 `devicePixelRatio: 1`로 고해상도 화면에서도 CSS 픽셀 기준으로 그린다. 후처리(Volume)는 뺐고, Mobile 품질은 MSAA 2x·렌더 배율 1·단단한 그림자·그림자 맵 1024·그림자 거리 40m다. 합친 결과는 브라우저 콘솔 `[Town]` 줄에 나온다.
- `Assets/_Project/link.xml`: 코드 잘라내기가 `SphereCollider`를 지워 공 도형을 만들 때마다 콘솔 오류가 수백 개 나던 것을 막는다.

빠진 것은 사물 호버·단어장, 힌트, 종료 피드백, 무례·의도 판정과 상태 규칙(Spring 몫), NPC 기억이다.

확인한 내용(2026-10-21)은 두 가지다.
- 내장 브라우저에서 Emma와 텍스트 2턴을 주고받았다. 한영이 섞인 주문을 이해했고 $8로 계산했다. 첫 글자는 317·379ms에 보였다. 음성 조각 7개를 받았고, 대화를 닫으면 3인칭으로 돌아왔다.
- 사람이 Chrome에서 걸어가기, 행인 말 걸기, 마이크 대화, 음성, 닫은 뒤 다시 걷기를 해 보고 "다 된다"고 확인했다. 지연 같은 수치는 재지 않았다.

```powershell
# 1) AI 워커 (원본 체크아웃 ai/worker, .env의 Groq 키 사용). 토큰은 아무 값이나 둘이 같으면 된다
$env:AI_WORKER_TOKEN = "<임의 값>"
$env:KOKORO_MODEL = "prototype/mvp_web/models/kokoro-v1.0.int8.onnx"   # 저장소 최상위 기준 절대 경로로 주는 편이 안전
$env:KOKORO_VOICES = "prototype/mvp_web/models/voices-v1.0.bin"
cd ai/worker; .venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8020

# 2) 빌드 (Builds/Game)
& $unity -batchmode -nographics -quit -projectPath prototype/unity_poc -buildTarget WebGL -executeMethod A305.Editor.PocBuild.BuildGame -logFile $env:TEMP\build-game.log

# 3) 개발 서버 → Chrome에서 http://127.0.0.1:8770
python prototype/unity_poc/tools/dev_server.py --build Builds/Game --worker http://127.0.0.1:8020
```

워커를 띄운 뒤 처음 몇 문장은 Kokoro가 모델을 올리느라 늦어 `tts: false`(자막만)로 올 수 있다.

## 실행

```powershell
$unity = "C:\Program Files\Unity\Hub\Editor\6000.3.26f1\Editor\Unity.exe"

# EditMode 테스트
& $unity -batchmode -nographics -projectPath prototype/unity_poc -runTests -testPlatform EditMode -testResults $env:TEMP\editmode.xml

# 씬 생성 + WebGL 빌드 (Builds/WebGL, git 제외)
& $unity -batchmode -nographics -quit -projectPath prototype/unity_poc -buildTarget WebGL -executeMethod A305.Editor.PocBuild.BuildWebGl -logFile $env:TEMP\build.log

# 빌드 제공 + 목업 API → http://127.0.0.1:8770
python prototype/unity_poc/tools/dev_server.py
```

Chrome에서 열고 화면을 한 번 누른 뒤(브라우저 소리 허용) 버튼 A·B·C·D를 차례로 시험한다. 결과는 Unity 화면과 오른쪽 패널에 함께 나온다.

## 결과 (2026-10-21, 이 노트북, 목업 서버 127.0.0.1)

A·B·C2·E는 Claude 앱 내장 브라우저에서 자동으로 쟀다. C1·D와 Chrome 로딩 시간은 사람이 일반 Chrome에서 확인했다.

목업 서버는 첫 글자를 약 600ms에 보내고 2.3초에 끝낸다. 음성은 24kHz WAV이며, 조각 0은 1.92초, 조각 1은 2.56초다. A와 B를 번갈아 3번씩 돌렸다.

| | A: Unity (`UnityWebRequest` + `AudioClip`) | B: 브라우저 (`fetch` + Web Audio) |
|---|---|---|
| 첫 글자 도착 | 702 / 611 / 611ms | 610 / 613 / 610ms |
| 완료 | 2387 / 2278 / 2286ms | 2273 / 2294 / 2284ms |
| 전송 조각 수 | 16~17 (조각마다 나눠 들어옴) | 16~17 |
| 음성 조각 0 재생 시작 (audio 이벤트부터) | 395 / 444 / 436ms | 41 / 33 / 66ms |
| 음성 순서 재생 | **실패**: `AudioClip` 길이·표본율·샘플 수가 0으로 나와 끝나는 시점을 모름 → 조각 1이 18~980ms에 시작해 앞 조각과 겹침 | 성공: 조각 1이 앞 조각 끝에 맞춰 1230~1259ms 대기 |

**A·B — 스트리밍은 둘 다 된다.** Unity 6.3 WebGL의 `DownloadHandlerScript.ReceiveData`는 조각이 올 때마다 불린다. "WebGL은 끝까지 모아서 준다"는 걱정은 이 버전에는 해당하지 않는다. 한글이 조각 경계에서 잘리는 경우는 `Decoder`로 처리했고, SSE 해석은 EditMode 테스트 8개로 확인했다.

**A·B — 음성 재생은 브라우저 쪽이 낫다.** Unity 경로는 시작이 약 10배 느리다. 또 `DownloadHandlerAudioClip`로 받은 클립의 길이를 알 수 없어 순서 재생을 직접 만들 수 없다. `loadState`가 Loading에서 벗어날 때까지만 기다렸는데, `LoadAudioData()` 뒤 Loaded까지 기다리면 달라지는지는 확인하지 않았다. 브라우저 경로는 `decodeAudioData` 결과의 길이로 이어 붙이고, `SendMessage`로 시작·끝을 Unity에 알리면 입 모양이나 애니메이션을 맞출 수 있다.

**C — 녹음은 브라우저에서 된다.** 시험음(C2)은 1.5초 소리와 3초 무음 뒤 4515ms에 `silence`로 자동 종료됐다. 이어서 16kHz 모노 16비트 WAV가 됐고(앞뒤 무음을 잘라 1.7초, 54,444바이트), multipart 업로드 후 STT 응답까지 27ms였다.

실제 마이크(C1)는 사람이 Chrome에서 확인했다. 권한을 허용하고 말한 뒤 직접 멈춤(`manual`, 3153ms)을 눌렀고, 16kHz WAV(앞뒤 무음을 잘라 2.08초, 66,604바이트)가 STT로 올라갔다(38ms). 다만 다음 세 가지는 아직 확인하지 않았다.
- 실제 마이크에서 무음 3초 자동 종료
- 권한 거부(`permission_denied`)
- 말 없는 녹음 거르기(`no_speech`)

**D — Unity 입력창에는 한글을 칠 수 없다.** 사람이 Chrome에서 확인했다.
- Unity uGUI 입력창을 눌러 둔 상태에서는 한/영 전환이 먹지 않는다. 그래서 영문(`hangeul`, U+0068…)만 들어갔다.
- 같은 페이지의 HTML 입력창에서는 한글이 정상으로 조합됐다("한글을 어떻게 치나?", U+D55C U+AE00 …).
- Unity WebGL 입력창은 캔버스에 그린 것이라 브라우저가 IME를 켜지 않는다. 그래서 TMP 입력창으로 바꿔도 같은 경로로 키를 받을 것으로 보지만, 직접 확인하지는 않았다.
- 또 WebGL 빌드에는 OS 글꼴이 없어 기본 글꼴(`LegacyRuntime.ttf`)로는 한글이 보이지 않는다. Unity 안에 한글을 보여 주려면 한글 글꼴(예: Noto Sans KR, OFL)을 빌드에 넣어야 한다.

**E — 빌드 크기와 로딩.** 팀 기본 설정(URP, Brotli, 코드 최적화 기본값) 그대로다.

| 파일 | 전송(Brotli) | 풀린 크기 |
|---|---|---|
| `WebGL.wasm.br` | 8,012KB | 45,634KB |
| `WebGL.data.br` | 4,432KB | 12,261KB |
| `WebGL.framework.js.br` | 76KB | 454KB |
| `WebGL.loader.js` | 27KB | 26KB |

- 합계 약 12.5MB를 전송한다. 페이지 시작부터 Unity `Start`까지 걸린 시간은 일반 Chrome에서 4.1초, 내장 브라우저에서 5.9초였다. 로컬이라 다운로드는 1초 미만(Chrome에서 wasm 530ms, data 203ms)이고, 나머지는 wasm 컴파일과 초기화 시간이다.
- data의 대부분은 Unity 스플래시 로고(2.7MB)와 URP 필름 그레인·SMAA 텍스처다. 스플래시 끄기와 쓰지 않는 후처리 텍스처 제외, wasm은 코드 최적화를 Disk Size로 바꾸기, Visual Scripting 등 안 쓰는 패키지 빼기가 다음에 시험할 후보다.
- 빌드 시간은 이 노트북에서 13~20분이다(IL2CPP와 wasm 링크, Brotli 압축).

**시험에서 주의할 점**

- Claude 앱 내장 브라우저 창은 프레임을 약 1초 간격으로 묶어 그린다(`requestAnimationFrame` 간격 10~1008ms). 그래서 "worst frame" 수치는 여기서 의미가 없다. 프레임 끊김은 일반 Chrome에서 다시 잰다.
- 장면에서 URP Lit 재질을 하나도 참조하지 않으면 쉐이더가 빌드에서 빠져 기본 도형이 분홍색이 된다. `PocBuild`가 무광 재질(`Art/Materials/PlaceholderMatte.mat`)을 만들어 씬에 연결하는 이유다.

## 권고 (1주차 PoC 기준)

1. **3D·카메라·NPC·사물 감지·탐험 상태는 Unity**가 맡는다.
2. **음성 재생과 녹음은 브라우저 JS**가 맡는다. 재생은 시작이 10배 빠르고 순서 재생이 되며, 녹음은 Unity WebGL에 `Microphone`이 없어서다. Unity에는 `SendMessage`로 시작·끝·결과만 알린다.
3. **글을 입력하는 UI는 HTML 오버레이**에 둔다. 전사 수정(REQ-12), 텍스트 대체 입력, 힌트, 대화창이 여기에 해당한다. Unity 입력창에는 한글을 칠 수 없기 때문이다(D). 꼭 Unity 화면 안에 입력창이 있어야 한다면 Unity 입력창 위에 보이지 않는 HTML 입력창을 겹치는 방식(WebGLInput류 플러그인)을 따로 검증해야 한다.
4. **NPC 대답 스트림은 둘 다 가능**하다. 대화 UI가 HTML이므로 브라우저 `fetch`로 받아 자막·음성을 처리하고, Unity에는 `SendMessage`로 말하기 시작·끝만 알리는 쪽이 단순하다. 3D 위 말풍선처럼 Unity가 직접 그릴 글이 생기면 C# `StreamingDownloadHandler`를 쓸 수 있다.
5. Unity와 브라우저가 주고받는 것은 `BrowserBridge`(`A305_SendToBrowser` ↔ `SendMessage("WebBridge", "OnBrowserMessage", json)`) 하나로 모은다.

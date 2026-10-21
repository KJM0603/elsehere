# 3D 생활형 영어 학습 MVP 프로토타입 (Maple Town)

기획안 「3D AI NPC 기반 생활형 외국어 학습 시뮬레이션」의 3주 P0를 검토한 뒤, 줄인 범위로 한 흐름을 끝까지 이어 본 프로토타입입니다.
거리를 걸으며 사물 영어 이름을 알아보고, 카페에서 음성으로 주문하고, 길을 묻는 행인을 만나고, 대화가 끝나면 피드백을 받습니다.

## 실행

```bash
python server.py                    # http://localhost:8010
python server.py --daily-turns 5    # 하루 AI 대화 한도 켜기 (기본은 무제한)
```

- 필요한 것: Python 3.10+ (추가 패키지 없음), 저장소 루트 `.env`의 `GMS_KEY`(팀 공용, 대화 모델)와 `GROQ_API_KEY`(본인 키, 음성 인식), 인터넷
- 모델 구성: `python server.py --profile gms-luna` → [모델 구성 바꾸기](#모델-구성-바꾸기-groq--gms와-비용-기록)
- 브라우저: Chrome/Edge 권장. 🎤는 녹음을 서버로 보내 인식하므로 브라우저 음성 인식 지원 여부와 상관없음 (마이크 권한만 필요)
- 조작: `WASD`/방향키 이동 · `Shift` 달리기 · **화면 빈 곳을 클릭하면 마우스만 움직여 시점**(가운데 조준점에 걸린 사물·NPC 이름이 뜨고, 클릭하면 단어 카드·말 걸기·그 자리로 걷기), `Esc`로 풀면 커서 모드(마우스 올리기·끌기) · 휠 확대 · `Space` 말 걸기 · `T` 할 일 · `B` 학습 기록 · `O` 설정
  - 앱 미리보기 창처럼 마우스 잠금이 막힌 곳에서는 화면 안에서 움직이는 만큼만 돈다. 마이크도 막혀 있으니 Chrome·Edge에서 여는 것을 권장
- `?fresh`: 새 게스트로 처음부터 · `?talk=emma`: 바로 카페 대화 (`?talk=ben`: 약국) · `?event=alex`: 길 묻는 행인 이벤트 바로 · `?nointro`: 안내 생략

## 해 볼 것 (첫 10분)

1. 출발점 옆 벤치·쓰레기통·소화전에 마우스 올리기 → 영어 이름·예문. 클릭하면 발음 듣기, ☆ 단어장 저장
2. 길 건너 초록 간판 **Maple Cafe**로 걸어가 Emma에게 `Space` (또는 Emma 클릭 → 알아서 문을 지나 걸어감)
3. 🎤 누르고 `I want... 아이스 라떼...`처럼 말하기. 막히면 💡 힌트
4. 매장/포장까지 말하면 주문 완료 → 인사하면 대화가 끝나고 피드백
5. 카페에서 나오면 행인 Alex가 다가와 버스 정류장을 물음. 알려 주기 / 모른다 / 거절에 따라 결과가 다름
6. `B` 학습 기록: 단어장, 지난 대화 피드백 다시 보기 (AI를 다시 부르지 않음)
7. 카페 맞은편(남쪽) 초록 간판 **PHARMACY** 앞의 약사 Ben에게 증상을 말하고 약 사기 (장소 파일만으로 추가한 장소)
8. 같은 게스트로 Emma에게 다시 가면 이름·지난 주문·있었던 일을 기억함 ("Hey, Minsu!", 무례했으면 "Oh. It's you again. Let's keep it nice this time, okay?")
9. 길 동쪽 끝 **Maple Park**: 빨간 트럭의 Rosa(타코, 어려움), 연못 옆 벤치의 Walt와 개 Rufus(쉬움), 스케이트장의 Tyler(어려움). 서쪽 **SUNNY SIDE DINER**의 Darlene, 북쪽 서쪽 끝 **LIBRARY**의 Priya
10. `⚙️ 설정`(`O`): 난도(NPC별/쉬움/보통/어려움) · NPC 말 번역(🇰🇷 버튼/항상/끄기) · 할 말 추천(💡 버튼/매번 자동/끄기) · NPC 말 글자(바로/눌러서 = 듣기 연습) · 음성. `B` 학습 기록 → **마을 사람들**: 11명의 소개·난도·자주 쓰는 표현(☆ 저장)

## 기획안 대비 범위

| 기획안 P0 | 이 프로토타입 |
|---|---|
| 3D 거리 1 + 카페 1, 이동·카메라·사물 상호작용 | ✅ Three.js. 클릭 후 마우스로 시점(포인터 잠금, Esc 해제)과 가운데 조준점, 휠 확대·축소, 카메라가 벽에 막히면 당겨지고 나무는 반투명 |
| 3인칭 탐험 ↔ 이동 제한 1인칭 대화 ↔ 복귀 | ✅ |
| 음성 입력·STT·AI 응답·TTS | ✅ STT는 서버 Whisper(Groq). TTS는 서버 Kokoro(아래), 꺼져 있으면 브라우저 음성 |
| 요청형 코칭 | ✅ 💡 힌트 (문장 2개 + 한국어 뜻 + 핵심 표현 저장). 한국어가 섞이면 "영어로는" 카드를 바로 보여 줌 |
| 카페 1건 + 거리 이벤트 1건, 의도별 2가지 이상 결과 | ✅ 아래 상태 기계 |
| 사물 약 10개 정보·저장 | ✅ 15개 (거리 11, 카페 4) |
| 종료 요약·상세 피드백, 재열람, 다시 듣기/재연습 | ✅ 다시 듣기는 **모범 발화만** (내 음성은 저장하지 않음). 재연습은 녹음→인식→모범 문장과 단어 비교 (AI 호출 없음) |
| 퀴즈 + 정답 누적 시 자동 호버 숨김 | ❌ P1로 내림 (검토 의견) |
| 사용자 식별·기록 저장, 사용량 서버 차단 | ✅ 게스트 id + 서버 JSON 파일. 하루 AI 대화 턴 수를 서버에서 셈 (크레딧 원장 대신 단순 카운터). 기본은 무제한, `--daily-turns N`으로 켬 |
| 엑스트라 NPC 기본 대사 | ❌ 뺌 (버스커 Leo를 넣었다가 테스트에 도움이 안 돼 제거) |
| 핵심 NPC 기억 | ✅ 기억 카드: 대화가 끝날 때 LLM이 이름·본인이 한 말(주장으로)·있었던 일·태도·어려워한 표현을 고쳐 쓰고 서버가 칸 수·연락처를 정리, 다음 방문의 NPC 지시문·첫 인사에 반영 (기획안에선 P1). 실서비스에서는 이 카드를 Spring NPCMemory에 저장 |

## 구조

한 턴 = **동시 호출 3개(번역·적절성·의도) → 서버가 상태 전환 → NPC 대답 스트리밍**

| 단계 | 모델 (Groq) | 하는 일 |
|---|---|---|
| 음성 인식 `/api/stt` | whisper-large-v3-turbo | 한영 혼합 예시 프롬프트를 줌 ("muffin 하나"의 muffin을 한글로 바꾸지 않게). 음성은 인식 후 버림 |
| 번역 | gpt-oss-20b | 한국어가 섞였을 때만. 화면 카드 + NPC에게 영어로 전달 |
| 적절성 | qwen3.8-27b | yes/no 한 단어로 받음 (JSON 강제 시 욕설에 빈 응답 → 400). 빈 응답·거절은 부적절로 봄. 모욕·위협이면 상태를 바꾸지 않고 NPC가 단호하게 반응 |
| 의도 | qwen3.8-27b | 지금 상태에서 **허용된 의도 중 하나**만 고름 (+ 주문 품목·매장/포장) |
| 상태 전환 | 서버 규칙 | `apply_intent()`. 합계 가격도 서버가 계산 (모델이 가격을 지어내지 못하게) |
| NPC 대답 | qwen3.8-27b | 미션을 모름. 세계 사실 + "이번 대답에서 할 일(note)"만 받음 |
| 힌트 `/api/talk/hint` | gpt-oss-20b | 누를 때만 |
| 피드백 `/api/talk/end` | gpt-oss-120b | 대화가 끝날 때 한 번, 저장 |

### NPC 인격 (`npc.persona`) 과 난도 (2026-10-15)

NPC 11명은 저마다 다른 사람이다. 장소 파일의 `persona`에 나이·출신·사는 곳·직업·배경·성격·버릇(`quirks`)·좋아하는/싫어하는 것·아는 사람(`people`, NPC끼리 얽힘: Tyler는 Walt의 손자, Jake는 Tyler의 화학 선생)·오늘 있었던 일(`today`)·비밀(`secret`, 친절하게 물어야 말함)·말투(`speech`)·자주 쓰는 표현(`phrases`, en/ko)을 적으면
서버가 NPC 지시문의 "WHO YOU ARE / HOW YOU TALK"로 펼친다 (`npc_system`). 표현은 정제된 교과서 영어가 아니라 실제 미국인이 쓰는 것으로: Emma의 "What can I getcha?", Jake의 "That's a whole 'nother ballgame", Tyler의 "no cap", Rosa의 "Ándale, mijo".

- **난도** (`persona.level` 1 쉬움 · 2 보통 · 3 어려움)는 그 사람이 타고난 말투 난도다: 어휘·문장 길이·관용구 사용(`LEVEL_RULES`)과 음성 속도(`persona.tts_speed × LEVEL_SPEED`, Kokoro와 브라우저 TTS 둘 다)가 달라진다. 쉬움(Emma·Alex·Ben·Walt) / 보통(Mia·Jake·Dana·Darlene·Priya) / 어려움(Rosa·Tyler).
- 학습자는 환경설정에서 전체 난도를 고를 수 있다 (`/api/talk/start`의 `level`: auto·easy·normal·hard → `resolve_level`). auto면 NPC별 난도. 대화가 시작될 때 정해지고 (`conv.level`) 대화 중에는 바뀌지 않는다. 판정·무례 분류는 난도와 무관.
- 화면에는 소개(`intro_ko`)·난도·나이·출신·자주 쓰는 표현만 보낸다 (`/api/world`). 성격·비밀·오늘 일은 대화로 알아 가는 것.
- NPC 말 번역: `/api/talk/npc_ko` (gpt-oss-20b, 같은 대화의 같은 문장은 다시 부르지 않음). 환경설정 '항상'이면 NPC가 말할 때마다, '버튼'이면 말풍선의 🇰🇷를 누를 때만. 할 말 추천 '자동'은 기존 💡 힌트를 매 턴 자동으로 부른다 (턴당 AI 호출이 하나씩 늘어난다).
- `check_place`가 persona의 빠진 칸(`intro_ko·from·job·personality·speech·today·quirks·phrases·age·level`)을 서버 시작 때 잡는다.

### 지도: Maple Park 와 무료 3D 에셋 (2026-10-15)

- 거리 동쪽 끝 바리케이드를 치우고 **Maple Park**(x 74~122)를 붙였다: 분수 광장, 연못과 오리, 밴드스탠드와 Peggy의 장미, Rosa의 타코 트럭, 스케이트장(계단·난간·쿼터파이프), Walt의 벤치와 바셋하운드 Rufus, 조깅하는 사람, 하늘의 구름. 공원 너머에는 들어갈 수 없는 건물 줄.
- 분수·나무·트럭·오토바이·걷는 캐릭터·구름·배경 건물은 **Kenney의 CC0 glb 모델**을 jsDelivr로 GitHub 저장소(`KenneyNL/Starter-Kit-City-Builder`, `Starter-Kit-Racing`, `Starter-Kit-3D-Platformer`)에서 바로 받는다 (`placeModel`, three.js를 CDN에서 받는 것과 같은 방식; 저장소에 파일을 넣지 않음). 못 받으면 그 자리만 비고 게임은 그대로 돈다. 모델은 1타일 = 1m라 `scale`로 맞춘다 (건물 9, 나무 6, 분수 7, 트럭 1.6~1.75).
- 새 실내 두 곳: **Sunny Side Diner**(세탁소 자리, 체크무늬 바닥·카운터·부스·주크박스·주방 창의 Earl)와 **Maple Town Library**(대출 데스크·서가·ESL 코너·열람 테이블). 쇼윈도(`showroom`)는 북쪽 가게도 되게 `side` 인자를 받는다.
- 사람 외형(`makePerson`)에 모자(`hat: cap | cap_back`)·안경·수염·머리 모양(`hair_style: long | bun | bald`)·배낭·키(`scale`)가 생겨 장소 파일의 `map.look`으로 정한다.
- 새 사물 단어 11개: fountain, duck, pond, dog, skateboard, food truck, bandstand, pie, jukebox, bookshelf (+ 기존 15개).
- 확인용: `?at=park|diner|library` · `?talk=rosa|walt|tyler|darlene|priya`.

### 장소 = 데이터 (`places/*.json`)

장소는 코드가 아니라 파일 하나입니다. NPC(이름·역할·사실·장면·목소리·지도 위치)와 시나리오(상태·허용 의도·규칙·대답 지시·첫 인사)를
한 파일에 적으면 서버가 시작할 때 읽고 검사합니다(`check_place`: 빠진 칸·없는 상태·없는 의도를 바로 오류로).

- 규칙 엔진은 세 종류입니다.
  - `purchase` (카페·약국): 고르기 → (선택지, 예: 매장/포장) → 결제. `catalog`(상품·가격)과 `actions`((상태, 의도) → `order`/`clarify`/`unavailable`/`option`/`pay`/`cannot_pay`/`reset`/`leave`/`chat`, 또는 `{"note": ...}`로 대답 지시만)로 정합니다. 합계는 서버가 catalog로 계산합니다.
  - `simple` (길 묻는 행인, 지하철 사건): `rules`[상태][의도] = `{to, note, event_ko}` 표. 규칙이 없는 의도는 `default_note`.
  - `social` (경기장 옆자리, 바): 정해진 단계가 없는 잡담. 의도는 `chat`·`unclear`·`goodbye`뿐이고, 판정이 따로 **이번 말로 해낸 대화 목표**(`goals`: 이름 묻기, 내 이야기, 상대에 대해 묻기, 이어서 묻기 …)를 여러 개 고릅니다. 서버가 쌓아서 `need`개를 채우면 성공, 그 뒤 작별하면 `finished`, 못 채우고 작별하면 `left`.
- 판정 스키마·프롬프트(상품 목록, 아이스 여부, 선택지 칸), 첫 인사(`greetings`: first/again/again_item/again_name/again_name_item/wary), 기억 저장(`event_key`), 화면의 할 일(`todo`)·NPC 배치(`npc.map`)가 모두 파일에서 나옵니다.
- 화면 전용 동작이 있는 Emma(카페 실내)·Alex(돌발 이벤트)는 화면 코드에 위치가 있고, 나머지는 `npc.map`만 있으면 화면이 세웁니다.
- 대화 종류 실험 (2026-10-14): 손님↔직원 거래만으로는 다양성이 없어 **돌발 사건**(지하철: 커피를 쏟은 Dana), **상황 속 잡담**(야구장 옆자리 Jake), **사교**(바에서 만난 Mia)를 넣었습니다. 거리의 입구로 들어가는 **별도 공간**에 있습니다: 남쪽 인도의 SUBWAY 계단 → 달리는 객차(Dana), 남쪽 벽돌 건물 THE MAPLE LEAF 문 → 바 실내(Mia), 북쪽 끝 BALLPARK 게이트 → 관중석 통로(Jake). 입구를 밟으면 그 공간으로, EXIT로 나오면 입구 앞으로 옮겨 갑니다. NPC를 클릭하면 입구를 거쳐 걸어갑니다. 확인용: `?at=subway|bar|stadium`(안에서 시작), `?talk=dana|jake|mia`(바로 대화).
- 들어갈 수 있는 곳 표시 (2026-10-15): 바·약국은 쇼윈도가 뚫려 있고 그 뒤에 실내(조명·카운터·사람)가 보인다. 다섯 곳(카페·바·약국·지하철·야구장) 입구 위에는 가까이 가면 이름표가 뜬다.
- 이동: `Shift`를 누른 채 달리기(약 2배). 클릭으로 먼 곳(12m 넘음)에 갈 때는 저절로 달린다. 다른 공간으로 갈 때는 입구 앞(길 쪽)을 거쳐 곧장 들어간다.
- 확인용: `?debug`(위치·근처 충돌 표시, `window.dbg`에 이동 함수), `?goto=<npc>`(그 NPC를 클릭한 것처럼 걸어가기).
- 약국(`pharmacy.json`, 약사 Ben)은 이 구조를 확인하려고 **코드 수정 없이 파일만으로** 넣은 장소입니다 (2026-10-14). 증상을 말하면 상품 하나를 추천만 하고(`describe_symptom` → note), 처방약은 `order_unavailable`, 선택지 없이 고르면 바로 결제.
- 데이터로 옮기기 전후 비교: 카페·행인의 판정 프롬프트·스키마·NPC 프롬프트·첫 인사가 글자 단위로 같고, 규칙 결과 576가지 조합이 모두 같음.

시나리오 상태 기계:

- 카페: `ordering` →(order_items)→ `paying`(매장/포장) →(choose_here_or_to_go)→ `payment` →(pay)→ `done` →(goodbye)→ 끝
  - 애매한 말·'coffee'처럼 종류 없는 주문 → 메뉴 두 개 중 고르는 질문 · 메뉴에 없는 것 → 사과 + 추천 · 돈 없다/공짜로 → 정중히 거절하고 결제·취소 안내
  - 주문은 매번 '전체 주문'으로 교체 (정정한 품목이 두 번 들어가지 않게) · 결제 전에 작별 → "주문을 마치지 않고 나감"
- 약국: `ordering` →(order_items)→ `payment` →(pay)→ `done` →(goodbye)→ 끝 · 증상만 말하면 `ordering`에서 추천
- 행인: `asking` → `helped` / `unsure` / `refused` (각각 다른 반응·결과 저장) · 되묻기·애매한 말은 다시 질문
- 공통: 무례한 말이 3번 쌓이면 NPC가 대화를 끝냄 (`asked_to_leave`)
- NPC는 학습자 **원문**(한국어 섞인 그대로)을 받는다. 번역은 학습자 화면의 "영어로는" 카드용일 뿐 — 번역을 NPC에게 넘기면
  "여기서 먹고 가지 뭐"가 직원 대사로, "here 병신아"가 "Here, please."로 바뀌어 대화가 엉켰다 (2026-10-13 테스트 로그)

## 측정 (2026-10-13, Groq 무료 키, 이 PC에서)

- 의도 판정 자체 테스트 16문장(한영 혼합, "I want...", "yes please" 같은 맥락 답, 메뉴에 없는 주문, 거절·모름): qwen3.8-27b 16/16 · 중앙값 0.32s, gpt-oss-20b 16/16 · 0.60s (최대 5.8s). 내가 만든 소수 문장이라 실제 정확도는 더 낮을 수 있음
- 한 턴(타이핑 기준): 판단 0.3~0.9s(한국어 번역이 끼면 0.9s) → NPC 첫 마디 0.6~1.2s
- 음성 인식: 0.4s 안팎 (asr_eval 합성 음성)
- 힌트 0.6s, 피드백 1.5s

## 음성 합성 (Kokoro TTS)

NPC 대사를 서버에서 Kokoro-82M(8비트, CPU)으로 읽습니다. 켜져 있지 않으면 화면이 브라우저 TTS로 읽습니다.

```bash
python -m venv .venv-tts
.venv-tts/Scripts/python -m pip install -r tts_requirements.txt
# models/ 에 두 파일: github.com/thewh1teagle/kokoro-onnx 릴리스 model-files-v1.0의
#   kokoro-v1.0.int8.onnx (약 90MB), voices-v1.0.bin (약 28MB)
.venv-tts/Scripts/python tts_server.py      # http://127.0.0.1:8012, 그다음 server.py를 켜면 자동으로 씀
```

- 목소리: Emma `af_heart`, Alex `am_michael`, Ben `am_eric`, Mia `af_nicole`, Jake `am_adam`, Dana `af_bella`, Darlene `af_sarah`, Rosa `af_jessica`, Walt `am_santa`, Tyler `am_puck`, Priya `af_nova`, 모범 발화는 `af_heart` 0.9배속 (장소 파일 `npc.tts_voice`). 속도는 `persona.tts_speed`(Walt 0.88 ~ Rosa 1.12) × 난도 배수(쉬움 0.85 · 보통 1 · 어려움 1.06)
- 화면은 NPC 대답을 조각마다 바로 합성 요청하고 순서대로 재생 (첫 조각은 쉼표에서도 끊음). 같은 문장은 TTS 서버가 기억해 다시 만들지 않음
- **한 대답 안에서 Kokoro와 브라우저 음성을 섞지 않음**: 늦은 조각은 10초까지 기다리고(자막은 이미 보임), 그래도 안 오면 그 조각만 자막. 3번 연속 실패하면 30초 동안 자막만. 브라우저 음성은 Kokoro가 아예 없을 때만 (`?browsertts`로 강제)
  - 2026-10-14: 조각마다 2.5초 안에 안 오면 브라우저 음성으로 바꿨더니, 같은 PC의 3D 화면 때문에 합성이 8초+ 걸린 날 로봇 음성이 섞여 매우 나쁜 평가
- 고정된 첫 인사는 게임 서버가 켜질 때 미리 합성해 둔다 (`warm_tts`): 첫 마디가 바로 나옴
- 측정 (i7-13700H CPU): 실제 NPC 대사 한 문장 0.44~1.16초, 실시간 배수 0.38. **같은 PC에서 3D 화면이 CPU를 많이 쓰면 6초 이상으로 느려짐** (Claude 앱 미리보기 창에서 확인)

## 플레이 테스트 (팀원 실사용 데이터 모으기)

팀원 절차는 [`docs/ai-data-collection.md`](../../docs/ai-data-collection.md) 9.1절이 기준입니다. 요약하면 각자 자기 PC·본인 Groq 키로 일반판·진상판을 플레이하고 결과 zip을 AI 담당에게 보냅니다.

- 일반판: http://localhost:8010/?play=normal · 진상판: `?play=troll` (`fresh`를 붙이면 새 사용자가 되어 동의가 사라지니 붙이지 않기)
- 처음 열면 동의 창(대화 기록·녹음 따로, 기본 꺼짐). 동의한 뒤의 기록만 묶임
- `play=`는 시작·턴 기록에 `play_mode`로 남음 (라벨링용)
- 결과 묶기: `python prototype/mvp_web/export_playtest.py --name 이름` → `playtest-이름-시각.zip` (7절 형식, `meta.json`에 이름). 형식 검사와 9.5절 목표량 대비 진행을 같이 보여 줌. 매번 처음부터 전부 담기 때문에 마지막 zip만 있으면 됨
- 받은 쪽(AI 담당): `~/data/playtest/<이름>/`에 풀면 `prototype/guard_clf/build_eval.py`가 `logs/turns.jsonl`을 그대로 읽음 (필드 이름이 같음). 받을 때마다 `python ai/tools/check_ai_export.py <zip>`
- 행동 묘사(`*...*`)는 받지 않음: 서버가 지우고 말만 판정·전달, 행동만 쓰면 모델을 부르지 않고 안내만 (턴 기록의 `raw`에 원래 입력)

## 녹음 수집과 STT 평가

팀원 실제 목소리로 음성 인식을 재기 위한 기능입니다. 녹음은 게임 🎤와 같은 설정(잡음 제거, 같은 음성 형식)으로 받습니다.

- **대본 녹음:** http://localhost:8010/collect.html — 동의 체크 → 영문 이름 → 문장 60개(영어 주문, 한영 혼합, 머뭇거림, 짧은 대답, 길 안내, 질문)를 하나씩 녹음·저장. 같은 이름으로 다시 오면 이어서, 다시 녹음하면 덮어씀. 문장은 `static/collect_prompts.json`
- **게임 중 녹음:** 동의에 한 번도 답하지 않았거나 `?collect`로 들어오면 동의 창(대화 기록·녹음 따로, 기본 꺼짐)이 뜸. 녹음 동의한 사용자만 🎤 음성을 `data/recordings/game/<사용자>/<utt_id>.wav`로 저장 (정답 문장은 없음 — 나중에 사람이 받아 적을 자료). 다시 `?collect`로 열어 끄면 저장된 녹음을 지움
- **실사용 데이터 형식 (`docs/ai-data-collection.md`):** 🎤 녹음은 16kHz 모노 16비트 WAV로 바꾸고 앞뒤 무음을 잘라 보냄(최대 15초). 녹음마다 `utt_id`, 빈 인식 뒤 다시 말하면 `retry_of`, 턴에 `input_mode`·`guard_error`·`rude_count`, 종료에 `ended_by_rude`가 남음.
  `python export_ai_data.py --from 2026-10-20` → `ai-data-<기간>.zip` (동의한 사용자의 동의 뒤 기록만, 가명 처리) → `python ../../ai/tools/check_ai_export.py <zip>`로 형식 검사.
  마이크 없이 시험: 브라우저 콘솔에서 `game.sendVoice(wav 또는 webm Blob)`
- **저장 위치:** `data/recordings/` (git 제외). 동의하지 않으면 음성은 인식 후 버림
- **STT 기록:** 🎤를 쓸 때마다 `logs/turns.jsonl`에 `kind: "stt"`로 인식 결과·지연·녹음 길이·대화 id·상태가 남음
- **평가:** `python tests/stt_eval.py` → 분류별 단어 오류율(머뭇거림 말 제외, 정답 후보 중 최소), 빈 결과, 한글 유지, 지연. `--no-prompt`로 한영 혼합 예시 프롬프트의 효과 비교. Groq Whisper 한도는 qwen과 따로지만 분당 요청이 작아 호출 사이를 쉼

## 모델 구성 바꾸기 (Groq ↔ GMS)와 비용 기록

역할(npc·intent·guard·translate·hint·feedback·memory·stt)별 모델, 공급자 주소, 키 환경 변수 이름, 단가표는 한 파일
[`ai/worker/llm_profiles.json`](../../ai/worker/llm_profiles.json)에 있고 AI 워커도 같은 파일을 읽습니다. 구성 이름 하나로 바꿉니다.

| 구성 | 대화 역할 | 음성 인식 | 필요한 키 (`.env`) |
|---|---|---|---|
| `groq` (10/21까지 기본) | qwen3.8-27b / gpt-oss-20b / gpt-oss-120b | Groq Whisper | `GROQ_API_KEY` |
| `gms-sol` | 모두 `gpt-6.1-sol` (생각 최소 `low`, 실패하면 `gpt-6-luna`) | Groq Whisper | `GMS_KEY` + `GROQ_API_KEY` |
| `gms-luna` (**기본**, 10/21~) | 모두 `gpt-6-luna` (생각 끔, 실패하면 `gpt-6.1-sol`) | Groq Whisper | `GMS_KEY` + `GROQ_API_KEY` |

GMS 키는 팀 공용이라 크레딧을 같이 씁니다. 성능이 낮은 모델(gpt-4o-mini 등)은 비교용으로도 돌리지 않습니다.

1. 저장소 루트 `.env`에 `GMS_KEY=...` 한 줄 추가 (키는 json 파일에 넣지 않음). 주소는 `providers.gms.base_url`(`https://gms.ssafy.io/gmsapi/api.openai.com/v1`)
2. 한 케이스로 연결만 확인 (음성 인식은 안 부름):

```bash
python tests/replay.py --profile gms-luna --only gibberish --repeat 1 --npc
python tests/replay.py --profile gms-sol --only gibberish --repeat 1 --npc
```

3. 측정: 같은 케이스 세트를 구성마다 돌려 통과율·턴 지연·토큰·예상 비용을 비교

```bash
python tests/replay.py --profile gms-luna --npc
python tests/replay.py --profile gms-sol --npc
python tests/replay.py --profile gms-luna --feedback-model gpt-6.1-sol --npc    # 역할별로 섞기: 구성 위에 --<역할>-model
python server.py --profile gms-luna                                             # 게임도 같은 인자 (환경 변수 LLM_PROFILE=gms-luna도 됨)
```

- 400 오류가 나면 대개 요청 칸 문제입니다 (2026-10-21 GMS에서 확인한 값이 `llm_profiles.json`의 `model_params`에 있음, 코드는 안 고쳐도 됨).
  - `gpt-6.1-sol`: `reasoning_effort`는 `low`·`medium`·`high`·`xhigh`만(`none` 안 됨), `temperature`는 기본값만, `max_tokens` 대신 `max_completion_tokens`. 생각에도 출력 토큰을 써서 상한을 600 이상으로
  - `gpt-6-luna`: `reasoning_effort: none`과 `temperature`를 받지만 `max_tokens`는 안 받음(`max_completion_tokens`)
- 새 구성(예: 측정 후 정한 역할별 배치)은 `profiles`에 하나 더 적으면 `--profile 이름`으로 바로 쓸 수 있습니다.

**토큰·비용 기록.** 모든 모델 호출의 입력/출력 토큰이 역할별로 남습니다.

- 게임: `logs/turns.jsonl`의 `turn`(guard·intent·translate·npc), `hint`, `npc_ko`, `end`(feedback·memory), `stt`(녹음 초) 줄에 `usage`와 `profile`
- 회귀 테스트: 결과 json의 턴마다 `usage`, 맨 위 `usage`에 다시 돈 시도까지 포함한 역할×모델 합계. 실행 끝에 비용 표가 나옴
- NPC 대답을 첫 줄에서 끊으면 마지막 조각(사용량)을 못 받아 글자 수/4로 어림하고 `est: true`로 표시합니다
- 단가표 `prices_per_1m_tokens_usd`(100만 토큰당 달러): `null`은 모름(비용 대신 '단가 없음'), `est: true`는 추정치. GMS 모델은 `unit: "크레딧"`이라 비용이 GMS 화면과 같은 크레딧으로 나옵니다. 2026-10-21 실측(회귀 표본 전후 화면 크레딧 차이 ÷ 토큰): `gpt-6-luna` 100만 토큰당 약 1,087크레딧, `gpt-6.1-sol` 약 21,820크레딧(약 20배). 입력·출력을 나누지 못해 같은 값으로 둠

```bash
python cost_report.py                                         # logs/turns.jsonl: 역할×모델 토큰·비용, 턴당·세션(대화 하나)당 평균
python cost_report.py --since 2026-10-21 --profile gms-luna   # 특정 시각 이후·특정 구성만
python cost_report.py results/replay-20261021-140000.json     # 회귀 테스트 결과 (세션 = 케이스 한 번)
```

## 회귀 테스트

프롬프트·모델·규칙을 바꿀 때 예전에 고친 문제가 다시 생기지 않았는지 확인합니다. `prototype/mvp_web`에서 실행합니다.

```bash
python -m unittest discover -s tests -v    # 1층: 서버 규칙 (모델 호출 없음, 1초) — 코드 고칠 때마다
python tests/replay.py --repeat 1          # 2층: 대화 재현, 판정만 (Groq 호출)
python tests/replay.py --npc               # 2층: NPC 대답까지 생성해서 대사 조건도 확인
python tests/replay.py --intent-model openai/gpt-oss-20b   # 모델 바꿔 같은 세트로 비교
python tests/replay.py --profile gms-luna                   # 구성 통째로 바꿔 비교 (위 '모델 구성 바꾸기')
python tests/replay.py --from-log <대화 id>                 # 로그의 대화를 케이스 초안으로
```

- 1층(`tests/test_rules.py`)은 모델 호출을 가짜로 바꿔 상태 전환·무례 횟수·호출 실패 대체값·번역 카드·기억 저장, 구성 전환(주소·키·요청 칸)·토큰 기록·비용 계산을 봅니다.
- 2층(`tests/replay.py`)은 `tests/cases/*.json`의 대화를 서버와 같은 코드(`judge()`)로 다시 흘리고, 케이스마다 여러 번(기본 3번) 돌려 통과율과 직전 실행 대비 변화를 보여 줍니다. 결과는 `results/`.
- 2층은 서버와 **같은 Groq 키**를 씁니다. 누가 프로토타입을 쓰는 중이면 돌리지 마세요 (분당 한도를 같이 씀). 대체 모델로 넘어가지 않게 막고, 한도 오류는 기다렸다 다시 합니다.
- 이상한 대화를 발견하면 코드보다 케이스를 먼저 추가합니다 → [tests/cases/README.md](tests/cases/README.md)

## 한계

- 의도 판정·피드백 품질은 소수 문장으로만 봤음. 테스터 대화는 `logs/turns.jsonl`에 남으니, 이상한 판정은 테스트셋에 추가해 다시 잴 것
- Kokoro TTS 서버가 꺼져 있거나 느리면 브라우저 음성으로 읽어서, 그때는 목소리 품질·종류가 브라우저/OS마다 다름
- Groq 무료 한도(모델당 분당 약 8,000토큰)라 여럿이 한 키를 쓰면 막힘. NPC·적절성·의도가 같은 모델이라 한 턴에 약 1,400토큰
- 진행 중 대화는 서버 메모리에 있어서 서버를 다시 켜면 끊김 (끝난 대화·단어장·기억은 `data/users/`에 남음)
- 모바일 터치 조작, 로그인, 발음 평가, 실시간 자동 힌트는 없음

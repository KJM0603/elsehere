# English Town (프론트엔드 프로토타입)

한국어를 쓰는 초급 학습자(CEFR A1–A2)가 **여행 영어**를 익히는 2D 탑다운 픽셀 게임입니다.
메이플 타운(Maple Town)을 걸어 다니다가 카페, 식당, 병원, 편의점에 들어가 NPC와 영어로 대화합니다.
대화는 선택지나 직접 입력(타이핑, 음성)으로 진행하고, 답할 때마다 피드백을 받습니다. 대화를 하면 미션 목표가 완료되고 새 표현이 단어장에 쌓입니다.

- 마을 1곳(40x30 타일), 실내 4곳: 써니 카페, 올리브 키친, 그린 병원, 퀵 마트
- NPC 8명, 대화 스크립트 8개, 미션 5개(목표 13개)
- 외부 이미지와 사운드 파일이 없습니다. 모든 그림은 코드로 그리고(`src/art`), 영어 음성은 브라우저 내장 TTS를 씁니다.
- 진행 상황(완료한 목표, 단어장, 방문 기록, 별점)과 설정은 브라우저 `localStorage`에 저장됩니다.

## 실행 방법

```bash
cd frontend
npm install      # 처음 한 번
npm run dev      # 개발 서버 (기본 http://localhost:5173)
npm run build    # 타입 검사(tsc) 후 dist/에 배포용 빌드
npm run preview  # 빌드 결과를 로컬에서 확인
```

### Node 버전

**Node 20.15 이상**이면 됩니다. Vite 7은 Node 20.19 이상을 요구해서, 팀원 환경(Node 20.15)에서도 돌아가도록 **Vite 6**을 골랐습니다.
Node를 20.19 이상이나 22.12 이상으로 올리면 Vite 7로 업그레이드할 수 있습니다.

### 기술 스택

- Vite 6, TypeScript 6 (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`)
- Phaser 3.90 (Arcade 물리, `pixelArt`, 960x640 캔버스를 `Scale.FIT`로 맞춤)
- Galmuri 픽셀 폰트 (`galmuri` 패키지)

## 조작법

| 키 | 동작 |
| --- | --- |
| 방향키 / WASD | 이동 (8방향) |
| Space / Enter / E | 가까운 NPC에게 말 걸기 (NPC를 클릭해도 돼요) |
| 건물 문으로 걸어 들어가기 | 실내로 들어가기 (문 앞에서 위로) |
| 실내의 빨간 출구 매트 밟기 | 마을로 나가기 (아래로) |
| Space / Enter | 대화 넘기기, 계속 |
| 1 ~ 9 | 선택지 고르기 |
| Esc | 대화창이나 모달 닫기 (입력칸에서는 먼저 입력을 닫아요) |
| B | 단어장 열기/닫기 |

대화창에서는 `✏️ 직접 말해보기`로 영어 문장을 직접 입력할 수 있고, Chrome에서는 🎤 버튼으로 말해서 입력할 수도 있습니다.
🔊 버튼은 대사를 다시 읽어 줍니다. 처음 화면이 떠 있는 동안에는 게임이 입력을 받지 않습니다. Enter를 누르거나 `시작하기`를 누르면 시작합니다.

## 폴더 구조와 모듈 책임

```
src/
├─ main.ts              진입점. HUD와 대화창(DOM)을 붙이고 Phaser 게임을 만듭니다.
├─ style.css            공통 스타일과 CSS 변수 (--font-ui, --color-panel …)
├─ game/                ★ 계약 파일 (여러 모듈이 함께 씀)
│  ├─ constants.ts        크기, 장면 키, PLACE_IDS, NPC_IDS, 타일 범례, 텍스처 키, UI 잠금 이유
│  └─ types.ts            지도, 장소, NPC, 대화, 미션 데이터 타입
├─ core/                ★ 계약 파일
│  ├─ events.ts           gameEvents: Phaser 장면과 DOM UI 사이의 유일한 통로 (타입 있는 이벤트 버스)
│  ├─ uiLock.ts           UI가 화면을 가리는 동안 월드 입력을 막는 잠금
│  └─ speech.ts           영어 TTS
├─ state/               ★ 계약 파일. progress(진행 상황), settings(설정), storage(localStorage 래퍼)
├─ art/                 [ART] 코드로 그리는 픽셀 아트. 타일, 물체, 건물 외관, 캐릭터 시트, 걷기 애니메이션
├─ scenes/              [WORLD] BootScene(텍스처 생성) → TownScene(마을) ⇄ InteriorScene(실내)
├─ world/               [WORLD] 플레이어, NPC, 상호작용, 충돌, 타일맵 렌더링, 미니맵, 출입 판정
├─ dialogue/            [DIALOGUE] 대화창 UI, 대화 진행, 답안 판정 엔진, 음성 입력
├─ ui/hud/              [HUD] 처음 화면, 위치 배지, 미션 목록, 알림, 단어장, 설정, 도움말
└─ content/             [CONTENT, WORLD] 게임 데이터
   ├─ town.ts             마을 지도와 건물 배치, 시작 위치
   ├─ places.ts           장소 이름과 실내 지도
   ├─ npcs.ts             NPC 목록 (위치, 방향, 대화 id)
   ├─ missions.ts         장소별 미션과 목표
   ├─ dialogues/          NPC별 대화 스크립트 (파일 하나에 NPC 하나)
   ├─ validate.ts         콘텐츠 검사기 (Phaser 없이 동작)
   └─ index.ts            콘텐츠 모음과 조회 함수 (getPlace, getNpc, getDialogue …)
```

### 모듈 사이의 흐름

Phaser는 `#game`에 월드를 그리고, DOM 레이어(`#ui-root`)는 HUD와 대화창을 그립니다. 두 쪽은 서로를 직접 import하지 않고
`gameEvents`, `uiLock`, `progress`, `settings`로만 소통합니다.

1. 플레이어가 NPC 근처(중심 거리 2.3타일 이내)에서 Space를 누르면 월드가 `npc:interact`를 보냅니다.
2. 대화 모듈이 대화창을 열고 `uiLock`의 `dialogue` 잠금을 건 뒤 `dialogue:opened`를 보냅니다. 잠긴 동안 월드는 이동과 상호작용 입력을 무시합니다.
3. 답에 따라 `progress.completeObjective()`와 `progress.addVocab()`이 호출되고, progress 스토어가 `objective:completed`, `vocab:learned`, `progress:changed`를 보냅니다. HUD는 이 이벤트로 미션 목록, 알림, 단어장을 갱신합니다.
4. 대화창이 닫히면 잠금을 풀고 `dialogue:closed`를 보냅니다. 월드는 잠금이 풀린 뒤 약 300ms 동안 말 걸기를 받지 않습니다. 그래서 대화를 닫은 키가 대화를 다시 열지 않습니다.
5. 장면이 바뀌면 장면이 `location:changed`를 보내고 `progress.markVisited()`를 부릅니다.

## 콘텐츠 검사

`src/content/validate.ts`의 `validateContent()`는 지도, NPC, 대화, 미션이 서로 맞물리는지 검사합니다.

- 지도: 줄 길이와 범례, 분수대 2x2, 건물이 지도 안에 있고 겹치지 않는지, 시작 위치에서 각 출입문 앞까지 걸어갈 수 있는지
- 실내: 출구가 있는지, 들어온 위치에서 출구까지 걸어갈 수 있는지
- NPC: NPC마다 정의가 정확히 하나인지, 막히지 않은 칸에 서 있는지, 플레이어가 말을 걸 수 있는 거리까지 다가갈 수 있는지
- 대화: 모든 `next`가 존재하는지, 모든 노드에 닿을 수 있는지, `best` 선택지와 피드백이 있는지, 목표 id가 미션에 있는지, 모든 목표가 어딘가에서 완료되는지, 대화가 끝날 수 있는지

개발 모드(`npm run dev`)에서는 BootScene이 자동으로 검사합니다. 문제가 있으면 브라우저 콘솔에 `[content]` 경고가 뜹니다.
터미널에서 직접 돌릴 수도 있습니다.

```bash
npx --yes tsx -e "import('./src/content/validate.ts').then(m => { const p = m.validateContent(); console.log(p.length ? p.join('\n') : 'OK') })"
```

## 새 콘텐츠 추가하기

콘텐츠를 바꾼 뒤에는 `npx tsc --noEmit`과 위의 콘텐츠 검사를 꼭 돌려 주세요.
`game/`, `core/`, `state/`는 계약 파일입니다. 여러 모듈이 함께 쓰므로 바꾸기 전에 팀과 합의해 주세요.

### 대화 추가·수정

1. `src/content/dialogues/<npcId>.ts`에 `DialogueScript`를 작성합니다. 스크립트 id와 키는 NPC id와 같습니다.
2. `src/content/dialogues/index.ts`의 `DIALOGUES`에 등록합니다.
3. 작성 규칙
   - 선택지가 있는 노드에는 `best` 선택지가 최소 하나 있어야 합니다. `ok`와 `wrong` 선택지에는 `feedback`(en, ko)을 꼭 씁니다.
   - `wrong`을 고르면 같은 노드에서 다시 고릅니다. 그래서 `wrong` 선택지에는 `completesObjective`를 쓰지 않습니다.
   - 대화는 `options: []`인 NPC 대사 노드로 끝냅니다.
   - 직접 입력(`freeInput`)은 정규화한 입력에 키워드가 단어 단위로 들어 있는지로 판정합니다. 정규화는 소문자로 바꾸고, 문장부호를 지우고, 공백을 정리하는 것입니다.
     `accept`의 묶음 하나에 있는 키워드가 **모두** 들어 있으면 통과합니다. 줄임말은 두 가지 형태를 모두 적어 주세요. 예: `["i'm"]`, `["i", "am"]`
   - `requires`를 쓰면 그 목표를 마치기 전까지는 `lockedLine`만 말합니다. 예: 의사는 접수(`hospital-checkin`)를 마쳐야 진료합니다.

### NPC 추가

1. `src/game/constants.ts`의 `NPC_IDS`에 id를 추가합니다. (계약 변경)
2. `src/art/characters.ts`의 `CHARACTER_LOOKS`에 외형을 추가합니다. 타입이 `Record<CharacterId, …>`라서 빠뜨리면 컴파일 오류가 납니다.
3. `src/content/npcs.ts`에 `NpcDefinition`을 추가합니다. `location`, `tile`, `facing`, `dialogueId`(= NPC id)를 씁니다.
   - 직원 NPC는 카운터나 책상 뒤에 세우면 플레이어가 맞은편에서 말을 걸 수 있습니다. 말을 걸 수 있는 거리는 2.3타일입니다.
4. 위의 방법대로 대화를 추가하고, 필요하면 `missions.ts`에 목표를 추가합니다.

### 장소(건물) 추가

1. `src/game/constants.ts`의 `PLACE_IDS`에 id를 추가합니다. (계약 변경)
2. `src/art/buildings.ts`의 `BUILDING_DRAWERS`에 건물 외관(192x160, 6x5 타일)을 그립니다. 문은 왼쪽 위 기준 (3, 4) 칸입니다.
3. `src/content/places.ts`에 `PlaceDefinition`을 추가합니다. 실내 지도, 바닥 텍스처, 들어온 위치(보통 출구 바로 위 칸)를 씁니다.
   - 실내 지도 문자는 `INTERIOR_TILE_LEGEND`를 따릅니다. 아래쪽 벽 가운데에 출구 `E`를 둡니다.
4. `src/content/town.ts`의 `buildings`에 배치합니다. 건물 자리는 잔디(`g`)로 두고, 출입문 바로 아래 칸은 보도(`s`)로 둡니다.
5. `src/ui/hud/locations.ts`의 `LOCATION_ICONS`에 아이콘을 추가합니다. 이것도 타입이 강제합니다.
6. `src/content/missions.ts`에 미션을 추가하고, 그 장소에 NPC를 세웁니다.

## 대화 엔진 확장: AI 백엔드 붙이기

대화창은 대본 형식을 몰라도 됩니다. 대화창이 아는 것은 `src/dialogue/engine.ts`의 `ConversationEngine` 규격뿐입니다.

```ts
interface ConversationEngine {
  start(): Promise<EngineTurn>;                     // 첫 차례 (NPC 대사, 선택지, 직접 입력 가능 여부, 표현, 팁)
  choose(optionId: string): Promise<EngineResult>;  // 선택지로 답하기
  submitText(text: string): Promise<EngineResult>;  // 직접 입력이나 음성으로 답하기
  dispose(): void;                                  // 대화창이 닫힐 때 진행 중인 요청 정리
}
```

- `EngineResult`에는 판정(`best` / `ok` / `wrong`), 피드백, 다음 차례(`turn`), 종료 여부, 이번 답으로 완료된 목표(`completedObjectives`)가 들어 있습니다.
  대화창(`DialogueController`)은 이 값을 받아 진행 상황 저장, 별점 계산, 단어장 추가를 처리합니다. 엔진은 결과만 돌려주면 됩니다.
- 모든 메서드가 `Promise`를 돌려주므로 서버 호출에 그대로 쓸 수 있습니다. 응답을 기다리는 동안 대화창은 로딩 상태를 보여 줍니다.
  늦게 도착한 응답은 버려집니다. 오류가 나면 알림을 띄우고 대화창을 닫습니다.
- 지금은 `ScriptedConversationEngine`이 `DialogueScript`를 따라 대화합니다.

AI 엔진으로 바꾸려면 `ConversationEngine`을 구현하고, `main.ts`에서 엔진 팩토리를 넘깁니다.

```ts
import { mountDialogue } from './dialogue';
import type { EngineFactory } from './dialogue';

// script는 상황 설명, 목표, 시작 대사를 AI 프롬프트의 바탕으로 쓸 수 있습니다.
const createEngine: EngineFactory = (script, attempt) => new AiConversationEngine(script, { attempt });
mountDialogue(uiRoot, createEngine);
```

AI 엔진에서도 대본의 `freeInput` 판정(`matchesFreeInput`, `normalizeAnswer`)을 함께 쓸 수 있습니다. 서버가 응답하지 않을 때 대본 엔진으로 되돌아가는 데 쓰면 됩니다.

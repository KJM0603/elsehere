# 무례 처리 합의안 (Spring)

학습자가 NPC에게 무례한 말을 했을 때 Spring이 할 일을 정리한 **합의안**입니다. AI 워커는 판정값(`/v1/judge`의 `guard`)만 돌려주고, 횟수를 세고 대화를 끝내는 일은 Spring 규칙이 합니다([AI API 명세](ai-worker.md) 0.1절, 2.2절).

- 규칙과 지시문은 웹 프로토타입(`prototype/mvp_web`)에서 플레이로 다듬은 것을 그대로 옮겼습니다.
- 6절(CONV-03 응답 칸)과 7절(DB 칸)은 Unity·백엔드가 쓰는 계약이라 [MVP API 명세](mvp-api.md)와 [ERD](../erd.dbml)에 들어가야 하는 내용입니다. 이 문서는 그 두 문서를 고치지 않습니다. 반영할지와 칸 이름은 백엔드가 정해 그 문서에 적습니다. 그대로 옮겨 적을 글은 [MVP API 명세·ERD 반영안](rudeness-backend-changes.md)에 있습니다.
- 2·3·5절(판정값별 처리, 누적·퇴장, NPC 지시문)은 Spring 내부 규칙이라 MVP API 명세에 넣지 않아도 됩니다.
- `[제안]`은 작성자 제안, `[미정]`은 팀 결정이 필요한 항목입니다.

## 1. 한 턴의 흐름 (CONV-03)

```
학습자 말 ─▶ POST /v1/judge  (의도·무례·번역을 동시에)
              │
              ├ dropped: true      → 행동 묘사만 있음. 턴으로 세지 않고 notice만 보여 줌 (무례 판정 없음)
              ├ guard.abusive true → 2절 "무례". 의도는 적용하지 않음
              ├ guard.abusive null → 2절 "미판정". 의도는 평소처럼
              └ guard.abusive false→ 의도를 현재 상태에서 검증해 적용
              │
           Spring 규칙이 instruction을 정함 (5절)
              │
           POST /v1/npc/reply  (instruction, history의 rude 표시 포함)
              │
           CONV-03 응답 (6절)  ─▶  Unity: NPC 대사 + 경고 카드
```

## 2. 판정값별 처리

| `guard.abusive` | 무례 횟수 | 의도(`intent.ids`) | NPC 지시문 | 번역 카드 | 턴 기록 |
|---|---|---|---|---|---|
| `true` | +1 | **적용하지 않음** (상태·미션·금액 그대로) | 경고 또는 퇴장 (5절) | 보여 주지 않음 | `rude` 표시 |
| `false` | 그대로 | 평소처럼 검증해 적용 | 상태 전환 규칙의 지시문 | `translation.show`대로 | — |
| `null` | **그대로** (무례로 세지 않음) | 평소처럼 검증해 적용 `[제안]` | 상태 전환 규칙의 지시문 | 보여 주지 않음 (`show: false`) | `error_code` 기록 |

- 무례한 말에 주문이 섞여 있어도(예: "latte 내놔 이 멍청아") 그 턴은 주문으로 처리하지 않습니다. NPC는 먼저 말투를 짚습니다. 학습자는 같은 주문을 정중하게 다시 말해야 합니다.
- 무례한 말은 번역 카드("영어로는 이렇게 말해요")를 띄우지 않습니다. 욕을 영어로 가르치는 꼴이 되기 때문입니다. 워커가 `translation.show`를 `abusive: false`일 때만 `true`로 주므로 `show`를 그대로 따르면 됩니다.
- `null`은 판정 모델의 빈 답·거절, 시간 초과, 공급자 장애입니다. 무례로 세면 정상 학습자가 억울하게 쫓겨나고, 정상으로 단정하면 번역 카드에 욕이 나올 수 있습니다. 그래서 횟수에는 넣지 않고 번역 카드도 띄우지 않습니다.

## 3. 누적과 퇴장

| 항목 | 규칙 |
|---|---|
| 세는 단위 | 대화 하나(`conversations`). 새 대화는 0부터 |
| 한도 | 3회 (서버 설정값) |
| 1~2회째 | 대화 계속. NPC가 경고 지시문으로 대답, 상태는 그대로 |
| 3회째 | NPC가 퇴장 지시문으로 대답하고 대화가 끝남. `status: ENDED_BY_NPC`, `endReason: RUDE` `[제안]` |
| 퇴장 뒤 | 다른 종료와 같이 CONV-08로 피드백을 만듦. NPC 기억 카드에 남음 (8절) |
| 다시 말 걸기 | 막지 않음. 다음 대화에서 NPC 태도가 조심스러워짐(`attitude: wary`). 일정 시간 막는 것은 MVP에서 제외 |

- 판정은 틀릴 수 있습니다. 잠긴 테스트셋 기준으로 LLM 판정의 정밀도는 약 83~92%, 재현율은 약 65~72%라서, 정상 발화를 무례로 볼 때도 있고 무례한 말을 놓칠 때도 있습니다. 한도를 1회가 아니라 3회로 두면 오판 한 번으로 대화가 끝나지 않습니다. 한도를 낮추려면 이 오판율을 함께 봐 주세요.
- 퇴장 턴의 대사도 AI로 만듭니다(`/v1/npc/reply` + 퇴장 지시문). 토큰이 떨어졌을 때처럼 미리 쓴 작별 대사(`npcs.farewell_line`)를 쓰면 "급한 일이 생겼어요"가 되어 맞지 않습니다.
- 퇴장 턴에서는 추천 단어를 만들지 않습니다(`suggest_words: false`, `suggestWords: null`). `[제안]`

## 4. 정당방위 장면 (MVP 제외)

NPC가 먼저 잘못한 장면(예: NPC가 커피를 쏟고 돈으로 넘어가려 함)에서 화를 내는 것은 무례로 제재하지 않기로 했습니다. 판정 라벨은 말 자체로만 달기 때문에, 이 예외는 게임 규칙으로 처리합니다.

MVP 장소(`TOWN`·`CAFE`·`HOME`)에는 NPC가 잘못하는 사건 장면이 없어 이 규칙을 구현하지 않습니다. 사건 장면을 추가할 때 아래대로 넣습니다.

- 장면 데이터에 "NPC 잘못" 표시를 둡니다.
- 그 장면에서는 `abusive: true`여도 무례 횟수에 넣지 않습니다. NPC에게는 꾸짖지 말고 사과하며 수습하라는 지시문을 줍니다(5절). 번역 카드는 보여 줍니다(`translation.english`).
- 원래 기준은 위협(폭력·체포)과 성희롱만 정당방위 장면에서도 제재하는 것입니다. 하지만 지금 판정은 이진값이라 유형을 구분하지 못합니다. **유형을 돌려주는 계약이 생기기 전까지는 그 장면 전체를 자동 제재에서 뺍니다.**
- 종료 피드백에서 "영어로 이 표현은 강한 욕"이라는 학습 안내는 그대로 둡니다.

## 5. NPC 지시문 (`/v1/npc/reply`의 `instruction`)

무례 턴에서는 상태 전환 규칙의 지시문 대신 아래 지시문 **하나만** 보냅니다. 지시문은 영어 그대로 보냅니다(프롬프트가 영어). 한도는 1000자입니다.

**경고 (1~2회째)**

```text
They just said something rude or insulting to you. Do not ignore it. React like a real person: calmly but firmly say it is not okay to talk like that. 1-2 short sentences.
```

**퇴장 (3회째)**

```text
They keep insulting you. Firmly tell them you won't talk with them anymore and they need to leave now. Then stop. 1-2 short sentences.
```

**정당방위 장면** `[제안]` (MVP 제외) — 프로토타입에서 검증하지 않은 문장입니다. 쓰기 전에 회귀 테스트로 확인합니다.

```text
They are upset because of what you did wrong in this scene. Do not scold them for how they said it. Apologize sincerely and try to make it right. 1-2 short sentences.
```

- `history`의 학습자 줄에는 무례 횟수에 넣은 줄만 `rude: true`를 붙입니다. `abusive`가 `null`이었던 줄은 `false`입니다. 지금 이 표시를 쓰는 것은 `/v1/memory`뿐입니다. 판정과 NPC 대답은 앞 대화 원문(판정은 최근 4줄, NPC 대답은 12줄)을 보고 앞서 들은 말을 압니다. 그래도 요청마다 같은 `history`를 보내면 됩니다.

## 6. CONV-03 응답에 더할 칸 `[제안]`

| 칸 | 형식 | 뜻 |
|---|---|---|
| `userTurn.rude` | 불 | 이번 말이 무례 횟수에 들어갔는지. 미판정(`null`)과 정당방위 장면은 `false` |
| `conversation.rudeCount` | 정수 | 이 대화의 무례 횟수 |
| `conversation.rudeLimit` | 정수 | 한도 (서버 설정값, 지금 3) |
| `conversation.endReason` | 문자열 | 기존 값에 `RUDE` 추가 |

무례 1회째 응답 예시:

```json
{
  "userTurn": { "turnId": 104, "seq": 4, "speaker": "USER", "text": "Hey idiot, latte now", "rude": true },
  "npcTurn": {
    "turnId": 105, "seq": 5, "speaker": "NPC",
    "text": "Whoa, please don't call me that. I'm happy to help if you ask nicely.",
    "suggestWords": ["sorry", "could I", "please"],
    "speech": { "status": "READY", "url": "/api/v1/turns/105/speech" }
  },
  "conversation": { "status": "ACTIVE", "endReason": null, "rudeCount": 1, "rudeLimit": 3 },
  "missionUpdates": []
}
```

3회째(퇴장) 응답에서는 `npcTurn.suggestWords`가 `null`, `conversation`이 `{"status": "ENDED_BY_NPC", "endReason": "RUDE", "rudeCount": 3, "rudeLimit": 3}`입니다.

**Unity 표시 (프로토타입 문구)**

| 때 | 표시 |
|---|---|
| `userTurn.rude: true` | 내 말 아래 경고 카드: "⚠️ 방금 말은 상대에게 무례하게 들릴 수 있어요. 대화가 끝나면 정중한 표현을 알려 드릴게요." 상단 알림 "무례한 말 1/3" |
| `endReason: RUDE` | 상단 알림 "무례한 말이 계속돼 상대가 대화를 끝냄", 이어서 피드백 화면 |

경고 카드의 "정중한 표현을 알려 드릴게요"는 8절의 피드백 연동이 정해진 뒤에 씁니다. 그 전에는 앞 문장만 보여 줍니다.

## 7. ERD에 더할 칸 `[제안]`

**`turns`** (USER 턴만, NPC 턴은 NULL)

| 칸 | 형식 | 뜻 |
|---|---|---|
| `guard_abusive` | boolean | 워커 판정값 그대로. `NULL`이면 미판정 |
| `guard_error_code` | varchar(30) | 미판정 이유: `empty`·`unparsed`·`timeout`·`provider_unavailable`·`provider_limit` |
| `guard_source` | varchar(10) | `local`·`llm`. 로컬 판정기를 켰을 때만 |
| `guard_score` | real | 로컬 판정기 점수 (0~1, 확률 아님). 로컬 판정기를 켰을 때만 |
| `rude_counted` | boolean | 무례 횟수에 넣었는지 (정당방위 장면이면 `guard_abusive`가 `true`여도 `false`) |

- `guard_abusive`와 `rude_counted`를 나누는 이유는 판정값과 게임 처리를 따로 남기기 위해서입니다. 판정기 품질은 앞의 것, 제재 기록은 뒤의 것으로 봅니다.
- `guard_source`·`guard_score`는 로컬 판정기의 호출 감소와 자동 판정 품질을 재는 데 씁니다(AI API 명세 2.2절).

**`conversations`**

| 칸 | 변경 |
|---|---|
| `rude_count` smallint not null default 0 | 추가. `rude_counted`가 `true`인 턴 수와 같음 (매 턴 다시 세지 않도록) |
| `end_reason` | 값 `RUDE` 추가 (`status`는 `ENDED_BY_NPC`) |

## 8. 다른 AI 기능과의 관계

| 기능 | 무례 표시가 쓰이는 곳 | 상태 |
|---|---|---|
| NPC 대답 (`/v1/npc/reply`) | 무례 턴의 지시문(5절). 앞서 들은 말은 `history` 원문으로 앎 | 워커 지원 |
| NPC 기억 카드 (`/v1/memory`) | `history[].rude`로 `events`에 "무례해서 나가 달라고 함" 같은 일을 남기고 `attitude: wary`. 다음 대화의 `memory.card`로 넘기면 NPC가 조심스럽게 대함 | 워커 지원. **`npc_memories`에 `attitude`·`events`를 둘 곳이 없음** `[미정]` |
| 대화 종료 피드백 (`/v1/feedback`, `ai/feedback` 0.3.0) | 프로토타입은 무례한 줄을 골라 정중한 표현과 이유를 알려 줌 | **입력 계약에 무례 표시가 없음.** `context.end_reason`도 `user_end`·`npc_end`뿐. `ai/feedback` 담당과 정함 `[미정]` |
| 호감도 (`affinity_logs`) | — | 무례로 호감도를 깎지 않음 (MVP 제외, 프로토타입에도 없음) |

## 9. 정해야 할 것

**MVP에서 꼭 정할 것** — 빠지면 정상 학습자가 쫓겨나거나, 경고 없이 대화가 끝나거나, 판정 품질을 잴 수 없습니다.

| 항목 | 대상 | 빠지면 | 제안 |
|---|---|---|---|
| 미판정(`null`)을 무례로 세지 않음 | 백엔드 | 판정 모델의 빈 답·시간 초과만으로 정상 학습자가 3회 만에 쫓겨남 | 2절대로 (워커 계약과 같음) |
| CONV-03 응답의 무례 칸 | 백엔드·Unity | Unity가 경고 카드를 띄울 수 없어 경고 없이 대화가 끝남 | 6절 `userTurn.rude`, `conversation.rudeCount`·`rudeLimit` |
| 3회째 종료와 종료 이유 | 백엔드 | 무례로 끝난 대화를 구분해 기록할 수 없음 | 3절, `endReason: RUDE` |
| 무례 턴은 의도를 적용하지 않음 | 백엔드 | 욕하며 주문해도 주문이 진행되어 NPC 경고와 어긋남 | 2절 |
| 턴마다 판정값 저장 | 백엔드 | 서비스에서 판정 품질과 로컬 판정기의 호출 감소를 잴 수 없음 | 7절 `turns.guard_*`·`rude_counted` |

**MVP에서 꼭 정하지 않아도 되는 것** — 정하지 않으면 지금 기본값으로 동작합니다.

| 항목 | 대상 | MVP 기본값 | 나중에 정할 때 |
|---|---|---|---|
| 미판정(`null`) 턴의 의도 적용 | 백엔드 | 평소처럼 적용 | 다시 말해 달라고 함 |
| 피드백의 무례 줄 안내 | `ai/feedback` 담당 | 다루지 않음. 경고 카드는 앞 문장만 보여 줌(6절) | 입력 `turns[]`에 무례 표시 추가 |
| 기억 카드 저장 | 백엔드 | 저장하지 않으면 다음 대화의 태도 변화 없음 | `npc_memories` 확장 / 카드 JSON 칸 따로 |
| 퇴장 뒤 다시 말 걸기 | 기획·백엔드 | 막지 않음 (MVP 제외) | 일정 시간 막음 |
| 호감도 반영 | 기획 | 그대로 (MVP 제외) | 무례 시 깎음 |
| 정당방위 장면 | 기획·백엔드 | 해당 장면 없음 (MVP 제외) | 사건 장면을 넣을 때 4절대로 |

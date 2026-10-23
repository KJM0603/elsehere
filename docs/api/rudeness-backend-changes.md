# 무례 처리 — MVP API 명세·ERD 반영안

[MVP API 명세](mvp-api.md)와 [ERD](../erd.dbml)에 무례 처리를 넣을 때 **바꿀 곳과 바꿀 글**을 모은 반영안입니다. 두 문서는 직접 고치지 않았습니다. 백엔드 담당이 검토해 옮겨 적고, 칸 이름은 바꿔도 됩니다.

- 규칙의 근거와 이유는 [무례 처리 합의안](rudeness-handling.md)에 있습니다. 이 파일에는 옮겨 적을 글만 둡니다.
- MVP 범위만 담았습니다. 정당방위 장면·퇴장 뒤 재대화 제한·호감도 반영은 MVP에서 뺍니다(A6).
- 옮겨 적은 뒤에는 이 파일을 지웁니다.

## A. MVP API 명세 (`docs/api/mvp-api.md`)

### A1. CONV-03 응답 예시 바꾸기

4.6 CONV-03의 첫 응답 예시(`// 응답 200`)를 아래로 바꿉니다. 바뀐 것은 `userTurn.rude`, `conversation.rudeCount`·`rudeLimit` 세 칸입니다.

```json
// 응답 200
{
  "userTurn": { "turnId": 104, "seq": 4, "speaker": "USER", "text": "Medium size, please", "rude": false },
  "npcTurn": {
    "turnId": 105,
    "seq": 5,
    "speaker": "NPC",
    "text": "Great! Is that for here or to go?",
    "suggestWords": ["for here", "to go", "please"],
    "speech": { "status": "READY", "url": "/api/v1/turns/105/speech" }
  },
  "conversation": { "status": "ACTIVE", "endReason": null, "rudeCount": 0, "rudeLimit": 3 },
  "missionUpdates": []
}
```

### A2. CONV-03 설명에 더하기

`missionUpdates` 예시 바로 앞, "AI가 미션 완료나 대화 종료를 제안하면…" 항목 다음에 아래 항목을 더합니다.

```markdown
- 사용자 발화가 무례하면 `userTurn.rude`가 `true`입니다. 이 턴은 미션·대화 상태를 바꾸지 않고(`missionUpdates: []`), NPC가 말투를 짚는 대사로 대답합니다. 화면 15는 사용자 발화 아래에 "⚠️ 방금 말은 상대에게 무례하게 들릴 수 있어요."를 보여 줍니다.
- `rudeCount`는 이 대화에서 무례로 센 발화 수이고, `rudeLimit`(서버 설정값)에 이르면 NPC가 대화를 끝냅니다(아래 예시). 무례 판정은 AI가 하지만, 판정하지 못한 발화는 세지 않습니다.
```

### A3. CONV-03 무례 종료 예시 더하기

토큰 소진 예시 설명("작별 대사와 음성은…") 다음, `endReason` 항목 앞에 아래를 더합니다.

````markdown
무례한 발화가 `rudeLimit`에 이르면 NPC가 대화를 끝냅니다. 오류가 아니라 정상 응답입니다.

```json
{
  "userTurn": { "turnId": 118, "seq": 18, "speaker": "USER", "text": "Shut up and give me the coffee", "rude": true },
  "npcTurn": {
    "turnId": 119,
    "seq": 19,
    "speaker": "NPC",
    "text": "I'm not going to keep talking with you like this. Please leave now.",
    "suggestWords": null,
    "speech": { "status": "READY", "url": "/api/v1/turns/119/speech" }
  },
  "conversation": { "status": "ENDED_BY_NPC", "endReason": "RUDE", "rudeCount": 3, "rudeLimit": 3 },
  "missionUpdates": []
}
```

- 무례 종료의 NPC 대사는 미리 작성한 작별 대사(`npcs.farewell_line`)가 아니라 AI가 만듭니다. 추천 단어는 만들지 않습니다.
- 클라이언트는 "무례한 말이 계속돼 상대가 대화를 끝냄"을 보여 준 뒤 CONV-08로 피드백을 받습니다.
````

### A4. CONV-03 `endReason` 항목 바꾸기

```markdown
- `endReason`(`conversations.end_reason`)은 `NPC_ENDED`(AI가 제안한 자연스러운 종료) 또는 `QUOTA_EXHAUSTED`입니다. 대화가 `ACTIVE`가 아니면 `CONVERSATION_NOT_ACTIVE`입니다.
```

를 아래로 바꿉니다.

```markdown
- `endReason`(`conversations.end_reason`)은 `NPC_ENDED`(AI가 제안한 자연스러운 종료), `QUOTA_EXHAUSTED`, `RUDE`(무례한 발화가 `rudeLimit`에 이름) 중 하나입니다. 대화가 `ACTIVE`가 아니면 `CONVERSATION_NOT_ACTIVE`입니다.
```

### A5. CONV-08·10·11에 더하기

- **CONV-08** — "NPC가 대화를 끝낸 경우(`ENDED_BY_NPC`)에도…" 항목 끝에 "무례로 끝난 대화(`endReason: RUDE`)도 같습니다."를 붙입니다.
- **CONV-10** — 첫 항목 끝에 다음 문장을 붙입니다. "사용자 턴에는 `rude`, 대화 정보에는 `rudeCount`·`rudeLimit`를 함께 돌려줍니다."
- **CONV-11** — 첫 항목 끝에 다음 문장을 붙입니다. "새로고침 뒤에도 무례 경고 표시와 `rudeCount`를 이 응답으로 다시 그립니다."

### A6. 5·6·7절 표에 더하기

**5.1 이 명세에 맞춰 ERD에 반영한 사항** — 표 끝에 세 줄을 더합니다.

```markdown
| 무례 판정 기록 | CONV-03 | `turns.guard_abusive`, `guard_error_code`, `guard_source`, `guard_score`, `rude_counted`를 추가했습니다. 사용자 턴만 씁니다. |
| 무례 횟수 | CONV-03, 10, 11 | `conversations.rude_count`를 추가했습니다. |
| 무례 종료 | CONV-03, 08 | `conversations.end_reason`에 `RUDE`를 추가했습니다. |
```

**6. 정할 사항** — 표 끝에 두 줄을 더합니다.

```markdown
| 무례 누적 한도 | CONV-03 | 서버 설정값, 3회 `[제안]` |
| 무례한 발화의 피드백 안내 | CONV-08 | 다루지 않음(MVP) / 피드백 입력에 무례 표시를 넣어 정중한 표현 안내 |
```

**7. MVP에서 뺀 기능** — 표 끝에 세 줄을 더합니다.

```markdown
| 정당방위 장면의 무례 예외 | 15 | NPC가 먼저 잘못하는 사건 장면이 MVP 장소에 없음. 사건 장면을 넣을 때 함께 설계 |
| 무례 종료 뒤 같은 NPC 대화 제한 | 15 | 막지 않음. NPC 기억 카드로 태도만 달라짐 |
| 무례에 따른 호감도 변화 | - | 호감도 조회 화면이 없음 |
```

## B. ERD (`docs/erd.dbml`)

두 테이블을 아래 정의로 바꿉니다. 바뀐 줄 끝에 `// 추가`·`// 변경`을 달았습니다(옮길 때 지움). 바꾼 뒤 `docs/erd.png`도 다시 만듭니다.

### B1. `conversations`

```dbml
Table conversations [headercolor: #2E6B4F] {
  id bigint [pk, increment]
  user_id bigint [not null]
  npc_id bigint [not null]
  initiated_by varchar(10) [not null, note: 'USER · NPC']
  level_applied smallint [not null, note: '적용 난이도']
  status varchar(20) [not null, note: 'ACTIVE · ENDED_BY_USER · ENDED_BY_NPC · EXPIRED(이탈·시간 초과)']
  end_reason varchar(20) [note: 'USER_ENDED · NPC_ENDED · QUOTA_EXHAUSTED · RUDE · EXPIRED'] // 변경: RUDE
  rude_count smallint [not null, default: 0, note: '무례로 센 사용자 발화 수 (turns.rude_counted = true인 턴 수)'] // 추가
  started_at timestamptz [not null, default: `now()`]
  ended_at timestamptz
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [not null, default: `now()`]

  indexes {
    (user_id, npc_id, `started_at DESC`)
  }

  Note: 'NPC 자유 대화 세션 (튜토리얼 대본 대화는 기록하지 않음)'
}
```

### B2. `turns`

```dbml
Table turns [headercolor: #2E6B4F] {
  id bigint [pk, increment]
  conversation_id bigint [not null]
  seq int [not null, note: '대화 안에서 몇 번째 말인지']
  request_id uuid [unique, note: '사용자 턴 전송 ID · 재전송 시 중복 저장 방지 (NPC 턴은 NULL)']
  speaker varchar(10) [not null, note: 'USER · NPC']
  input_type varchar(10) [note: 'VOICE · TEXT']
  stt_raw_text text [note: 'STT 원본']
  text text [not null, note: '보낸 문장 / NPC 대사']
  guard_abusive boolean [note: 'AI 무례 판정값 그대로 · NULL은 판정 못 함 (NPC 턴은 NULL)'] // 추가
  guard_error_code varchar(30) [note: '판정 못 한 이유 · empty · unparsed · timeout · provider_unavailable · provider_limit'] // 추가
  guard_source varchar(10) [note: 'local · llm · 로컬 판정기를 켰을 때만'] // 추가
  guard_score real [note: '로컬 판정기 점수 0~1 (확률 아님) · 로컬 판정기를 켰을 때만'] // 추가
  rude_counted boolean [not null, default: false, note: '무례 횟수에 넣었는지 (판정값과 게임 처리를 따로 기록)'] // 추가
  meaning_ko text [note: '뜻 보기']
  glossary jsonb [note: '단어 호버 뜻']
  suggest_words jsonb [note: '추천 단어 3개']
  hint_text text [note: '힌트 추천 문장']
  hint_opened_at timestamptz [note: '힌트 사용 기록']
  audio_path varchar(255) [note: '내 음성 · MVP에서는 저장하지 않음 (보관 정책 [미정])']
  npc_audio_key varchar(100) [note: 'NPC 턴 TTS 음성 파일 키 · 다시 듣기용, 보관 기간 [미정]']
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [not null, default: `now()`]

  indexes {
    (conversation_id, seq) [unique]
  }

  Note: '발화 턴'
}
```

- `guard_*` 네 칸은 AI 워커 `/v1/judge` 응답의 `guard`를 그대로 옮깁니다([AI API 명세](ai-worker.md) 2.2절). 판정 품질과 로컬 판정기의 호출 감소를 잴 때 씁니다.
- API의 `userTurn.rude`는 `rude_counted`입니다. `guard_abusive`가 `NULL`이면 `rude_counted`는 `false`입니다.

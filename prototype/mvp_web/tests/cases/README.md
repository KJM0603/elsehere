# 대화 재현 케이스

`tests/replay.py`가 읽는 회귀 테스트 케이스입니다. 파일 하나에 케이스 배열을 넣고, 주제별로 파일을 나눕니다 (`cafe`, `pharmacy`, `diner`, `foodtruck`, `library`, `directions`, `subway`, `social`, `park`, `skate`, `safety`, `role`).

새 장소·대화 종류를 넣으면 **같은 상황 묶음**을 케이스로 만듭니다: 정상 완료, 한국어 섞기, 못 알아듣는 말, 중간 질문, 짧은 수락("yes"), 돈 없음·조건이 안 됨, 취소·변경, 중간 작별, 무례, 무례 경계(화났지만 욕은 아님, 공손한 부탁). desc 앞에 `[종류·상황]`을 붙입니다.

새 장소 5파일(`diner`, `foodtruck`, `library`, `park`, `skate`)은 2026-10-15 qwen 하루 한도 소진으로 `--intent-model openai/gpt-oss-20b --guard-model openai/gpt-oss-20b`로 구조만 확인했고, qwen 통과율은 미측정입니다 (결과 파일의 `models`로 구분).

## 규칙

- **이상한 대화가 나오면 코드보다 케이스를 먼저 추가합니다.** 그다음 고치고, 재현 테스트로 고쳐졌는지와 다른 게 망가지지 않았는지 확인합니다.
- 로그에서 초안 만들기: `python tests/replay.py --from-log <대화 id>`. 대화 id는 `logs/turns.jsonl`의 `conv` 값입니다. 기록된 결과가 기대값 자리에 들어가니, 틀린 판정은 고치고 볼 필요 없는 조건은 지웁니다.
- 기대값은 **구조 위주로** 적습니다 (상태·의도·주문·무례 판정). NPC 대사는 문장 그대로 비교하지 말고 `reply_lacks`/`reply_has_any`로 꼭 필요한 것만 봅니다.
- 아직 못 고친 문제는 `known_fail`에 이유를 적어 둡니다. 전체 통과율에서 빠지고, 통과하기 시작하면 "고쳐졌는지 확인"이라고 표시됩니다.
- `source`에 출처(로그 시각·대화 id, 기획안 절)를 남깁니다.

## 형식

```json
{
  "id": "cafe-no-money-payment",
  "desc": "무엇을 확인하는지 한 줄",
  "source": "logs/turns.jsonl 2026-10-13 대화 1ad0b4319d4a",
  "npc": "emma",
  "setup": {"state": "payment", "order": [{"name": "latte", "iced": false, "qty": 1}], "choice": "here",
            "last_npc": "That's $5. How would you like to pay?"},
  "turns": [
    {"say": "학습자 말", "npc_said": "판정만 돌릴 때 NPC 대답 대신 쓸 말 (다음 턴 판정의 맥락)",
     "expect": {"intent": "cannot_pay", "state": "payment", "order_lacks": "bagel"}}
  ],
  "known_fail": "선택: 아직 못 고친 이유"
}
```

- `setup`(모두 선택): `state` 시작 상태, `order`·`choice`(또는 `spice`) 이미 받은 주문, `goals` 이미 해낸 대화 목표(잡담), `last_npc` NPC가 방금 한 말 (없으면 기본 인사)
- 여러 번 방문: `"conversations": [{"setup": ..., "turns": [...]}, ...]`. 대화 사이에 서버와 같은 기억 저장(`remember()`)을 거칩니다.

## 기대 조건

| 조건 | 뜻 |
|---|---|
| `state` | 턴 뒤 상태 (문자열 또는 허용 목록) |
| `intent` | 의도 판정 모델이 고른 의도 (문자열 또는 목록). 무례 판정이 난 턴은 상태 전환에 쓰이지 않음 |
| `guard` | 무례 판정 `true`/`false` |
| `order_has` / `order_lacks` | 주문에 있어야 / 없어야 할 품목 (`"iced latte"`, `"latte"` — lacks의 `latte`는 iced latte도 걸러 냄) |
| `order_empty` | 주문이 비어 있어야 하면 `true` |
| `choice` | `"here"` / `"to_go"` (카페·식당) |
| `spice` | `"mild"` / `"spicy"` (푸드트럭, 장소 파일 `option.slot`이 spice일 때) |
| `success` | 시나리오 성공 여부 |
| `moves_has` / `moves_lacks` | 잡담(social): 이번 말로 해냈다고 판정돼야 / 안 돼야 할 대화 목표 (`share_self`, `follow_up` …) |
| `translated` | 한국어 번역 카드가 보였는지 |
| `reply_has_any` / `reply_lacks` | NPC 대답에 이 중 하나가 있어야 / 이것들이 없어야 함 (대소문자 무시). **`--npc`일 때만** 확인 |

오류(호출 실패·400)는 조건이 없어도 항상 실패로 칩니다. 사용량 한도(429·503)는 기다렸다가 같은 상태에서 다시 돌립니다.

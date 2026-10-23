# AI API 명세 — 담당별 구분안 (합의용 초안)

AI 워커의 API를 **음성 인식(STT)·무례 판정**과 **대화 AI**로 나눠 다시 정리한 초안입니다.
지금 코드 기준 계약은 [AI API 명세](ai-worker.md)이고, 이 문서는 그 위에서 **바꾸자는 것**을 담습니다. 합의되면 코드를 고치고 이 내용을 `ai-worker.md`에 합친 뒤 이 파일은 지웁니다.

- 표시: **[현행]** 지금 코드와 같음 · **[변경]** 지금 있는 것을 바꿈 · **[신설]** 새로 만듦 · **[조정]** 팀원과 정해야 함
- 바뀌지 않는 원칙: 워커는 상태를 저장하지 않고, AI가 돌려주는 의도·판정은 제안이며, Unity는 워커를 직접 부르지 않습니다(모든 호출은 Spring을 거침).
- 맞춰 본 문서: [MVP API 명세](mvp-api.md)(오류 코드 1.5절, CONV-02·03), [ERD](../erd.dbml)(`turns`·`ai_requests`·`user_consents`), [`ai/feedback` 계약 0.3.0](../../ai/feedback/schemas/feedback.input.schema.json), [AI API 명세](ai-worker.md). 백엔드의 대화·AI 호출 코드와 Unity의 녹음 코드는 아직 없어 코드와는 대조하지 못했습니다. 어긋난 곳은 6절에 모았습니다.

## 0. 담당 구분

| 영역 | 엔드포인트 | 담당 | 코드 |
|---|---|---|---|
| **A. 음성 인식** | `POST /v1/stt` | 이정훈 | `services.stt`, `llm.transcribe` → `app/stt.py`로 분리 |
| **A. 무례 판정** | `POST /v1/guard` [신설] | 이정훈 | `services.judge` 안의 `guard()`, `guard_local.py` → `app/guard.py`로 분리 |
| B. 대화 AI | `/v1/judge`(의도·번역), `/v1/npc/reply`, `/v1/audio/{id}`, `/v1/tts`, `/v1/hint`, `/v1/suggest`, `/v1/meaning`, `/v1/memory` | 임다빈 | `services.py`, `npc.py`, `tts.py`, `prompts.py` |
| B. 피드백 | `/v1/feedback` | 임다빈 | `feedback_bridge.py`, `ai/feedback` |
| 공통 | 인증·추적 헤더·오류 형식·`usage`·`/health` | 함께 (바꿀 때 양쪽 합의) | `main.py`, `llm.py`, `config.py`, `llm_profiles.json` |

**경계 규칙**

1. 각 영역은 자기 엔드포인트의 요청·응답·오류 코드·시간 상한·`usage.step`을 책임집니다. 다른 영역 칸을 바꿀 때는 그 담당의 리뷰를 받습니다.
2. 영역 사이의 데이터는 **Spring을 거쳐** 오갑니다. 워커 안에서 한 영역의 엔드포인트가 다른 영역의 결과를 기다리지 않습니다(전환 기간의 `/v1/judge`만 예외, 2.2절).
3. 모델 구성(`llm_profiles.json`)에서 `stt`·`guard` 역할은 A, 나머지 역할은 B가 정합니다.

**두 영역이 만나는 곳** — 합의가 필요한 지점은 이 네 곳뿐입니다.

| 지점 | 흐름 | 규칙 |
|---|---|---|
| ① 인식 결과 | STT `text` → Spring(전사 확인) → 판정·대답의 `text` | STT 인식 대상은 영어만이지만, 학습자가 한국어로 말하면 거르거나 번역하지 않고 한글 그대로 넘깁니다(1.2절). B는 한글이 든 입력이 올 수 있다고 가정합니다 |
| ② 행동 묘사 지우기 | 판정·무례 판정 모두 `*...*`를 지운 말을 씀 | 같은 함수(`prompts.strip_actions`)를 씁니다. 바꿀 때는 양쪽 합의 |
| ③ 번역 카드 | 무례 판정 결과 → 번역 카드를 보여 줄지 | `show = english 있음 && guard.abusive === false`. 전환이 끝나면 Spring이 계산합니다(2.2절) |
| ④ 무례 기록 | 무례 판정 결과 → `history[].rude` → `/v1/memory`, 피드백의 `text_status` | `abusive: true`인 줄만 `rude: true` (`null`은 `false`) [현행]. 다음 요청에서 `history`를 다시 만들려면 Spring이 턴마다 판정 결과를 저장해야 합니다(6절 ①). 피드백(`ai/feedback` 0.3.0)에는 무례 칸이 없으므로, 무례한 줄은 `text_status: blocked`로 보내 평가에서 뺍니다(6절 ④) |

## 0.1 한 턴의 흐름 (구분 뒤)

```
CONV-02  녹음 ──▶ POST /v1/stt ──▶ text (전사 확인 화면)                          [A]

CONV-03  text ─┬▶ POST /v1/guard  ──▶ guard.abusive                               [A]
               └▶ POST /v1/judge  ──▶ intent.ids, translation.english             [B]
                    (Spring이 두 요청을 동시에 보내고 둘 다 기다림)
               ──▶ Spring 규칙: 무례 누적·제재, 의도 검증·상태 전환, 번역 카드 show
               ──▶ POST /v1/npc/reply (SSE) ──▶ 대답·음성·추천 단어                [B]
```

- 판정 두 개를 동시에 부르므로 턴 지연은 지금과 같습니다(둘 중 늦은 쪽). 지금도 워커 안에서 동시에 돌고 있습니다.
- 무례 판정 결과가 NPC 대답에 영향을 줄 때(꾸짖기·대화 끝내기)는 Spring 규칙이 `instruction`으로 넘깁니다 [현행].

## 0.2 백엔드 API와의 대응 (A 영역)

B 영역 대응은 [AI API 명세](ai-worker.md) 0절과 같습니다. A 영역만 다시 적습니다.

| 백엔드 API | AI API | 대응 |
|---|---|---|
| CONV-02 음성 인식 (`purpose: TURN`) | `POST /v1/stt` | `sttRawText` ← `text`, `durationMs` ← `audio_s`×1000. `text: ""`이면 `STT_NO_SPEECH`(422) |
| CONV-02 음성 인식 (`purpose: TUTORIAL`) | `POST /v1/stt` | 같음. `scene_words`에 대본 대사의 단어를 넣어 철자를 맞춥니다 |
| CONV-02 녹음 형식·최대 길이 (백엔드 `[미정]`) | `/v1/stt`의 `file` | 3MB 이하, `webm`·`ogg`·`mp4`·`wav`·`mpeg`. Unity는 16kHz 모노 WAV를 제안합니다(1.1절) |
| 1.5 `AUDIO_TOO_LARGE`(413) | `/v1/stt` 413 `audio_too_large` [변경] | 지금 워커는 400 `invalid_request` |
| 1.5 `AUDIO_FORMAT_UNSUPPORTED`(415) | `/v1/stt` 415 `audio_format_unsupported` [변경] | 지금 워커는 모르는 형식을 막지 않고 webm으로 보고 보냄 |
| 1.5 `STT_NO_SPEECH`(422) | `/v1/stt` 200 `text: ""` | [현행] |
| CONV-03 발화 전송 — 무례 | `POST /v1/guard` [신설] | 백엔드 명세에 무례 칸이 없습니다. 누적 규칙은 2.4절로 정했고, 저장 칸은 백엔드와 정합니다(6절 ①) [조정] |
| CONV-03 응답 `conversation` | (Spring 규칙) | 무례 3번째 턴은 오류가 아니라 정상 응답이고, NPC 대답과 함께 `conversation.status`가 끝남으로 바뀝니다(2.4절). `endReason`에 무례 종료를 구분할 값을 둘지 정해야 합니다(6절 ①) [조정] |
| 1.5 `AI_RESTRICTED`(403) | (쓰지 않음) | 무례 누적은 대화 종료로 처리하므로 이 코드를 쓰지 않습니다 |
| 1.5 그 밖의 오류 | 워커 오류 코드 | `provider_limit` → `AI_RATE_LIMITED`, `provider_unavailable` → `AI_TEMPORARILY_UNAVAILABLE` [현행]. 무례 판정 실패는 오류가 아니라 200 안의 `abusive: null`이므로 턴을 실패시키지 않습니다 |
| `ai_requests` 기록 (ERD) | `usage[]` | STT는 `kind: STT`, 무례 판정은 `kind`를 정해야 합니다(6절 ②). STT 사용량은 토큰이 아니라 `audio_s`입니다(6절 ③) |

## 1. A 영역 — 음성 인식

### 1.1 `POST /v1/stt` (multipart) [현행, 오류 코드 두 개만 변경]

| 칸 | 내용 |
|---|---|
| `file` | 녹음 (최대 3MB, 비면 400 `invalid_request`). `audio/webm`·`ogg`·`mp4`·`wav`·`mpeg` |
| `scene_words` | 장면 단어(메뉴·상품·거리 이름, 튜토리얼이면 대본 단어). JSON 배열 또는 쉼표로 구분한 글. 앞에서 30개까지 씀 |

응답:

```json
{"text": "Can I get a muffin?", "latency_s": 0.41, "audio_s": 2.9,
 "usage": [{"step": "stt", "model": "whisper-large-v3-turbo", "audio_s": 2.9, "latency_s": 0.41, "fallback": false}]}
```

| 상황 | 응답 | Spring 처리 |
|---|---|---|
| 정상 | 200, `text`에 인식 결과 | 전사 확인 화면에 보여 줌 |
| 무음 (모델이 프롬프트를 되풀이) | 200, `text: ""` | `STT_NO_SPEECH`, "다시 녹음" 안내 |
| 녹음이 3MB 초과 | 413 `audio_too_large` [변경] (지금 400 `invalid_request`) | `AUDIO_TOO_LARGE` |
| 녹음 형식이 위 목록에 없음 | 415 `audio_format_unsupported` [변경] (지금은 막지 않음) | `AUDIO_FORMAT_UNSUPPORTED` |
| 녹음이 비었거나 `scene_words` 형식 오류 | 400 `invalid_request` | 호출 코드 오류 (`VALIDATION_FAILED`) |
| 공급자 한도·장애 | 429 `provider_limit` / 503 `provider_unavailable` | `AI_RATE_LIMITED` / `AI_TEMPORARILY_UNAVAILABLE`. **대체 모델이 없어 바로 실패합니다** |

Spring이 크기·형식을 먼저 걸러도 되지만, 워커도 같은 코드를 돌려줘 두 곳의 기준이 어긋나지 않게 합니다.

**녹음 규칙 (Unity 쪽)** — 웹 프로토타입에서 쓰던 규칙을 그대로 씁니다. Unity에는 아직 녹음 코드가 없어 구현할 때 이 규칙을 따릅니다. 자동 발화 끝 감지는 하지 않습니다.

- 시작·끝은 사용자가 버튼으로 정합니다. 최대 15초, 무음이 3초 넘게 이어지면 자동으로 끝냅니다.
- 보내기 전에 앞뒤 무음을 자르고, 말이 없는 녹음은 STT를 부르지 않습니다.
- NPC 말이 끝난 뒤에만 듣습니다(말 끊기는 MVP 이후).
- 형식은 **16kHz 모노 16비트 WAV**를 제안합니다. 15초에 약 0.5MB입니다. 흔한 장치 표본율(44.1kHz)에 스테레오로 저장하면 15초에 약 2.6MB라 3MB 상한에 거의 닿습니다. Whisper는 어차피 16kHz로 바꿔 씁니다.

### 1.2 인식 결과의 성질 (B 영역과 Spring이 알아야 할 것)

- **MVP STT의 인식 대상은 영어만입니다.** 한영 혼용 인식은 지원하지 않고, 그 품질을 높이는 작업도 하지 않습니다.
- **다만 한국어로 말하면 받아 적은 그대로(한글) 넘깁니다.** 한국어 발화를 거르거나 "영어로 다시 말해 주세요"로 막지 않습니다(영어로 말했는데 한국어로 잘못 거르면 다시 말해야 하기 때문). 반대로 **영어로 번역해서 내보내지 않습니다** — 번역되면 학습자가 하지 않은 영어가 정상 영어처럼 판정·대답을 통과합니다. 그래서 `text`에 한글이 있으면 B 영역의 번역(`translation`)이 그 줄을 맡습니다.
- 말 반복·더듬기("I, I want...")를 지우지 않는 것을 목표로 합니다. 피드백이 원문 그대로를 볼 수 있게 하기 위해서입니다.
- 장면 단어는 철자를 맞추는 힌트일 뿐, 결과가 그 단어로 제한되지는 않습니다.

### 1.3 인식 모델 교체 [조정]

지금은 외부 API(Groq `whisper-large-v3-turbo`)입니다. 직접 학습한 모델이 미리 정한 관문(영어 WER·메뉴·수량·부정어 오류·번역 둔갑 건수·지연 p95가 모두 API 이하)을 넘으면 바꿉니다.

- **요청·응답 형식은 바뀌지 않습니다.** 바뀌는 것은 `usage[].model`과 `/health`의 `models.stt`뿐입니다. Spring 코드는 고칠 것이 없습니다.
- 로컬 모델이면 음성이 외부로 나가지 않습니다. 동의 화면 문구(외부 음성 인식 서비스로 전송, ERD `user_consents`의 `VOICE`)는 그때 바꿉니다.
- 채택 여부는 **배포 서버 사양**에 달려 있습니다. CPU만이면 4코어 이상에서 발화당 약 3초(지금 API 약 0.4초), GPU가 있으면 0.2초 안팎입니다(학습 서버 H200 기준이라 배포 GPU에서 다시 잼). 인프라 담당에게 EC2의 CPU 코어 수·GPU 유무를 확인해야 합니다.
- CPU가 부족하면 후보로 **대화가 끝난 뒤 피드백용 재인식**이 있습니다(실시간은 API, 직접 학습한 모델은 종료 후). 이 경우 `/v1/stt`에 `purpose`(`realtime`·`review`)를 두거나 별도 주소를 둡니다. 녹음을 대화 끝까지 보관해야 하므로 음성 보관 동의(백엔드 `[미정]`)와 함께 정합니다.

## 2. A 영역 — 무례 판정

### 2.1 `POST /v1/guard` [신설]

학습자 한 줄이 무례한지(욕설·위협·모욕·조롱·하대) 판정합니다. 지금 `/v1/judge`의 `guard` 칸과 **같은 판정을 따로 떼어 낸 것**이며, 판정 결과의 형식은 그대로입니다.

요청:

| 칸 | 형식 | 뜻 |
|---|---|---|
| `npc` | 공통 객체 (필수) | `name`·`role`·`facts`를 판정 프롬프트에 씀 |
| `history` | 줄 목록 (최대 40줄) | 판정은 **마지막 4줄**만 봅니다. 로컬 판정기는 마지막 NPC 줄 하나 |
| `text` | 문자열 (필수, 최대 500자, 공백만이면 400) | 학습자가 보낸 말 (CONV-03의 `text`) |

응답:

```json
{
  "text": "one latte please",
  "dropped": false,
  "guard": {"abusive": false, "error": null, "error_code": null},
  "usage": [{"step": "guard", "model": "gpt-6-luna", "input_tokens": 230, "output_tokens": 1, "latency_s": 0.9, "fallback": false}]
}
```

| 칸 | 규칙 |
|---|---|
| `text` | 행동 묘사(`*...*`)를 지운 말. `/v1/judge`의 `text`와 같은 값 |
| `dropped` | `true`면 행동 묘사만 있었던 것. 모델을 부르지 않고 `guard: null`, `usage: []` |
| `guard` | 아래 표. **판정이 실패해도 HTTP 200**이고 `abusive: null`과 `error_code`로 알립니다 |

**`guard` — 판정 결과** [현행, 형식 그대로]

| `abusive` | `error_code` | 뜻 | Spring 처리 |
|---|---|---|---|
| `true` | `null` | 무례 | 무례 누적 |
| `false` | `null` | 무례 아님 | — |
| `null` | `empty` | 판정 모델이 빈 답을 냄 | **무례로 세지 않음.** 대화 계속. 기록에 남김 |
| `null` | `unparsed` | yes/no가 아닌 답 (심한 말에 모델이 거절하는 경우 등) | 위와 같음 |
| `null` | `timeout` | 시간 상한 초과 (2.3절) | 위와 같음 |
| `null` | `provider_unavailable` / `provider_limit` | 공급자 실패 | 위와 같음 |

**`null`을 `false`나 `true`처럼 다루지 마세요.** 턴 기록에는 `null`과 `error_code`를 그대로 남깁니다.

**로컬 판정기를 켰을 때** [현행, 기본 꺼짐] — `GUARD_LOCAL_MODEL`을 주면 한글이 든 입력은 직접 학습한 KcELECTRA가 먼저 점수를 내고, 확신 구간(`score ≥ t_hi` 무례, `score ≤ t_lo` 아님)은 판정용 LLM을 부르지 않고 끝냅니다. 그 사이 점수·한글 없는 입력·로컬 실패는 LLM이 판정합니다. 이때만 `guard`에 칸 세 개가 붙습니다.

```json
"guard": {"abusive": true, "error": null, "error_code": null, "source": "local", "score": 0.9912, "local_error": null}
```

| 칸 | 뜻 |
|---|---|
| `source` | `local`(로컬이 판정, `usage`에 `guard` 단계 없음) 또는 `llm` |
| `score` | 로컬 점수(0~1, 확률 아님). 한글이 없거나 로컬이 실패했으면 `null` |
| `local_error` | 로컬 판정기 오류 (이때 판정은 LLM으로 이어 감) |

기록에는 `source`와 `score`를 함께 남겨 주세요(LLM 호출 감소와 자동 구간 품질을 이것으로 셉니다). 서비스에서 켜는 것은 학습에 쓰지 않은 보정 데이터로 기준값을 고르고 미리 정한 관문(품질은 LLM 단독과 비슷하면서 판정용 LLM 호출 25% 이상 감소)을 넘은 뒤입니다.

### 2.2 `/v1/judge`의 `guard` 칸 — 전환 [변경]

`/v1/guard`가 생기면 `/v1/judge`는 **의도와 번역만** 맡습니다. Spring이 옮기는 동안 깨지지 않게 두 단계로 바꿉니다.

| 단계 | `/v1/judge` | `translation.show` | Spring |
|---|---|---|---|
| 1. 전환 기간 | 지금처럼 `guard` 칸을 채움 (내부에서 2.1절과 같은 함수를 부름) | 지금처럼 워커가 계산 | `/v1/guard`로 옮겨 감. 옮긴 뒤에는 `judge.guard`를 읽지 않음 |
| 2. 정리 | `guard` 칸을 뺌. 판정용 LLM을 부르지 않음 | 칸을 빼거나 늘 `null` | `show = english 있음 && guard.abusive === false`를 Spring이 계산 |

- 2단계 전까지 Spring이 `/v1/guard`와 `/v1/judge`를 둘 다 부르면 **판정용 LLM이 두 번 불립니다**(크레딧 두 배). 그래서 Spring이 `/v1/guard`로 옮기는 MR과 워커의 2단계 MR을 같이 병합합니다 [조정: Spring].
- Spring이 아직 `/v1/judge`를 부르는 코드가 없다면 1단계를 건너뛰고 처음부터 2단계로 붙입니다.

### 2.3 시간 상한 [변경]

| 변수 | 기본 | 적용 |
|---|---|---|
| `GUARD_BUDGET_S` [신설] | 5초 | `/v1/guard` 전체(로컬 + LLM 재시도·대체 모델). 넘으면 `abusive: null`, `error_code: timeout`. 지금은 `JUDGE_BUDGET_S`를 함께 씀 |
| `HEDGE_AFTER_S` | 3초 | [현행] 판정 호출이 이만큼 답이 없으면 같은 요청을 하나 더 보냄 |

### 2.4 판정 기준과 Spring 규칙

- 판정은 **말 자체**만 봅니다(라벨 가이드 v1.1). 누가 먼저 잘못했는지는 보지 않습니다.
- 이진 판정이라 위협·성희롱 같은 **세부 유형은 구분하지 않습니다.**
- 영어 입력도 판정합니다(LLM). 로컬 판정기는 한글이 든 입력만 맡습니다.

**무례 누적 규칙 (Spring)** — 웹 프로토타입 규칙(`RUDE_LIMIT = 3`)을 그대로 옮깁니다.

| `guard.abusive` | 이번 턴 | NPC 대답 (`/v1/npc/reply`의 `instruction`) | 대화 |
|---|---|---|---|
| `true`, 대화 안에서 1·2번째 | 무례 수 +1. **의도(`intent.ids`)를 적용하지 않고** 상태·미션·금액을 그대로 둠 | 무례하다고 차분하지만 분명하게 지적 (1~2문장) | 계속 |
| `true`, 3번째 | 무례 수 +1, 의도 적용 안 함 | 더는 이야기하지 않겠다며 떠나 달라고 말함 (1~2문장) | **끝남** (정상 응답, 오류 아님) |
| `false` | 의도를 검증해 적용 [현행] | 평소대로 | 계속 |
| `null` (판정 못 함) | 무례로 세지 않음. 의도는 평소대로 적용 | 평소대로 | 계속 |

- 무례 수는 **대화 하나** 안에서 셉니다. 새 대화는 0부터 시작합니다.
- 대화가 끝난 이유를 따로 셀 수 있게 `endReason`에 무례 종료 값을 둘지 백엔드와 정합니다(6절 ①).
- NPC 대답 지시문은 프로토타입 문구를 쓰고, 문구는 B 영역이 관리합니다.

**정당방위 (예외 규칙)** [조정: 기획·Spring] — 판정기는 말 자체만 보므로, NPC가 먼저 학습자에게 피해를 준 장면(예: NPC가 커피를 쏟고 20달러로 넘어가려 함)에서 학습자가 화를 내면 무례로 판정될 수 있습니다. 이건 판정기가 틀린 것이 아니라 게임 규칙으로 봐줄 상황입니다.

- 장면 정의(장소 데이터)에서 "NPC가 잘못한 상태"를 표시해 둡니다. 예: 커피 쏟기 사건 장면의 `npc_at_fault: true`인 상태.
- Spring은 그 상태에서 받은 `abusive: true`를 **무례 수에 넣지 않고**, NPC가 꾸짖는 대신 사과·수습하게 `instruction`을 줍니다.
- 지금 장면 중에 이런 사건 장면이 없으면 표시할 곳도 없으므로, 사건 장면을 만들 때 함께 넣습니다.

## 3. B 영역 — 대화 AI (바뀌는 것만)

아래 외에는 [AI API 명세](ai-worker.md) 2.2·2.3~2.8절 그대로입니다.

| 엔드포인트 | 바뀌는 것 |
|---|---|
| `POST /v1/judge` | 의도·번역만 (2.2절의 전환 단계). 요청 형식은 그대로 |
| `/v1/memory` | 없음. `history[].rude`는 `/v1/guard` 결과로 채움 (0절 ④) |
| `/v1/feedback` | 계약 변경 없음. 무례한 줄(`abusive: true`)은 `text_status: blocked`로 보내 평가에서 뺌 (6절 ④) |
| NPC 대답 지시문 | 무례 1·2번째 지적, 3번째 대화 끝내기, 정당방위 사과 문구 (2.4절) |
| 나머지 | 없음 |

## 4. 공통 (함께 관리)

- 인증(`X-Internal-Token`)·추적 헤더·HTTP 오류 형식·`usage` 형식은 [현행]입니다.
- `usage[].step`의 담당: `stt`·`guard`는 A, `intent`·`translate`·`npc`·`hint`·`suggest`·`meaning`·`memory`는 B, `feedback`은 `ai/feedback`.
- `/health` [현행]: `models.stt`·`models.guard`·`guard_local`은 A가, 나머지는 B가 책임집니다.
- 자동 테스트: 실제 STT·LLM 호출 없이 가짜 공급자로 돕니다. A 영역 테스트는 `tests/test_stt.py`·`tests/test_guard.py`로 나눕니다.

## 5. 정할 것

결정된 것은 이 초안의 본문에 이미 반영했습니다. 남은 것은 해당 담당과 MR 댓글로 정합니다.

| # | 무엇을 | 누구와 | 상태 |
|---|---|---|---|
| 1 | 판정을 엔드포인트로 나눌지 | AI | **결정:** `/v1/guard`로 나눔 |
| 2 | 전환 방법 (2.2절) | Spring | 제안: Spring MR과 워커 2단계 MR을 같이 병합. Spring 코드가 아직 없으면 처음부터 2단계 |
| 3 | `translation.show` 계산 위치 | AI | **결정:** 전환 뒤 Spring이 계산 |
| 4 | 무례 누적 규칙 | AI·기획 | **결정:** 한 대화에서 3번째에 NPC가 대화를 끝냄, 1·2번째는 지적만 (2.4절). `AI_RESTRICTED`는 쓰지 않음 |
| 4-1 | 무례 결과 저장 칸·대화 종료 이유 값 | Spring | 제안: 6절 ① |
| 5 | 정당방위 장면 표시 | 기획·Spring | 제안: 장소 데이터의 상태에 "NPC 잘못" 표시 (2.4절). 사건 장면을 만들 때 |
| 6 | 튜토리얼 STT의 `scene_words` | Unity·Spring | **결정:** 대본 대사의 단어를 넘김 |
| 7 | 배포 서버 CPU 코어 수·GPU 유무 | 인프라 | 확인 필요 (1.3절) |
| 8 | 피드백용 재인식과 음성 보관 | Spring·임다빈 | 7번 답을 보고 필요할 때만 |
| 9 | 코드 파일 분리 (`app/stt.py`·`app/guard.py`, 테스트 분리) | AI | **결정:** `/v1/guard` 워커 MR에서 함께 |
| 10 | 한 턴의 AI 호출 기록 (`ai_requests`) | Spring | 제안: 6절 ② |
| 11 | STT 사용량 단위 | Spring | 제안: 6절 ③ |
| 12 | 무례한 줄의 피드백 처리 | 임다빈 | **결정:** `text_status: blocked`로 보내 평가에서 뺌 |
| 13 | 녹음 오류 코드·형식 | Unity·Spring | **결정:** 워커가 413·415를 돌려주고, Unity는 16kHz 모노 WAV·최대 15초·무음 3초 자동 종료 |

## 6. 백엔드 명세·ERD·피드백 계약과 어긋난 곳

| # | 어디 | 어긋남 | 제안 |
|---|---|---|---|
| ① | ERD `turns` | 무례 판정 결과도 번역(`english`)도 저장할 칸이 없습니다. 다음 요청의 `history[].rude`·`english`를 DB에서 다시 만들 수 없습니다 | `turns`에 `abusive`(null 허용)·`guard_error_code`·`guard_source`·`guard_score` 추가 (번역 칸은 B 영역과 함께). 무례 수는 `conversations`에 두거나 `turns`에서 셈. 무례 3번째로 끝난 대화를 구분하려면 `end_reason`에 값 추가(예: `NPC_ENDED_RUDE`) |
| ② | ERD `ai_requests` | `(request_id, kind)`가 유니크이고 `kind`는 `STT`·`LLM`·`TTS`·`FEEDBACK`뿐입니다. 한 턴에 판정(`LLM`)과 NPC 대답(`LLM`)을 같은 `request_id`로 넣으면 지금도 겹치고, 무례 판정을 따로 부르면 하나 더 겹칩니다 | `kind`를 엔드포인트 단위로 나누거나(`GUARD`·`JUDGE`·`NPC` 등), 한 턴의 LLM 호출을 한 행으로 합쳐 `usage[]`를 더해 넣음. 무례 판정은 로컬이 판정하면 토큰이 0이므로 행을 만들지 않아도 됨 |
| ③ | ERD `ai_requests` | 토큰 칸만 있습니다. STT는 토큰이 아니라 음성 길이(`usage[].audio_s`)로 사용량을 알려 줍니다 | `audio_ms` 칸 추가, 또는 STT 차감 규칙(초당 토큰 환산)을 정함. 튜토리얼 STT 포함 여부(백엔드 `[미정]`)와 함께 |
| ④ | `ai/feedback` 0.3.0 | 입력에 무례 칸이 없고, 발화 상태 `text_status`에 `blocked`가 있습니다 | **결정:** 무례한 줄(`abusive: true`)은 `blocked`로 보내 평가·인용에서 뺌. 판정 못 한 줄(`null`)은 `final` |
| ⑤ | 백엔드 1.5 오류 코드 | `AUDIO_TOO_LARGE`(413)·`AUDIO_FORMAT_UNSUPPORTED`(415)가 있는데 워커는 400을 주거나 막지 않습니다 | 1.1절대로 워커가 413·415를 돌려줌 [변경] |
| ⑥ | 백엔드 CONV-02 `[미정]` 녹음 형식·최대 길이 | Unity 녹음 코드가 아직 없어 형식이 정해지지 않았습니다 | 1.1절: 16kHz 모노 WAV, 최대 15초, 3MB 상한 |

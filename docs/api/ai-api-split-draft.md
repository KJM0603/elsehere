# AI API 명세 — 담당별 구분안 (합의용 초안)

AI 워커의 API를 **음성 인식(STT)·무례 판정**과 **대화 AI**로 나눠 다시 정리한 초안입니다.
코드 기준 계약은 [AI API 명세](ai-worker.md)이고, 이 문서는 담당 구분과 아직 정해야 할 것을 담습니다. 합의되면 이 내용을 `ai-worker.md`에 합치고 이 파일은 지웁니다.

- 표시: **[현행]** dev 코드와 같음 · **[변경]** 지금 있는 것을 바꿈 · **[신설]** 새로 만듦 · **[조정]** 팀원과 정해야 함
- 바뀌지 않는 원칙: 워커는 상태를 저장하지 않고, AI가 돌려주는 의도·판정은 제안이며, Unity는 워커를 직접 부르지 않습니다(모든 호출은 Spring을 거침).
- 관련 문서: [AI용 요구사항 명세서](../A305_기획안/04_AI용_요구사항명세서.md)(REQ-10·12·20·21, T-07·08·10·19·35), [MVP 기능 명세서](../A305_기획안/05_MVP_기능명세서.md)(F-24·F-30), [MVP API 명세](mvp-api.md)(1.5절 오류 코드, CONV-02·03), [ERD](../erd.dbml), [`ai/feedback` 계약 0.3.0](../../ai/feedback/schemas/feedback.input.schema.json), [무례 처리 합의안](rudeness-handling.md)

## 0. 담당 구분

| 영역 | 엔드포인트 | 담당 | 코드 |
|---|---|---|---|
| **A. 음성 인식** | `POST /v1/stt` | 이정훈 | `app/stt.py` |
| **A. 무례 판정** | `POST /v1/guard` [신설] | 이정훈 | `app/guard.py`, `app/guard_local.py` |
| B. NPC 대화 | `/v1/npc/reply`, `/v1/audio/{id}` | 김은지 | `app/npc.py`, `app/prompts.py`(NPC 지시문) |
| B. 피드백·기억 | `/v1/feedback`, `/v1/memory` | 임다빈 | `app/feedback_bridge.py`, `ai/feedback`, `services.memory` |
| B. 그 밖의 대화 보조 | `/v1/judge`(의도·번역), `/v1/hint`, `/v1/suggest`, `/v1/meaning`, `/v1/tts` | [조정] | `app/services.py`, `app/tts.py` |
| 공통 | 인증·추적 헤더·오류 형식·`usage`·`/health` | 함께 (바꿀 때 관련 담당 합의) | `app/main.py`, `app/llm.py`, `app/config.py`, `llm_profiles.json` |

**경계 규칙**

1. 각 영역은 자기 엔드포인트의 요청·응답·오류 코드·시간 상한·`usage.step`을 책임집니다. 다른 영역 칸을 바꿀 때는 그 담당의 리뷰를 받습니다.
2. 영역 사이의 데이터는 **Spring을 거쳐** 오갑니다. 워커 안에서 한 영역의 엔드포인트가 다른 영역의 결과를 기다리지 않습니다.
3. 모델 구성(`llm_profiles.json`)에서 `stt`·`guard` 역할은 A, 나머지 역할은 B가 정합니다.

**영역이 만나는 곳**

| 지점 | 흐름 | 규칙 |
|---|---|---|
| ① 인식 결과 | STT `text` → Spring(전사 확인) → 판정·대답의 `text` | 한국어로 말하면 거르거나 번역하지 않고 한글 그대로 넘깁니다(1.2절). B는 한글이 든 입력이 올 수 있다고 가정합니다 |
| ② 행동 묘사 지우기 | 의도·무례 판정 모두 `*...*`를 지운 말을 씀 | 같은 함수(`prompts.strip_actions`)를 씁니다. 바꿀 때는 양쪽 합의 |
| ③ 번역 카드 | `/v1/judge`의 `translation.english` + `/v1/guard`의 `abusive` | Spring이 `english 있음 && abusive === false`일 때만 보여 줍니다 |
| ④ 무례 기록 | 무례 판정 결과 → `history[].rude` → `/v1/memory`, 피드백의 `text_status` | 무례 횟수에 넣은 줄만 `rude: true`. 피드백에는 무례한 줄을 `text_status: blocked`로 보내 평가에서 뺍니다(6절 ④) |

## 0.1 한 턴의 흐름

```
CONV-02  녹음 ──▶ POST /v1/stt ──▶ text (전사 확인 화면)                          [A]

CONV-03  text ─┬▶ POST /v1/guard  ──▶ guard.abusive                               [A]
               └▶ POST /v1/judge  ──▶ intent.ids, translation.english             [B]
                    (Spring이 두 요청을 같은 text·history로 동시에 보내고 둘 다 기다림)
               ──▶ Spring 규칙: 무례 누적·퇴장, 의도 검증·상태 전환, 번역 카드
               ──▶ POST /v1/npc/reply (SSE) ──▶ 대답·음성·추천 단어                [B]
```

- 판정 두 개를 동시에 부르므로 턴 지연은 둘 중 늦은 쪽입니다.
- 무례 판정 결과가 NPC 대답에 영향을 줄 때(지적·퇴장)는 Spring 규칙이 `instruction`으로 넘깁니다 [현행].

## 0.2 백엔드 API와의 대응 (A 영역)

B 영역 대응은 [AI API 명세](ai-worker.md) 0절과 같습니다.

| 백엔드 API | AI API | 대응 |
|---|---|---|
| CONV-02 음성 인식 (`purpose: TURN`) | `POST /v1/stt` | `sttRawText` ← `text`, `durationMs` ← `audio_s`×1000. `text: ""`이면 `STT_NO_SPEECH`(422) [현행] |
| CONV-02 음성 인식 (`purpose: TUTORIAL`) | `POST /v1/stt` | 같음. `scene_words`에 대본 대사의 단어를 넣어 철자를 맞춥니다 |
| CONV-02 녹음 형식·최대 길이 (백엔드 `[미정]`) | `/v1/stt`의 `file` | 워커 제한은 3MB 이하·6개 형식(1.1절). Spring은 보내기 전에 크기·형식으로 413·415를 먼저 주고 `Content-Type`을 붙여 보냄. 15초는 Unity 녹음 규칙이 맡음 |
| 1.5 `AUDIO_TOO_LARGE`(413) | `/v1/stt` 413 `audio_too_large` | 크기(3MB)만 봅니다 [현행]. 길이는 STT 뒤에야 알 수 있어 서버에서 막지 않고 Unity 녹음 규칙(15초)에 맡김 |
| 1.5 `AUDIO_FORMAT_UNSUPPORTED`(415) | `/v1/stt` 415 `audio_format_unsupported` | [현행] |
| 1.5 `STT_NO_SPEECH`(422) | `/v1/stt` 200 `text: ""` | [현행] |
| CONV-03 발화 전송 — 무례 | `POST /v1/guard` [신설] | Spring 처리는 [무례 처리 합의안](rudeness-handling.md). 응답 `userTurn.rude`·`conversation.rudeCount`·`rudeLimit`, 종료 `ENDED_BY_NPC`·`endReason: RUDE` (6절 ①) |
| 1.5 `AI_RESTRICTED`(403) | (쓰지 않음) | 무례 누적은 대화 종료로 처리합니다 |
| 1.5 그 밖의 오류 | 워커 오류 코드 | `provider_limit` → `AI_RATE_LIMITED`, `provider_unavailable` → `AI_TEMPORARILY_UNAVAILABLE` [현행]. 무례 판정 실패는 오류가 아니라 200 안의 `abusive: null`이라 턴을 실패시키지 않습니다 |
| `ai_requests` 기록 (ERD) | `usage[]` | `kind`는 기능별, 한 행 = 워커 호출 한 번(`usage[]` 토큰을 더함), STT는 `audio_ms` (6절 ②·③) |

## 1. A 영역 — 음성 인식

### 1.1 `POST /v1/stt` (multipart) [현행]

| 칸 | 내용 |
|---|---|
| `file` | 녹음. 파일 부분의 `Content-Type`이 `audio/webm`·`audio/ogg`·`audio/mp4`·`audio/wav`·`audio/x-wav`·`audio/mpeg` 중 하나(`;codecs=...` 같은 매개변수는 붙어도 됨). 3MB 이하 |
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
| 녹음이 3MB 초과 | 413 `audio_too_large` | `AUDIO_TOO_LARGE` |
| 형식이 위 목록에 없음, `Content-Type` 없음(`application/octet-stream` 포함) | 415 `audio_format_unsupported`. STT 공급자를 부르지 않음 | `AUDIO_FORMAT_UNSUPPORTED` |
| 녹음이 비었거나 `scene_words` 형식 오류 | 400 `invalid_request` | 호출 코드 오류 (`VALIDATION_FAILED`) |
| 공급자 한도·장애 | 429 `provider_limit` / 503 `provider_unavailable` | `AI_RATE_LIMITED` / `AI_TEMPORARILY_UNAVAILABLE`. **대체 모델이 없어 바로 실패합니다** |

- Spring은 녹음을 넘길 때 파일 부분에 받은 `Content-Type`(예: `audio/wav`)을 그대로 붙입니다.

**녹음 규칙 제안 (Unity)** [조정: Unity·백엔드] — 웹 프로토타입에서 쓰던 규칙입니다. 백엔드 CONV-02와 기능 명세 F-24의 녹음 형식·최대 길이(`[미정]`)를 정할 때 기준으로 씁니다.

- 시작·끝은 사용자가 버튼으로 정합니다. 최대 15초, 무음이 3초 넘게 이어지면 자동으로 끝냅니다. 자동 발화 끝 감지는 하지 않습니다.
- 보내기 전에 앞뒤 무음을 자르고, 말이 없는 녹음은 STT를 부르지 않습니다.
- NPC 말이 끝난 뒤에만 듣습니다(말 끊기는 MVP 이후).
- 형식은 **16kHz 모노 16비트 WAV**(`audio/wav`)입니다. 15초에 약 0.5MB입니다. 44.1kHz 스테레오로 저장하면 15초에 약 2.6MB라 3MB 상한에 거의 닿습니다. Whisper는 어차피 16kHz로 바꿔 씁니다.
- 튜토리얼(`purpose: TUTORIAL`)에도 같은 규칙을 쓸지 함께 정합니다(기능 명세 F-15).

### 1.2 인식 결과의 성질 (B 영역과 Spring이 알아야 할 것)

- **한영 혼용 발화도 받아 적습니다.** Whisper 프롬프트에 한영 혼합 예시를 주어 영어는 영어로, 한국어는 한글로 적습니다(REQ-10·T-08, F-24 "언어를 따로 고르지 않는다").
- **한국어 발화를 거르거나 영어로 번역하지 않습니다.** 영어로 말했는데 한국어로 잘못 거르면 다시 말해야 하고, 번역되면 학습자가 하지 않은 영어가 정상 영어처럼 판정·대답을 통과합니다. `text`에 한글이 있으면 `/v1/judge`의 번역(`translation`)이 그 줄을 맡습니다.
- 말 반복·더듬기("I, I want...")를 지우지 않는 것을 목표로 합니다. 피드백이 원문 그대로를 볼 수 있게 하기 위해서입니다.
- 장면 단어는 철자를 맞추는 힌트일 뿐, 결과가 그 단어로 제한되지는 않습니다.

### 1.3 직접 학습한 STT 모델의 쓰임 — 대화 종료 뒤 피드백용 재인식

**실시간 인식은 외부 API(Groq `whisper-large-v3-turbo`)를 그대로 씁니다.** 배포 서버는 CPU 4코어·GPU 없음이고 Spring·DB와 함께 쓰는데, CPU에서 도는 직접 학습 모델(small 미세조정)은 4스레드에서 발화당 약 2.6초(p95 약 2.8~3.3초, 학습 서버 CPU에서 잰 값)라 API(약 0.4초)보다 2초 넘게 느리기 때문입니다.

**직접 학습한 모델은 대화가 끝난 뒤 피드백용으로 녹음을 다시 받아 적는 데 씁니다** [신설]. 실시간 API보다 학습자의 즉흥 영어와 말 반복·더듬기를 잘 남기는 것이 목적입니다.

- 워커: `/v1/stt`에 `purpose`(`realtime` 기본·`review`)를 두고, `review`면 로컬 모델로 받아 적습니다. 요청·응답 형식은 같고 `usage[].model`만 다릅니다. 외부로 음성을 보내지 않습니다.
- 시간: 발화당 약 2.6초라 10발화 대화면 약 30초입니다. 종료 화면을 기다리게 하지 않도록 백그라운드에서 돌리고, 피드백 생성(`FEEDBACK_TIMEOUT_S` 60초)과 순서를 맞춰야 합니다 [조정: 백엔드].
- 녹음 보관: 대화 끝까지 음성 턴의 녹음을 임시로 보관했다가 재인식 뒤 지웁니다. 지금 백엔드 명세는 "받은 음성은 전사 후 보관하지 않음", ERD `turns.audio_path`는 "MVP에서는 저장하지 않음"이고 `VOICE` 동의의 보관 여부는 `[미정]`이라 함께 정해야 합니다 [조정: 백엔드]. 동의하지 않은 사용자는 실시간 인식 결과로 피드백을 만듭니다.
- 피드백 입력: 재인식 결과를 `ai/feedback` 입력의 어느 칸에 넣을지(학습자가 보낸 확정 문장 `final_text`와 다를 수 있음) 정해야 합니다 [조정: 임다빈].
- 교체 관문은 그대로입니다: 영어 발화 WER, 메뉴·수량·부정어 오류, 번역 둔갑 건수가 API 이하일 때만 재인식에 씁니다(지연 관문은 실시간이 아니라 적용하지 않음). 넘지 못하면 실시간 인식 결과를 그대로 씁니다.

## 2. A 영역 — 무례 판정

### 2.1 `POST /v1/guard` [신설]

학습자 한 줄이 무례한지(욕설·위협·모욕·조롱·하대) 판정합니다. 결과 형식은 예전 `/v1/judge`의 `guard` 칸과 같습니다.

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

| `abusive` | `error_code` | 뜻 | Spring 처리 |
|---|---|---|---|
| `true` | `null` | 무례 | 무례 누적 |
| `false` | `null` | 무례 아님 | — |
| `null` | `empty` | 판정 모델이 빈 답을 냄 | **무례로 세지 않음.** 대화 계속. 기록에 남김 |
| `null` | `unparsed` | yes/no가 아닌 답 (심한 말에 모델이 거절하는 경우 등) | 위와 같음 |
| `null` | `timeout` | `GUARD_BUDGET_S` 초과 | 위와 같음 |
| `null` | `provider_unavailable` / `provider_limit` | 공급자 실패 | 위와 같음 |

**`null`을 `false`나 `true`처럼 다루지 마세요.** 턴 기록에는 `null`과 `error_code`를 그대로 남깁니다.

**로컬 판정기를 켰을 때** (기본 꺼짐) — `GUARD_LOCAL_MODEL`을 주면 한글이 든 입력은 직접 학습한 KcELECTRA가 먼저 점수를 내고, 확신 구간(`score ≥ t_hi` 무례, `score ≤ t_lo` 아님)은 판정용 LLM을 부르지 않고 끝냅니다. 그 사이 점수·한글 없는 입력·로컬 실패는 LLM이 판정합니다. 이때만 `guard`에 `source`(`local`·`llm`)·`score`(0~1, 확률 아님)·`local_error`가 붙습니다. 켤 때 Spring은 `turns.guard_source`·`guard_score`를 추가해 기록합니다(LLM 호출 감소와 자동 구간 품질을 이것으로 셈). 서비스에서 켜는 것은 학습에 쓰지 않은 보정 데이터로 기준값을 고르고 미리 정한 관문(품질은 LLM 단독과 비슷하면서 판정용 LLM 호출 25% 이상 감소)을 넘은 뒤입니다.

### 2.2 `/v1/judge` — 의도·번역만 [변경]

`/v1/judge`는 의도와 번역만 맡습니다. 응답에 `guard` 칸이 없고, `translation`은 `{"english", "error"}`입니다(`show` 없음). 번역 카드를 보여 줄지는 0절 ③대로 Spring이 정합니다.

### 2.3 시간 상한

| 변수 | 기본 | 적용 |
|---|---|---|
| `GUARD_BUDGET_S` [신설] | 5초 | `/v1/guard` 판정 하나(로컬 + LLM 재시도·대체 모델). 넘으면 `abusive: null`, `error_code: timeout` |
| `JUDGE_BUDGET_S` | 5초 | `/v1/judge`의 의도·번역 각각 [변경] |
| `HEDGE_AFTER_S` | 3초 | 판정 호출이 이만큼 답이 없으면 같은 요청을 하나 더 보냄 [현행] |

### 2.4 판정 기준과 Spring 처리

- 판정은 **말 자체**만 봅니다(라벨 가이드 v1.1). 누가 먼저 잘못했는지는 보지 않습니다.
- 이진 판정이라 위협·성희롱 같은 **세부 유형은 구분하지 않습니다.**
- 영어 입력도 판정합니다(LLM). 로컬 판정기는 한글이 든 입력만 맡습니다.
- **Spring 처리는 [무례 처리 합의안](rudeness-handling.md)을 따릅니다.** 판정값은 `/v1/guard`의 `guard.abusive`입니다.
  - 미판정(`null`)은 횟수에 넣지 않고, 의도는 평소처럼 적용합니다.
  - 무례한 턴은 의도를 적용하지 않고 NPC가 지적합니다.
  - 한 대화에서 3회째에 NPC가 퇴장하며 대화가 끝납니다(`ENDED_BY_NPC`, `endReason: RUDE`).
  - 정당방위 장면·퇴장 뒤 재대화 제한·호감도 반영은 MVP에서 제외합니다.
  - NPC 지시문 원문은 합의안 5절입니다.

## 3. B 영역 — 대화 AI (바뀌는 것만)

아래 외에는 [AI API 명세](ai-worker.md) 2.2~2.8절 그대로입니다.

| 엔드포인트 | 바뀌는 것 |
|---|---|
| `POST /v1/judge` | 의도·번역만 (2.2절). 요청 형식은 그대로 |
| `/v1/memory` | 없음. `history[].rude`는 `/v1/guard` 결과로 채움 (0절 ④) |
| `/v1/feedback` | 계약 변경 없음. 무례한 줄은 `text_status: blocked`로 보내 평가에서 뺌 (6절 ④) |
| NPC 대답 지시문 | 무례 지적·퇴장 문구 ([무례 처리 합의안](rudeness-handling.md) 5절) |

## 4. 공통 (함께 관리)

- 인증(`X-Internal-Token`)·추적 헤더·HTTP 오류 형식·`usage` 형식은 [현행]입니다.
- `usage[].step`의 담당: `stt`·`guard`는 A, `npc`는 NPC 대화, `feedback`·`memory`는 피드백·기억, `intent`·`translate`·`hint`·`suggest`·`meaning`은 그 밖의 대화 보조.
- `/health`: `models.stt`·`models.guard`·`guard_local`은 A가, 나머지는 B가 책임집니다.
- 자동 테스트: 실제 STT·LLM 호출 없이 가짜 공급자로 돕니다. A 영역 테스트는 `tests/test_stt.py`·`tests/test_guard.py`·`tests/test_guard_local.py`입니다.

## 5. 정할 것

결정된 것은 본문에 반영했습니다. 남은 것은 해당 담당과 MR 댓글로 정합니다.

| # | 무엇을 | 누구와 | 상태 |
|---|---|---|---|
| 1 | 무례 판정을 엔드포인트로 나눌지 | AI | **결정:** `/v1/guard`로 나눔 |
| 2 | `/v1/judge`에서 무례 판정을 빼는 방법 | AI·백엔드 | **결정:** 단계를 두지 않고 바로 뺌. Spring은 처음부터 `/v1/judge`와 `/v1/guard`를 동시에 부름 |
| 3 | 번역 카드 표시를 누가 계산할지 | AI | **결정:** Spring (0절 ③) |
| 4 | 무례 누적 규칙 | AI·기획 | **결정:** [무례 처리 합의안](rudeness-handling.md) 3절 (3회째 퇴장, `endReason: RUDE`) |
| 4-1 | 무례 결과의 응답·DB 칸 | 백엔드 | **결정:** 6절 ①. `rude_counted`는 정당방위 규칙이 생길 때, `guard_source`·`guard_score`는 로컬 판정기를 켤 때 추가 |
| 5 | 정당방위 장면 | 기획·백엔드 | **결정:** MVP 제외 (합의안 4절). 사건 장면을 넣을 때 정함 |
| 6 | 튜토리얼 STT의 `scene_words` | Unity·백엔드 | **결정:** 대본 대사의 단어를 넘김 |
| 7 | 직접 학습한 STT 모델의 쓰임 | AI | **결정:** 실시간은 API 유지, 직접 학습 모델은 대화 종료 뒤 피드백용 재인식(1.3절) |
| 8 | 재인식을 위한 녹음 임시 보관·실행 시점, 피드백 입력 칸 | 백엔드·임다빈 | 합의 필요 (1.3절) |
| 9 | A 영역 코드·테스트 파일 분리 | AI | **결정:** `app/stt.py`·`app/guard.py`, `tests/test_stt.py`·`tests/test_guard.py` |
| 10 | 한 턴의 AI 호출 기록 (`ai_requests`) | 백엔드 | **결정:** 6절 ② |
| 11 | STT 사용량 단위 | 백엔드 | **결정:** 6절 ③. 튜토리얼 STT도 한도에 포함 |
| 12 | 무례한 줄의 피드백 처리 | 임다빈·기획 | **결정:** `text_status: blocked`로 평가에서 뺌. 기능 명세 F-30(한 문장마다 평가)에 예외로 한 줄 추가 필요 |
| 13 | 녹음 형식·최대 길이 | Unity·기획 | 제안: 1.1절 녹음 규칙. 백엔드는 크기·형식만 검사하고 15초는 Unity가 맡기로 함. CONV-02·F-24의 `[미정]`을 함께 확정 |
| 14 | B 영역 "그 밖의 대화 보조"(`/v1/judge`·`/v1/hint`·`/v1/suggest`·`/v1/meaning`·`/v1/tts`) 담당 | 팀 | 미정 (0절) |
| 15 | 녹음 길이 상한(`AUDIO_TOO_LARGE`의 길이 초과) | 백엔드·Unity | **결정:** 서버는 크기(3MB)만, 길이(15초)는 Unity 녹음 규칙. MVP API 명세의 `AUDIO_TOO_LARGE` 설명은 "녹음 크기 초과" |
| 16 | 학습자 말 번역의 전달 | 백엔드·Unity | **결정:** `turns.translation_en`, CONV-03 `userTurn.translation.english`(표시 조건이 안 맞으면 `null`). 표시 위치는 Unity와 정함 |

## 6. 백엔드 명세·ERD·피드백 계약과 어긋난 곳

| # | 어디 | 어긋남 | 제안 |
|---|---|---|---|
| ① | ERD `turns`·`conversations`, CONV-03 응답 | 무례 판정 결과와 무례 횟수를 담을 칸이 없습니다 | **결정:** `turns.guard_abusive`(null 허용)·`guard_error_code`, `conversations.rude_count`, `end_reason`에 `RUDE`(`status: ENDED_BY_NPC`), CONV-03 `userTurn.rude`·`conversation.rudeCount`·`rudeLimit`. 정당방위가 없는 MVP에서는 `rude`가 `guard_abusive === true`와 같습니다. `rude_counted`(정당방위)·`guard_source`·`guard_score`(로컬 판정기)는 그 기능을 켤 때 추가 |
| ② | ERD `ai_requests` | `(request_id, kind)`가 유니크이고 `kind`가 `LLM` 하나라 한 턴의 의도·번역, 무례 판정, NPC 대답이 겹칩니다 | **결정:** `kind`를 기능별로 나눔(`STT`·`GUARD`·`JUDGE`·`NPC`·`TTS`·`HINT`·`MEANING`·`FEEDBACK`·`MEMORY`·`SUGGEST`), 한 행 = 워커 호출 한 번, 한도 예약은 턴 단위로 한 번. 무례 판정을 로컬이 했으면 `usage`가 비어 토큰 0. `/v1/memory`는 `MEMORY`, `/v1/suggest`는 `SUGGEST`. 한 호출의 `usage`에 항목이 여러 개면(`/v1/judge`는 `intent`+`translate`, `/v1/npc/reply`는 `npc`+`suggest`) 토큰을 더해 한 행에 넣고, `model`은 주 단계(`intent`·`npc`)의 모델 |
| ③ | ERD `ai_requests`, MVP API 명세 1.4 | STT는 토큰이 아니라 음성 길이(`usage[].audio_s`)로 사용량을 알려 줍니다(REQ-20 "토큰/오디오 단위 계측") | **결정:** `ai_requests.audio_ms` 추가, 한도는 초당 토큰 환산(서버 설정값)으로 차감. 튜토리얼 STT도 한도에 포함(T-28: 잔여 0이면 STT 외부 호출 0건) |
| ④ | `ai/feedback` 0.3.0, 기능 명세 F-29·F-30 | 입력에 무례 칸이 없고, 발화 상태 `text_status`에 `blocked`가 있습니다. F-30은 "한 문장마다" 평가합니다 | 무례한 줄(`abusive: true`)은 `blocked`로 보내 평가·인용에서 뺌. 판정 못 한 줄(`null`)은 `final`. F-30에 예외 한 줄 추가 |
| ⑤ | MVP API 명세 1.5 `AUDIO_TOO_LARGE` | "녹음 길이·크기 초과"인데 길이는 STT 뒤에야 알 수 있습니다 | **결정:** 서버는 크기·형식만 먼저 검사, 길이(15초)는 Unity 녹음 규칙. 설명을 "녹음 크기 초과"로 고침 |
| ⑥ | MVP API 명세 CONV-03 응답 | 학습자 말의 번역(`translation.english`)을 Unity에 전달할 칸이 없습니다 | **결정:** `turns.translation_en`, CONV-03 `userTurn.translation.english`(표시 조건이 안 맞으면 `null`) |

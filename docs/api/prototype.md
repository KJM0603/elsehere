# Prototype API v1

WebGL과 동일 origin에서 `/api/`로 요청한다. 로컬 서버는 127.0.0.1에만 바인딩한다.
인증·사용자별 세션 격리가 없는 개발 전용 서버이므로 인터넷에 직접 노출하지 않는다.

## GET /api/health

`llmConfigured`, `sttAvailable`, `translationAvailable`, `sttModel`을 반환한다.
키는 반환하지 않는다. 두 available 값은 서버에서 로컬 모델 로드에 성공했을 때만 참이다.

## POST /api/transcribe

`audio/webm`, `audio/ogg`, `audio/wav`, `audio/mp4` 바이너리, 최대 4 MiB.
0.3~30초 음성을 언어 고정 없이 전사한다. `text`, 감지된 `language`,
`durationSeconds`, `latencyMs`를 반환한다. 설치·모델 오류는 503이다.

## POST /api/translate

기존 JSON 요청에 `sourceLanguage: "en" | "ko"`, `partial`을 넣는다.
로컬 NLLB가 준비되면 우선 사용하고, 없으면 설정된 LLM을 사용한다.
응답은 `text`, `provider: "nllb" | "llm"`, `latencyMs` 등이다.
번역은 의미 전달 보조이며 정확한 학습 정답으로 보장하지 않는다.

## POST /api/dialogue, POST /api/recommend

Content-Type: application/json. 최대 128 KiB, 최대 120개 turn, 문자열당 최대 1,000자.

```json
{
  "location": "Cafe",
  "difficulty": "Beginner",
  "stage": "order",
  "summary": "Your request: latte, , .",
  "partial": "I'd like a latte",
  "fallback": "Hot or iced?",
  "turns": [{"role":"user","text":"I'd like a latte"}]
}
```

`location`은 `Cafe`, `Restaurant`, `Airport`, `Street`, `Taxi` 중 하나다.
Unity 상태 머신이 목표/주문을 소유한다. dialogue는 canonical fallback을 바탕으로
NPC 문구만 생성한다. recommend는 부분 발화를 받으며 주문/대화 이력을 변경하지 않는다.
서버는 최근 16개 turn과 현재 상태를 제공자에 전달한다.

```json
{
  "text": "Would you like your latte hot or iced?",
  "provider": "llm",
  "hint": null,
  "usage": {"prompt_tokens":120,"completion_tokens":15},
  "estimatedCostUsd": null,
  "latencyMs": 725.4
}
```

recommend 응답은 `hint: {words: [], sentence: "", meaning: ""}`를 사용한다.
Immersion은 외부 호출 없이 빈 힌트, Advanced는 단어 하나만, Intermediate는 영어만 반환한다.
토큰은 제공자 응답이 있을 때만, 비용은 서버에 단가까지 설정됐을 때만 제공한다.

제공자 미설정/실패는 HTTP 200 + `provider: local`, `error: provider_not_configured` 또는
`provider_unavailable`과 fallback을 반환한다. 클라이언트는 실패를 안내하고 로컬 연습을 지속한다.
유효성 400, 요청 크기 413, 타입 415, 동시 요청 초과 429, 다른 origin 403이다.
제공자 시간 제한 9초, 클라이언트 12초. 추천은 650ms debounce 및 최신 요청만 화면에 반영한다.

외부 제공자는 `/chat/completions` 및 JSON object response format을 지원해야 한다.
응답 schema가 맞지 않으면 로컬 fallback으로 복귀한다.

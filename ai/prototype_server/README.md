# prototype_server

웹 3D 프로토타입(`frontend/`)용 로컬 AI 서버입니다. NPC 자유 회화(LLM)와 한국어·영어 혼합 음성 인식(STT)을 제공합니다.

> 서비스 백엔드가 아니라 **프로토타입 검증용**입니다. 대화 기록은 서버 메모리에만 두고, 사용자 식별·저장·사용량 원장은 없습니다. 127.0.0.1에서만 듣고 로컬 화면이 보낸 요청만 받습니다. 발화·음성·API 키는 로그에 남기지 않습니다.

## 구성과 선택 이유

| 기능            | 구현                                        | 이유·대안                                                                                                                                                                                             |
| --------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP 서버       | Python 표준 라이브러리                      | 40번 Unity 프로토타입 서버와 같은 방식. 의존성 없이 바로 실행                                                                                                                                         |
| NPC 회화·피드백 | Groq(OpenAI 호환 `/chat/completions`)       | AI 개발 기획안과 55번 프로토타입이 NPC 대답을 API로 두기로 한 결정을 따름. NPC는 `qwen/qwen3.8-27b`, 피드백은 `openai/gpt-oss-120b`. 대사·한국어 뜻·추천 표현·단어 뜻을 JSON 한 번에 받아 지연을 줄임 |
| STT             | faster-whisper `large-v3-turbo`(로컬, 선택) | 40번에서 검증한 모델을 옮김. 언어를 정하지 않아도 혼합 발화를 받아 적음. 브라우저 음성 인식은 한 번에 한 언어만 인식해 대체 수단으로만 둠                                                             |

목업 응답은 없습니다. AI 서버가 꺼져 있거나 키가 없으면 대화창에 원인과 해결 방법을 보여 주고, 다시 시도할 수 있게 합니다.

모델 출력은 그대로 믿지 않습니다. 의도·기대 응답은 허용 목록 밖이면 기본값으로 바꾸고, 피드백의 고칠 문장은 사용자가 실제로 한 말일 때만 보여 줍니다.

## 실행

저장소 최상위 폴더에서 실행합니다. Python 3.10 이상이 필요합니다.

```sh
python ai/prototype_server/server.py            # http://127.0.0.1:8766
```

### LLM 설정

저장소 최상위에 `.env`를 만들고 Groq API 키를 넣습니다. 55번 프로토타입과 같은 위치·이름이라 같은 파일을 함께 씁니다. `.env`는 커밋하지 않습니다(`.gitignore`). 예시는 [.env.example](.env.example)에 있습니다.

```sh
GROQ_API_KEY=...
```

| 변수                  | 설명                                                               |
| --------------------- | ------------------------------------------------------------------ |
| `GROQ_API_KEY`        | 필수. Groq API 키(`GROK_API_KEY`도 읽음)                           |
| `LLM_MODEL`           | NPC 대답 모델. 기본 `qwen/qwen3.8-27b`                             |
| `LLM_FEEDBACK_MODEL`  | 대화 종료 피드백 모델. 기본 `openai/gpt-oss-120b`                  |
| `LLM_API_BASE`        | 다른 OpenAI 호환 API를 쓸 때의 주소(키는 `LLM_API_KEY`). 기본 Groq |
| `LLM_TIMEOUT_SECONDS` | 응답 대기 시간, 기본 8초. 넘으면 한 번 더 시도                     |

한 모델이 한도 초과(429)·용량 초과(503)·시간 초과로 두 번 실패하면 `qwen/qwen3.8-27b` → `openai/gpt-oss-20b` → `openai/gpt-oss-120b` 순서로 넘어갑니다. 실제로 답한 모델은 응답의 `meta.model`에 남습니다. 키가 거절되면 `502 provider_auth_failed`로 답합니다.

### 키가 없을 때: Claude CLI 임시 사용

Groq 키가 없고 이 PC에 [Claude Code](https://claude.com/claude-code) CLI(`claude`)가 설치되어 있으면, 로그인된 Claude 계정으로 대답을 만듭니다. API 키가 필요 없는 대신 그 계정의 사용량을 쓰고, 호출마다 CLI를 새로 띄워 Groq보다 느립니다. 키를 받기 전에 실제 대화를 확인하는 임시 수단이며, Groq 키를 넣으면 자동으로 Groq를 씁니다.

- 처음 한 번 터미널에서 `claude`를 실행해 `/login`으로 로그인합니다. 로그인이 만료되면 대화창에 다시 로그인하라는 안내가 나옵니다(`502 claude_cli_login_required`).
- 모델은 `CLAUDE_CLI_MODEL`(기본 `haiku`), 대기 시간은 `CLAUDE_CLI_TIMEOUT_SECONDS`(기본 60초)로 바꿉니다. `LLM_PROVIDER=api` 또는 `claude-cli`로 공급자를 직접 고를 수 있습니다.

Groq 키도 Claude CLI도 없으면 대화 시작 요청에 `503 provider_not_configured`로 답합니다.

### 음성 인식(선택)

```sh
pip install -r ai/prototype_server/requirements.txt
```

처음 실행할 때 모델(약 1.6GB)을 `artifacts/stt-models/`에 내려받습니다(40번 프로토타입과 같은 위치). 서버는 먼저 뜨고 모델은 뒤에서 준비되며, `GET /api/health`의 `sttReady`로 확인합니다. GPU가 없으면 CPU(int8)로 동작합니다. 모델·장치는 `STT_MODEL`, `STT_DEVICE`, `STT_COMPUTE_TYPE`으로 바꿉니다.

## API

| 요청                                 | 설명                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| `GET /api/health`                    | LLM 설정 여부, STT 설치·준비 상태                                                       |
| `POST /api/conversations`            | `{npcId, trigger, introLine}` → 대화 ID. 화면이 보여 준 NPC 첫 대사를 기록의 첫 줄로 둠 |
| `POST /api/conversations/{id}/turns` | `{text}` → NPC 대사·한국어 뜻·추천 표현·단어 뜻·바꿔 말하기 제안, 지연·토큰 수          |
| `POST /api/conversations/{id}/end`   | 짧은 피드백. 사용자가 말하지 않았으면 `feedback: null`이고 모델을 부르지 않음           |
| `POST /api/transcribe`               | 음성(`audio/webm` 등, 0.3~30초) → 전사 문장·감지 언어·처리 시간                         |

모델 호출이 실패하면 `502`를 돌려주고 대화 기록에 넣지 않아, 같은 문장을 다시 보내도 대화가 꼬이지 않습니다.

## 측정값

- 대화 응답: `meta.latencyMs`(모델 응답 시간), `meta.tokens`(입력·출력 토큰). 대화창 배지에 응답 시간이, 배지에 마우스를 올리면 모델과 토큰 수가 보입니다.
- 음성 인식: 브라우저 개발자 도구 콘솔의 `[stt]` 로그에 녹음 길이, 왕복 시간, 서버 STT 처리 시간, 감지 언어가 남습니다.

## 테스트

```sh
python -m unittest ai.prototype_server.test_server -v
```

가짜 OpenAI 호환 서버와 가짜 CLI 결과로 대화 시작·응답 정리·실패 후 재시도·한도 초과 시 대체 모델·키 거절·Claude CLI 대답과 로그인 만료·피드백·잘못된 요청 거절을 검증합니다. 실제 모델과 STT 모델은 부르지 않습니다.

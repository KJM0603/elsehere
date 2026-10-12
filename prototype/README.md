# 프로토타입 사용 안내

영어 초보자가 여행 상황(카페·약국·호텔·레스토랑)에서 AI NPC와 대화하며 연습하는 서비스의 프로토타입입니다.
이 브랜치(`prototype/S15P31A305-55-leejunghoon`)가 프로토타입의 기준 브랜치이며, `dev`에는 병합하지 않습니다.

## 5분 만에 실행하기 (3D 롤플레이 웹)

### 1. 브랜치 받기

```bash
git fetch origin
git switch prototype/S15P31A305-55-leejunghoon
```

저장소가 없다면 먼저 `git clone https://lab.ssafy.com/s15-final/S15P31A305.git` 후 위 명령을 실행합니다.

### 2. Groq API 키 넣기 (무료)

1. https://console.groq.com 에 가입하고 **API Keys → Create API Key**로 키를 만듭니다 (`gsk_`로 시작).
2. 저장소 맨 위 폴더의 `.env.example`을 복사해 `.env`로 저장하고 키를 넣습니다.

```text
GROQ_API_KEY=gsk_여기에_키
```

- `.env`는 git에 올라가지 않습니다. 키를 커밋하거나 메신저·MR에 붙이지 마세요.
- 무료 한도는 키마다 모델당 분당 약 8,000토큰입니다. 한 키를 여럿이 같이 쓰면 금방 막히니 각자 발급하세요.

### 3. 서버 실행

```bash
cd prototype/cafe_web
python server.py
```

`카페 프로토타입: http://localhost:8000 (NPC qwen/qwen3.8-27b, ...)`가 나오면 성공입니다.

- 필요한 것: **Python 3.10 이상** (추가 패키지 설치 없음), 인터넷 연결
- 끄기: 터미널에서 `Ctrl+C`

### 4. 브라우저에서 열기

http://localhost:8000 을 엽니다. 🎤 음성 입력은 **Chrome 또는 Edge**에서만 됩니다 (Brave·Firefox는 타이핑으로).

### 5. 최신 버전 받기

이 브랜치에 있는 상태에서:

```bash
git pull
```

## 하는 법

| 조작 | 방법 |
| --- | --- |
| 장소 바꾸기 | 왼쪽 위 탭 ☕ 카페 · 💊 약국 · 🏨 호텔 · 🍽 레스토랑 |
| 이동 | `W A S D`/방향키, 또는 바닥 클릭 |
| 말 걸기 | NPC 가까이에서 `Space`, 또는 NPC(왼쪽 위 미션 카드)를 클릭 |
| 말하기 | 영어로 입력하거나 🎤. 한국어를 섞어도 됩니다 |
| 대화 끝내기 | `Esc` 또는 ✕ |

대화하면 이렇게 도와줍니다.

- **한국어로 말하면** NPC 대답 전에 영어 문장 카드가 바로 뜹니다 (🔊 듣기, 🗣 따라 말하기).
- **영어가 어색하면** 내 말 아래에 자연스러운 문장이 뜨고 바뀐 단어가 강조됩니다.
- **미션 체크리스트**가 대화창 위에 있고, 해낸 단계에 ✔가 붙습니다. 다 채우면 미션 성공.
- **💡 이렇게 말해 보세요**: 다음에 할 말 추천. 누르면 그대로 말합니다.
- **무례하거나 위협적인 말**을 하면 경고와 정중한 표현을 보여 주고, NPC도 실제 사람처럼 반응합니다.

확인용 주소: `?place=hotel`(장소 바로 열기), `?talk=waiter`(그 NPC와 바로 대화).

## 문제가 생기면

| 증상 | 해결 |
| --- | --- |
| `groq API 키가 없습니다` | 저장소 **맨 위 폴더**에 `.env`가 있는지, 변수 이름이 `GROQ_API_KEY`인지 확인 |
| `모델 서버 오류 401` | 키가 틀렸거나 삭제됨. Groq 콘솔에서 새로 발급 |
| `모델 서버 오류 429` | 무료 한도 초과. 1분 정도 기다리거나 각자 키를 쓰기 |
| `503 over capacity` | Groq 쪽이 붐빔. 서버가 자동으로 대체 모델로 넘어가며, 계속되면 잠시 후 다시 |
| 화면이 검게 나오거나 3D가 안 뜸 | 인터넷 연결 확인 (3D 라이브러리를 CDN에서 받음). 새로고침 |
| 포트가 이미 사용 중 | `python server.py --port 8001` 후 http://localhost:8001 |
| `SyntaxError` 등 실행 오류 | `python --version`이 3.10 이상인지 확인 |
| 대화가 이상함 | `prototype/cafe_web/logs/turns.jsonl`에 대화 기록이 남으니 해당 줄과 함께 공유 |

키 없이 해 보려면 [Ollama](https://ollama.com)를 설치하고 `ollama pull qwen2.5:3b-instruct` 후 `python server.py --provider ollama`로 실행합니다. 대답 품질은 많이 떨어집니다.

## 폴더 구성

| 폴더 | 내용 | 자세히 |
| --- | --- | --- |
| `cafe_web/` | 3D 영어 롤플레이 웹 (메인 프로토타입) | [README](cafe_web/README.md) |
| `ai_tutor/` | 터미널에서 대화하는 텍스트 AI 튜터 (초기 버전) | [README](ai_tutor/README.md) |
| `slm_eval/` | 소형 모델(Qwen, EXAONE 등) 회화 코치 성능 비교 도구와 테스트셋 | [README](slm_eval/README.md) |
| `asr_eval/` | 음성 인식(faster-whisper)·E2E 평가 스크립트와 테스트 음성 | |

## 이 브랜치에 기여할 때

- 작업 전 `git pull`로 최신 상태를 받습니다. force push는 하지 않습니다.
- 커밋 제목: `<유형>(<영역>): <변경 목적> [S15P31A305-55]` (유형 `feat`·`fix`·`refactor`·`docs`·`chore`, 영역 `frontend`·`backend`·`ai`·`infra`·`docs`·`repo`). 자세한 규칙은 [docs/development.md](../docs/development.md).
- `.env`, `logs/`, 평가 결과 폴더는 커밋하지 않습니다 (`.gitignore`에 등록됨).
- 새 장소·NPC를 추가하는 방법은 [cafe_web/README.md](cafe_web/README.md)의 "공간 추가하는 법"에 있습니다.

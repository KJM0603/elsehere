# SLM 회화 코치 평가 하네스 (S15P31A305-2 / 3 공용)

Qwen, EXAONE, Phi, SmolLM2 등 경량 모델을 **같은 테스트셋·프롬프트·스키마·측정 기준**으로 비교한다.

| 파일 | 역할 |
|---|---|
| `testset.json` | 공용 테스트셋 v1: 5개 상황(카페/약국/호텔/식당/면접) × 5케이스. 완전·불완전·한영 혼합·맥락·미션 달성 케이스 포함 |
| `coach.py` | 시스템 프롬프트, 출력 스키마(`intent/keywords/say_this/npc_response/goal_success`), 파싱·검증. **모델별로 수정하지 않는다** |
| `backends.py` | Ollama/vLLM 등 OpenAI 호환 엔드포인트, Anthropic(Claude 기준선) |
| `run_eval.py` | 실행 및 집계. 결과는 `results/<시각>/`의 `raw.jsonl`, `cases.csv`, `summary.md` |
| `smoke_test.py` | 모델 없이 하네스 동작 확인 |

## 실행

```bash
pip install -r requirements.txt
ollama pull qwen2.5:1.5b-instruct            # 모델 받기 (Ollama 설치 필요)
python run_eval.py --models ollama:qwen2.5:1.5b-instruct anthropic:claude-haiku-4-5
```

- 모델 지정: `ollama:<태그>`, `openai:<모델>`(`OPENAI_BASE_URL` 사용), `anthropic:<모델>`
- 기본은 프롬프트만으로 JSON을 지키게 하는 설정이다. 이때의 parse 성공률이 비교 기준이다. `--constrain`은 구조화 출력을 강제하는 별도 실험용이다.
- 자동 집계: parse 성공률(엄격/관대), 스키마 통과, say_this·NPC가 영어 전용인지와 길이, goal 판정 일치, latency 평균·p50·p95.
- goal 판정은 **성공 감지**(정답 true 5개 중 맞힌 수)와 **오탐**(정답 false인데 true라고 한 수)을 같이 본다. 정답 25개 중 20개가 false라서, 항상 false라고 답해도 'goal 일치'는 80%가 나온다.
- 프롬프트를 바꾸면 `coach.py`의 `PROMPT_VERSION`을 올린다. 결과의 summary.md 맨 위와 raw.jsonl에 기록된다.
- 사람이 평가: `cases.csv`의 Context/Intent/Hint/NPC/Scenario 품질, 실사용 가능·애매함·불가능, 이유 한 줄.
- 비교 결과에는 하드웨어(GPU/CPU)와 양자화 수준을 같이 적는다.
- 테스트셋을 바꾸면 `version`을 올리고 2번·3번 담당자와 공유한다.

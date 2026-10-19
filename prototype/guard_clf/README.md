# 한국어 무례 판정기 (직접 학습, 진행 중)

B안의 직접 개발 항목. 지금 무례 판정은 LLM(qwen3.8-27b) 프롬프트인데, 한국어 비속어·은어(예: "빠는 것들", "쳐발리다")에 약하고 Groq 하루 한도가 바닥나면 대체 모델로 넘어가 품질이 떨어진다.
작은 한국어 모델(KcELECTRA)을 이 일 하나만 하도록 학습해 **평가셋에서 지금 LLM 판정보다 나을 때만** 바꾼다.

## 평가셋 (`eval/game_v1.jsonl`)

```bash
python prototype/guard_clf/build_eval.py      # 저장소 루트에서. -v: 정답표에 없어 0으로 넣은 플레이 발화 보기
```

- 출처: 실제 플레이 기록(내 PC + 팀원 zip을 푼 `~/data/playtest/*/`) + 회귀 케이스. 행동 묘사(`*...*`)는 서버처럼 지움
- 줄마다 `text`, `npc`, `prev`(바로 앞 NPC 대사), `rude`(0/1), `kind`, `target`, `sure`, `why`, `source`
- 정답은 Claude가 우리 기준(`prototype/mvp_web/server.py`의 `GUARD_SYSTEM`)으로 달았고, `sure: false`는 사람이 확인할 경계 사례
- 2026-10-14 v1: 294문장 (무례 81, 아님 213, 확인 필요 39)

## 개발셋과 잠긴 테스트셋 (2026-10-19)

`game_v1`의 문장은 무례 판정 프롬프트를 고치면서 본 것이라, LLM 기준선과 학습 모델을 공정하게 비교할 수 없다. 그래서 나눈다.

| 셋 | 내용 | 쓰는 곳 |
|---|---|---|
| 개발셋 `dev_v1.jsonl` | `game_v1` 전부 (경계 사례는 사람이 확정) | 프롬프트·모델·임계값 고르기, 오류 분석 |
| 잠긴 테스트셋 `test_locked_v1.jsonl` | 프롬프트 마지막 수정(5c2e64a, 10/14 16:53) 뒤의 실제 플레이 발화 중 개발셋에 없는 것. 사람이 LLM 판정을 안 보고 라벨링 | 최종 비교만. 보고 고치지 않는다 |

```bash
python prototype/guard_clf/split_sets.py build      # 라벨링 대기열 (경계 사례 + 테스트 후보)
python prototype/guard_clf/label_server.py          # http://127.0.0.1:8021, 누를 때마다 eval/labels_v1.json에 저장
python prototype/guard_clf/split_sets.py apply      # dev_v1 · test_locked_v1 쓰고 해시로 잠금
python prototype/guard_clf/split_sets.py verify     # 테스트셋이 잠근 뒤 바뀌지 않았는지
```

- 테스트셋 규칙: 오류를 보고 프롬프트·학습 데이터를 고치지 않는다. 틀린 사례를 고치고 싶으면 비슷한 문장을 개발셋 쪽에 새로 만든다. 평가할 때마다 결과를 남긴다.
- 판정 시점의 LLM 결과(`llm_guard_at_play`)가 같이 들어 있어 기준선 하나는 공짜로 생긴다 (10/15 당시 qwen 하루 한도 때문에 대체 모델이 판정했을 수 있음).
- **v1 잠금 (2026-10-19):** 테스트 126문장(무례 36, 아님 90, 사람 라벨), 모르겠음 14개는 `test_unsure_v1.jsonl`로 뺌. 경계 사례 26개 중 25개 확정(6개 뒤집힘), '아 씨 또 틀렸네'는 미확정.
- **기준선 ① 판정 시점 LLM:** 정확도 80.2%, 정밀도 66.7%, 재현율 61.1%, **F1 0.638** (TP 22 · FP 11 · FN 14 · TN 79) — 무례 셋 중 하나 이상을 놓침.
- 한계: v1 테스트 후보 140문장은 전부 사용자 한 명의 진상 모드 플레이(10/15)다. 팀원 플레이가 쌓이면 v2로 늘린다.
- `build_eval.py`는 CUTOFF 뒤 플레이를 개발셋에 넣지 않는다.

보조 지표: APEACH 평가셋 3,770개 (원래 정답 그대로, 일반 한국어 비속어를 얼마나 아는지)

## 받은 것 (저장소 밖 `~/data/guard_clf/`)

| 이름 | 용도 | 라이선스 |
|---|---|---|
| beomi/KcELECTRA-base-v2022 | 바탕 모델 (네이버 뉴스 댓글로 사전 학습, 511MB) | MIT |
| APEACH (`apeach.test.csv`, `beep.train.csv`) | 보조 평가 · 학습 | CC BY-SA 4.0 |
| K-MHaS (뉴스 댓글 10.9만, 혐오 유형 8가지) | 학습 | 허깅페이스 카드 CC BY-SA 4.0, 원본 저장소엔 표기 없음 → 팀 확인 필요 |
| UnSmile | 쓰지 않음 | CC BY-NC-ND 4.0 (비상업·변경 금지) |
| KOLD | 쓰지 않음 | 라이선스 표기 없음 |

## 다음

1. 경계 사례 39개 기준 확정 (사람)
2. 기준선: 지금 LLM 판정, `gpt-oss-safeguard-20b`를 평가셋으로 측정 (qwen 하루 한도가 남을 때)
3. 학습: PyTorch(CUDA) 설치 필요 (약 2.5GB, 받기 전에 확인), RTX 4050 6GB

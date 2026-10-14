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

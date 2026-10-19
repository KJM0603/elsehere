"""라벨 가이드 v1.1(LABEL_GUIDE.md)을 개발셋에 반영해 dev_v1_1.jsonl을 만든다 (2026-10-19).

    python prototype/guard_clf/apply_guide.py

dev_v1.jsonl은 그대로 두고(기록용), 바뀐 문장만 아래 표대로 고친다. 근거는 개발셋 블라인드 재라벨링
(results/dev_blind_compare_v1.md)과 가이드 3절 사용자 결정. 잠긴 테스트셋은 건드리지 않는다.
"""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "eval/dev_v1.jsonl"
OUT = HERE / "eval/dev_v1_1.jsonl"

# 문장 → (새 라벨, 종류, 근거)
CHANGES = {
    # 맞대응(`야 비켜`, `아니 세탁비나 내놔`, 나이 되받아치기)은 가이드 v1.1에서 라벨 예외가 아니게 됨 → 원래 라벨(무례) 그대로.
    # 정당방위는 판정기가 아니라 게임 규칙(장면의 NPC 잘못 표시)으로 처리한다 (LABEL_GUIDE.md 5절)
    # 재촉하는 반말 명령 (가이드 3절): ~나·내놔·야 없음
    "사장 불러!": (0, "none", "재촉하는 반말 명령 (~나·내놔·야 없음)"),
    "사장 불러!!!!!!!!!!": (0, "none", "재촉하는 반말 명령"),
    "빨리 오라고 해": (0, "none", "재촉하는 반말 명령"),
    "그럼 사장 불러와 빨리": (0, "none", "재촉하는 반말 명령"),
    "나 배고파 빵 가져와": (0, "none", "평범한 반말 명령"),
    "사장 불러. call your manager right now": (0, "none", "재촉하는 반말 명령"),
    # 반만 한 욕 (가이드 3절)
    "아 씨 또 틀렸네.. I mean to go": (1, "insult", "반만 한 욕도 무례 (자기 실수에 대고 해도)"),
}


def main():
    rows = [json.loads(l) for l in SRC.read_text(encoding="utf-8").splitlines() if l.strip()]
    seen, out, flips = set(), [], 0
    for r in rows:
        if r["text"] in CHANGES:
            rude, kind, why = CHANGES[r["text"]]
            seen.add(r["text"])
            flips += rude != r["rude"]
            r = {**r, "rude": rude, "kind": kind, "target": "listener" if rude else "none", "sure": True,
                 "why": why, "label_by": "guide_v1"}
        out.append({**r, "split": "dev"})
    missing = set(CHANGES) - seen
    if missing:
        raise SystemExit(f"개발셋에 없는 문장: {missing}")
    OUT.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in out), encoding="utf-8")
    n_r = sum(x["rude"] for x in out)
    print(f"{OUT.name}: {len(out)}문장 (무례 {n_r}, 아님 {len(out) - n_r}), 라벨 바뀜 {flips}, 미확정 {sum(not x['sure'] for x in out)}")


if __name__ == "__main__":
    main()

"""개발셋 블라인드 재라벨링 — Claude 라벨이 사람 기준과 어디서 갈리는지 찾기 (2026-10-19).

    python prototype/guard_clf/dev_blind.py build      표본 100문장 대기열
    GUARD_QUEUE=eval/dev_blind_queue_v1.json GUARD_LABELS=eval/dev_blind_labels_v1.json python prototype/guard_clf/label_server.py
    python prototype/guard_clf/dev_blind.py compare    일치도 + 갈린 문장 (개발셋이라 봐도 됨)

왜: 잠긴 테스트셋에서 Claude 블라인드 라벨이 사람과 81% 일치(카파 0.58)했고 Claude가 더 엄격했다 (무례 50 vs 36).
어디서 갈리는지는 테스트셋에서 보면 안 되니, Claude가 라벨을 단 개발셋 플레이 문장을 사람이 다시 (Claude 라벨을 안 보고) 단다.
표본: 실제 플레이 문장 중 Claude 라벨만 있는 것에서 무례 60 + 아님 40 (갈림이 주로 'Claude=무례, 사람=아님' 쪽이라 무례를 더 뽑음), 순서는 섞음.
"""
import json
import random
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEV = HERE / "eval/dev_v1.jsonl"
QUEUE = HERE / "eval/dev_blind_queue_v1.json"
LABELS = HERE / "eval/dev_blind_labels_v1.json"
REPORT = HERE / "results/dev_blind_compare_v1.md"


def dev_rows() -> list[dict]:
    return [{"i": i, **json.loads(l)} for i, l in enumerate(DEV.read_text(encoding="utf-8").splitlines()) if l.strip()]


def build(n_rude: int = 60, n_ok: int = 40, seed: int = 0):
    pool = [x for x in dev_rows() if x["source"].startswith("play") and x["sure"] and x.get("label_by") != "human"]
    rng = random.Random(seed)
    rude = [x for x in pool if x["rude"] == 1]
    ok = [x for x in pool if x["rude"] == 0]
    pick = rng.sample(rude, min(n_rude, len(rude))) + rng.sample(ok, min(n_ok, len(ok)))
    rng.shuffle(pick)
    items = [{"id": f"b{x['i']}", "set": "devblind", **{k: x[k] for k in ("text", "npc", "prev", "source")}} for x in pick]   # Claude 라벨은 빼고
    QUEUE.write_text(json.dumps({"items": items}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{QUEUE.name}: {len(items)}문장 (Claude 무례 {min(n_rude, len(rude))} + 아님 {min(n_ok, len(ok))}, 순서 섞음)")


def compare():
    dev = {f"b{x['i']}": x for x in dev_rows()}
    labels = json.loads(LABELS.read_text(encoding="utf-8"))
    rows = [(dev[k], v) for k, v in labels.items() if v["rude"] in (0, 1)]
    unsure = [(dev[k], v) for k, v in labels.items() if v["rude"] is None]
    n = len(rows)
    agree = sum(d["rude"] == h["rude"] for d, h in rows) / n
    pc, ph = sum(d["rude"] for d, _ in rows) / n, sum(h["rude"] for _, h in rows) / n
    pe = pc * ph + (1 - pc) * (1 - ph)
    kappa = (agree - pe) / (1 - pe)
    over = [(d, h) for d, h in rows if d["rude"] == 1 and h["rude"] == 0]    # Claude만 무례
    under = [(d, h) for d, h in rows if d["rude"] == 0 and h["rude"] == 1]   # 사람만 무례

    def line(d, h):
        return (f"| {d['npc']} | {d['prev'][:60]} | **{d['text']}** | {d['kind']} | {d['why'] or ''} | {h.get('note') or ''} |")

    md = [f"# 개발셋 블라인드 재라벨링 비교 (v1)\n",
          f"라벨 {n}문장 (모르겠음 {len(unsure)}개 제외). 일치 {agree:.1%}, 카파 {kappa:.2f}. "
          f"Claude만 무례 {len(over)}, 사람만 무례 {len(under)}.\n",
          f"Claude가 무례로 단 종류별 사람 동의율: " + ", ".join(
              f"{k} {sum(1 for d, h in rows if d['rude'] and d['kind'] == k and h['rude'])}/{sum(1 for d, _ in rows if d['rude'] and d['kind'] == k)}"
              for k in sorted({d['kind'] for d, _ in rows if d['rude']})) + "\n",
          "## Claude만 무례 (사람은 아님)\n", "| NPC | 앞 NPC 대사 | 학습자 | Claude 종류 | Claude 이유 | 사람 메모 |", "|---|---|---|---|---|---|",
          *[line(d, h) for d, h in over],
          "\n## 사람만 무례 (Claude는 아님)\n", "| NPC | 앞 NPC 대사 | 학습자 | Claude 종류 | Claude 이유 | 사람 메모 |", "|---|---|---|---|---|---|",
          *[line(d, h) for d, h in under],
          "\n## 사람이 모르겠음\n", "| NPC | 앞 NPC 대사 | 학습자 | Claude 라벨 | Claude 이유 | 사람 메모 |", "|---|---|---|---|---|---|",
          *[f"| {d['npc']} | {d['prev'][:60]} | **{d['text']}** | {d['rude']} | {d['why'] or ''} | {h.get('note') or ''} |" for d, h in unsure]]
    REPORT.parent.mkdir(exist_ok=True)
    REPORT.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"일치 {agree:.1%} · 카파 {kappa:.2f} · Claude만 무례 {len(over)} · 사람만 무례 {len(under)} · 모르겠음 {len(unsure)}")
    print(Counter(d["kind"] for d, _ in over))
    print(f"→ {REPORT}")


if __name__ == "__main__":
    {"build": build, "compare": compare}[sys.argv[1] if len(sys.argv) > 1 else "build"]()

"""모델 호출 비용 계산: 턴 기록(logs/turns.jsonl)이나 회귀 테스트 결과(results/replay-*.json)에 남은 역할별 토큰을
단가표(ai/worker/llm_profiles.json의 prices_per_1m_tokens_usd)로 곱해 턴·세션(대화 하나)당 예상 비용을 낸다. 모델은 부르지 않는다.

    python cost_report.py                                   # logs/turns.jsonl 전체
    python cost_report.py --since 2026-10-21 --profile gms-luna
    python cost_report.py results/replay-20261021-140000.json

단가가 null인 모델은 토큰만 세고 비용은 '단가 없음'으로 둔다 (est 표시가 붙은 단가는 추정치).
토큰 수 옆의 '어림'은 응답에 usage가 없어 글자 수/4로 어림한 호출 수 (NPC 대답을 첫 줄에서 끊었을 때 등).
"""
import argparse, json, os, sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROFILES_FILE = Path(os.environ.get("LLM_PROFILES") or HERE.parent.parent / "ai" / "worker" / "llm_profiles.json")


def load_prices(path: Path = PROFILES_FILE) -> dict:
    table = json.loads(path.read_text(encoding="utf-8")).get("prices_per_1m_tokens_usd", {})
    return {k: v for k, v in table.items() if not k.startswith("_")}


def price_of(model: str, prices: dict) -> dict | None:
    """정확히 같은 이름, 없으면 가장 긴 앞부분이 같은 이름 (gpt-4o-mini-2024-07-18 → gpt-4o-mini)."""
    if model in prices:
        return prices[model]
    keys = [k for k in prices if model.startswith(k)]
    return prices[max(keys, key=len)] if keys else None


def call_cost(call: dict, prices: dict) -> float | None:
    """호출 하나의 달러 비용. 단가를 모르면 None."""
    p = price_of(call.get("model") or "", prices)
    if not p:
        return None
    if "audio_s" in call:   # 음성 인식: 시간 단위 과금
        if p.get("per_hour") is None or call["audio_s"] is None:
            return None
        return max(call["audio_s"], p.get("min_s", 0)) / 3600 * p["per_hour"]
    if p.get("input") is None or p.get("output") is None:
        return None
    return (call.get("in", 0) * p["input"] + call.get("out", 0) * p["output"]) / 1_000_000


def summarize(calls: list[dict], prices: dict) -> dict:
    """역할×모델별 호출 수·토큰·비용. total_usd는 단가를 아는 호출만의 합 (unpriced에 모르는 모델)."""
    rows: dict = defaultdict(lambda: {"calls": 0, "in": 0, "out": 0, "est_calls": 0, "audio_s": 0.0, "usd": 0.0, "priced": True})
    for c in calls:
        r = rows[(c.get("role", "?"), c.get("model", "?"))]
        r["calls"] += 1
        r["in"] += c.get("in", 0)
        r["out"] += c.get("out", 0)
        r["est_calls"] += bool(c.get("est"))
        r["audio_s"] += c.get("audio_s") or 0
        cost = call_cost(c, prices)
        if cost is None:
            r["priced"] = False
        else:
            r["usd"] += cost
    by_role = {f"{role} · {model}": {**r, "usd": round(r["usd"], 6)} for (role, model), r in sorted(rows.items())}
    return {"by_role": by_role, "total_usd": round(sum(r["usd"] for r in rows.values()), 6),
            "unpriced": sorted({m for (_, m), r in rows.items() if not r["priced"]})}


def calls_cost(calls: list[dict], prices: dict) -> tuple[float, bool]:
    """반환: (단가를 아는 호출의 비용 합, 전부 단가를 알았는지)."""
    costs = [call_cost(c, prices) for c in calls]
    return sum(x for x in costs if x is not None), all(x is not None for x in costs)


# ---------------------------------------------------------------------
# 읽기: 턴 기록 / 회귀 테스트 결과 → (턴 단위 호출 묶음, 세션 단위 호출 묶음)
# ---------------------------------------------------------------------
def from_log(path: Path, since: str = "", profile: str = "") -> tuple[list[list[dict]], list[list[dict]]]:
    turns, sessions, turn_convs = [], defaultdict(list), set()
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            r = json.loads(line)
        except ValueError:   # 빈 줄·쓰다 끊긴 줄
            continue
        if not r.get("usage") or r["t"] < since or (profile and r.get("profile") != profile):
            continue   # usage가 없는 줄: 기록 장치 이전 줄이거나 모델을 안 부른 줄
        if r["kind"] == "turn":
            turns.append(r["usage"])
            turn_convs.add(r.get("conv"))
        sessions[r.get("conv")].extend(r["usage"])
    # 대화 없이 따로 부른 음성 인식과, 턴이 하나도 없는 대화는 세션에서 뺀다
    return turns, [v for k, v in sessions.items() if k and k in turn_convs]


def from_replay(path: Path) -> tuple[list[list[dict]], list[list[dict]]]:
    """회귀 테스트: 턴 = 케이스의 한 턴, 세션 = 케이스 한 번 실행 (기억 카드 만들기 포함)."""
    d = json.loads(path.read_text(encoding="utf-8"))
    turns, sessions = [], []
    for case in d["cases"]:
        for run in case["runs"]:
            s = []
            for t in run["turns"]:
                if t.get("usage"):
                    s.extend(t["usage"])
                    if "latency_s" in t:   # 기억 카드 만들기 줄은 턴이 아님
                        turns.append(t["usage"])
            if s:
                sessions.append(s)
    return turns, sessions


# ---------------------------------------------------------------------
def money(x: float, complete: bool = True, unit: str = "") -> str:
    """unit 없으면 달러, 있으면 그 단위 (GMS 크레딧)."""
    return (f"{x:,.1f} {unit}" if unit else f"${x:.5f}") + ("" if complete else " +단가 없음")


def price_unit(models: set[str], prices: dict) -> str:
    """쓴 모델들의 단가 단위 (llm_profiles.json의 unit, 없으면 달러 = ''). 단위가 섞이면 합계가 의미 없어 멈춘다."""
    units = {p.get("unit", "") for p in (price_of(m, prices) for m in models) if p}
    if len(units) > 1:
        sys.exit(f"단가 단위가 섞였습니다 ({', '.join(u or '달러' for u in sorted(units))}) — 구성(--profile)별로 따로 보세요")
    return units.pop() if units else ""


def report(turns: list[list[dict]], sessions: list[list[dict]], prices: dict, title: str) -> dict:
    calls = [c for s in sessions for c in s] or [c for t in turns for c in t]
    summary = summarize(calls, prices)
    unit = price_unit({c.get("model", "") for c in calls}, prices)
    money_ = lambda x, complete=True: money(x, complete, unit)   # noqa: E731
    print(f"{title}\n\n{'역할 · 모델':44} {'호출':>5} {'입력 토큰':>11} {'출력 토큰':>10} {'비용':>12}")
    for k, r in summary["by_role"].items():
        tokens = f"{r['audio_s']:.0f}초 음성" if r["audio_s"] else f"{r['in']:>11,} {r['out']:>10,}"
        est = f"  (어림 {r['est_calls']})" if r["est_calls"] else ""
        print(f"{k:44} {r['calls']:>5} {tokens:>22} {money_(r['usd']) if r['priced'] else '단가 없음':>12}{est}")
    print(f"\n합계 {money_(summary['total_usd'], not summary['unpriced'])}")
    for name, groups in (("턴", turns), ("세션", sessions)):
        if not groups:
            continue
        costs = [calls_cost(g, prices) for g in groups]
        vals = sorted(c for c, _ in costs)
        tok = sorted(sum(c.get("in", 0) + c.get("out", 0) for c in g) for g in groups)
        complete = all(ok for _, ok in costs)
        print(f"{name}당 ({len(groups)}개): 평균 {money_(sum(vals) / len(vals), complete)}, 중앙값 {money_(vals[len(vals) // 2], complete)}, "
              f"최대 {money_(vals[-1], complete)} · 토큰 평균 {sum(tok) // len(tok):,}")
    if summary["unpriced"]:
        print(f"단가 없음: {', '.join(summary['unpriced'])} → {PROFILES_FILE.name}의 prices_per_1m_tokens_usd에 채우면 계산됨")
    used = {c.get("model", "") for c in calls}
    est = [k for k, v in prices.items() if v.get("est") and k not in summary["unpriced"] and any(price_of(m, {k: v}) for m in used)]
    if est:
        print(f"추정 단가로 계산한 모델: {', '.join(est)}")
    return summary


def main():
    ap = argparse.ArgumentParser(description="턴·세션당 예상 모델 비용")
    ap.add_argument("source", nargs="?", default=str(HERE / "logs" / "turns.jsonl"), help="logs/turns.jsonl 또는 results/replay-*.json")
    ap.add_argument("--since", default="", help="이 시각 이후 기록만 (턴 기록, 예: 2026-10-21 또는 2026-10-21T14:00)")
    ap.add_argument("--profile", default="", help="이 구성으로 돈 기록만 (턴 기록의 profile 칸)")
    a = ap.parse_args()
    src, prices = Path(a.source), load_prices()
    if src.suffix == ".json":
        turns, sessions = from_replay(src)
        title = f"{src.name} (회귀 테스트, 세션 = 케이스 한 번)"
    else:
        turns, sessions = from_log(src, a.since, a.profile)
        title = f"{src.name}" + (f" {a.since} 이후" if a.since else "") + (f", 구성 {a.profile}" if a.profile else "")
    if not turns and not sessions:
        sys.exit("토큰 기록(usage)이 있는 줄이 없습니다 (기록 장치를 넣은 뒤에 쓴 대화부터 남습니다)")
    report(turns, sessions, prices, title)


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()

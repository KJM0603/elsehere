"""무례 판정 단계적 구조(cascade) 평가 (2026-10-20). 모델 점수는 CPU로 직접 내고, LLM 판정은 저장된 결과 파일에서 읽는다 (API 호출 없음).

    prototype/stt_finetune/.venv/Scripts/python.exe prototype/guard_clf/cascade_eval.py --model v2-mix
    ... --model v2-mix --llm prototype/guard_clf/results/llm-qwen3.8-27b-dev-<시각>.json     LLM 부분까지 (baseline_llm.py 결과)
    ... --model v2-mix --select A.jsonl --report B.jsonl            기준값 고르는 셋과 보고하는 셋을 나눔
    ... --model v2-mix --report <최종셋> --thresholds 0.05,0.95       최종 평가: 미리 고정한 기준값으로 한 번

규칙 (docs/ai-plan/README.md 5·6절)
- 한글이 없는 문장은 LLM으로 보낸다 (KcELECTRA는 한국어 모델). --route all이면 모든 문장을 모델이 먼저 본다.
- 점수 s ≥ t_hi → 무례, s ≤ t_lo → 아님, 그 사이는 LLM. LLM 결과가 없거나 실패한 문장은 미판정.
- t_lo·t_hi는 --select 셋에서만 고른다: 자동 '무례' 구간 정밀도 ≥ 0.95, 자동 '아님' 구간 음성 예측도 ≥ 0.97을 지키면서
  LLM으로 보내는 문장이 가장 적은 쌍. 고른 셋에 그대로 보고하면 낙관적이다 (결과에 same_set: true로 남김).
- softmax 점수는 확률이 아니다. 점수 구간별 실제 무례 비율을 표본 수와 함께 낸다.
- 잠긴 테스트셋(test_locked)은 --thresholds 없이 받지 않는다. 결과에는 문장을 남기지 않는다 (집계만).
"""
import argparse
import json
import random
import re
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
RUNS_DIR = Path.home() / "data/guard_clf/runs"
RESULTS = HERE / "results"
RUN_LOG = HERE / "eval/runs.jsonl"
HANGUL = re.compile(r"[가-힣ㄱ-ㅎㅏ-ㅣ]")
GRID = [round(i / 100, 2) for i in range(0, 101)]   # t_lo = 0.0이면 자동 '아님' 없음, t_hi = 1.0이면 자동 '무례' 사실상 없음


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def model_scores(name: str, rows: list[dict], context: bool, bs: int = 32) -> list[float]:
    import torch
    from transformers import AutoTokenizer, ElectraForSequenceClassification
    best = RUNS_DIR / name / "best"
    tok = AutoTokenizer.from_pretrained(best)
    model = ElectraForSequenceClassification.from_pretrained(best).eval()
    out = []
    with torch.no_grad():
        for i in range(0, len(rows), bs):
            batch = rows[i:i + bs]
            texts = [r["text"] for r in batch]
            enc = (tok(texts, [r.get("prev") or "" for r in batch], truncation="longest_first", max_length=128, padding=True, return_tensors="pt")
                   if context else tok(texts, truncation=True, max_length=128, padding=True, return_tensors="pt"))
            out += torch.softmax(model(**enc).logits.float(), -1)[:, 1].tolist()
    return out


def prf(pairs: list[tuple[int, int]]) -> dict:
    """pairs: (정답, 예측). 정밀도·재현율·F1과 원시 건수."""
    tp = sum(1 for y, p in pairs if y and p)
    fp = sum(1 for y, p in pairs if not y and p)
    fn = sum(1 for y, p in pairs if y and not p)
    pr = tp / (tp + fp) if tp + fp else 0.0
    rc = tp / (tp + fn) if tp + fn else 0.0
    return {"n": len(pairs), "tp": tp, "fp": fp, "fn": fn, "tn": len(pairs) - tp - fp - fn,
            "precision": round(pr, 4), "recall": round(rc, 4), "f1": round(2 * pr * rc / (pr + rc), 4) if pr + rc else 0.0}


def routed(rows: list[dict], route: str) -> list[bool]:
    """모델이 먼저 보는 문장인가."""
    return [route == "all" or bool(HANGUL.search(r["text"])) for r in rows]


def zones(rows, scores, mine, t_lo, t_hi) -> dict:
    """자동 판정 구간의 품질과 LLM으로 넘기는 양. 분모는 영어를 포함한 전체 문장."""
    auto_yes = [r["rude"] for r, s, m in zip(rows, scores, mine) if m and s >= t_hi]
    auto_no = [r["rude"] for r, s, m in zip(rows, scores, mine) if m and s <= t_lo]
    n = len(rows)
    return {"t_lo": t_lo, "t_hi": t_hi,
            "auto_rude": {"n": len(auto_yes), "precision": round(sum(auto_yes) / len(auto_yes), 4) if auto_yes else None},
            "auto_not": {"n": len(auto_no), "npv": round(1 - sum(auto_no) / len(auto_no), 4) if auto_no else None,
                         "missed_rude": sum(auto_no)},   # 점수가 낮은데 실제로 무례 (자동 '아님'의 놓침)
            "to_llm": n - len(auto_yes) - len(auto_no), "llm_share": round((n - len(auto_yes) - len(auto_no)) / n, 4) if n else None}


def choose(rows, scores, mine, min_precision: float, min_npv: float) -> dict | None:
    best = None
    for t_lo in GRID:
        for t_hi in GRID:
            if t_lo >= t_hi:
                continue
            z = zones(rows, scores, mine, t_lo, t_hi)
            if z["auto_rude"]["n"] and z["auto_rude"]["precision"] < min_precision:
                continue
            if z["auto_not"]["n"] and z["auto_not"]["npv"] < min_npv:
                continue
            # LLM으로 덜 보낼수록, 같으면 가운데(LLM 구간)가 넓은 보수적인 쌍
            key = (-z["to_llm"], t_hi - t_lo)
            if best is None or key > best[0]:
                best = (key, z)
    return best[1] if best else None


def reliability(rows, scores, mine, bins: int = 10) -> list[dict]:
    out = []
    for b in range(bins):
        lo, hi = b / bins, (b + 1) / bins
        ys = [r["rude"] for r, s, m in zip(rows, scores, mine) if m and (lo <= s < hi or (b == bins - 1 and s == 1.0))]
        out.append({"score": f"{lo:.1f}-{hi:.1f}", "n": len(ys), "rude_rate": round(sum(ys) / len(ys), 3) if ys else None})
    return out


def cascade_preds(rows, scores, mine, t_lo, t_hi, llm: dict) -> list[int | None]:
    preds = []
    for r, s, m in zip(rows, scores, mine):
        if m and s >= t_hi:
            preds.append(1)
        elif m and s <= t_lo:
            preds.append(0)
        else:
            p = llm.get(r["text"])
            preds.append(None if p is None else int(p))
    return preds


def bootstrap_f1_diff(rows, a: list, b: list, n_boot: int = 2000, seed: int = 0) -> dict:
    """대화(source) 단위로 다시 뽑은 F1(a) − F1(b)의 95% 구간. 같은 대화의 문장끼리 상관이 있어 문장 단위보다 넓다."""
    groups: dict[str, list[int]] = {}
    for i, r in enumerate(rows):
        groups.setdefault(r.get("source") or f"row{i}", []).append(i)
    keys, rng, diffs = list(groups), random.Random(seed), []
    for _ in range(n_boot):
        idx = [i for k in (rng.choice(keys) for _ in keys) for i in groups[k]]
        diffs.append(prf([(rows[i]["rude"], a[i]) for i in idx])["f1"] - prf([(rows[i]["rude"], b[i]) for i in idx])["f1"])
    diffs.sort()
    return {"conversations": len(keys), "low": round(diffs[int(0.025 * n_boot)], 4), "high": round(diffs[int(0.975 * n_boot) - 1], 4)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True, help="~/data/guard_clf/runs/<이름>/best")
    ap.add_argument("--context", action="store_true", help="앞 NPC 대사를 함께 넣어 학습한 모델 (v2-mix-ctx)")
    ap.add_argument("--select", type=Path, default=HERE / "eval/dev_v1_1.jsonl", help="기준값을 고르는 셋")
    ap.add_argument("--report", type=Path, help="보고하는 셋 (없으면 --select와 같음 → 낙관적)")
    ap.add_argument("--thresholds", help="t_lo,t_hi 고정 (최종 평가). 주면 고르지 않음")
    ap.add_argument("--llm", type=Path, help="보고 셋에 대한 LLM 판정 결과 (baseline_llm.py의 results/llm-*.json)")
    ap.add_argument("--route", choices=["hangul", "all"], default="hangul")
    ap.add_argument("--min-precision", type=float, default=0.95)
    ap.add_argument("--min-npv", type=float, default=0.97)
    a = ap.parse_args()
    report_path = a.report or a.select
    if "test_locked" in report_path.name and not a.thresholds:
        raise SystemExit("잠긴 테스트셋은 미리 고정한 --thresholds로만 잽니다 (보고 고르면 테스트셋이 오염됨)")

    report = load_jsonl(report_path)
    r_scores = model_scores(a.model, report, a.context)
    r_mine = routed(report, a.route)
    if a.thresholds:
        t_lo, t_hi = (float(x) for x in a.thresholds.split(","))
        chosen = {"fixed": True}
    else:
        select = report if report_path == a.select else load_jsonl(a.select)
        s_scores = r_scores if select is report else model_scores(a.model, select, a.context)
        z = choose(select, s_scores, routed(select, a.route), a.min_precision, a.min_npv)
        if z is None:
            raise SystemExit("조건을 만족하는 기준값 쌍이 없습니다 (--min-precision·--min-npv 확인)")
        t_lo, t_hi = z["t_lo"], z["t_hi"]
        chosen = {"fixed": False, "on": a.select.name, "select_zones": z}

    single_th = 0.5
    clf_result = RESULTS / f"clf-{a.model}.json"
    if clf_result.exists():
        single_th = json.loads(clf_result.read_text(encoding="utf-8")).get("chosen", {}).get("threshold", 0.5)
    n_ko = sum(1 for r in report if HANGUL.search(r["text"]))
    out = {"t": datetime.now().isoformat(timespec="seconds"), "model": a.model, "context": a.context, "route": a.route,
           "select": a.select.name, "report": report_path.name, "same_set": report_path == a.select,
           "n": len(report), "n_rude": sum(r["rude"] for r in report), "n_hangul": n_ko,
           "thresholds": {"t_lo": t_lo, "t_hi": t_hi, **chosen},
           "zones": zones(report, r_scores, r_mine, t_lo, t_hi),
           "reliability": reliability(report, r_scores, r_mine),
           "model_alone": {"threshold": single_th, **prf([(r["rude"], int(s >= single_th)) for r, s in zip(report, r_scores)])}}

    if a.llm:
        llm_rows = json.loads(a.llm.read_text(encoding="utf-8"))["rows"]
        llm = {x["text"]: x["pred"] for x in llm_rows if x.get("pred") is not None}
        cas = cascade_preds(report, r_scores, r_mine, t_lo, t_hi, llm)
        both = [i for i, r in enumerate(report) if r["text"] in llm]   # LLM 단독과 같은 문장끼리 비교
        llm_p = [int(llm[r["text"]]) if r["text"] in llm else None for r in report]
        sub = [report[i] for i in both]
        out["llm"] = {"file": a.llm.name, "missing_or_failed": len(report) - len(both)}
        out["compare_same_rows"] = {
            "n": len(both),
            "llm_alone": prf([(report[i]["rude"], llm_p[i]) for i in both]),
            "cascade": prf([(report[i]["rude"], cas[i]) for i in both]),
            "f1_diff_ci95_by_conversation": bootstrap_f1_diff(sub, [cas[i] for i in both], [llm_p[i] for i in both])}
        out["cascade_unjudged"] = sum(1 for p in cas if p is None)
        out["llm_calls_saved"] = round(1 - out["zones"]["llm_share"], 4)

    RESULTS.mkdir(exist_ok=True)
    path = RESULTS / f"cascade-{a.model}-{report_path.stem}-{datetime.now():%Y%m%d-%H%M%S}.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    with RUN_LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps({"t": out["t"], "what": f"cascade:{a.model}", "set": report_path.name, "same_set": out["same_set"],
                            "t_lo": t_lo, "t_hi": t_hi, "llm_share": out["zones"]["llm_share"],
                            **({"f1": out["compare_same_rows"]["cascade"]["f1"]} if a.llm else {})}, ensure_ascii=False) + "\n")

    z = out["zones"]
    print(f"{report_path.name}: {out['n']}문장 (무례 {out['n_rude']}, 한글 포함 {n_ko}), 기준값 t_lo={t_lo} t_hi={t_hi}"
          + ("  ※ 고른 셋에 그대로 보고 (낙관적)" if out["same_set"] else ""))
    print(f"  자동 무례 {z['auto_rude']['n']}문장 정밀도 {z['auto_rude']['precision']} | 자동 아님 {z['auto_not']['n']}문장 "
          f"음성 예측도 {z['auto_not']['npv']} (놓친 무례 {z['auto_not']['missed_rude']}) | LLM으로 {z['to_llm']} ({z['llm_share']:.1%})")
    m = out["model_alone"]
    print(f"  모델 단독(기준값 {m['threshold']}): F1 {m['f1']} 정밀도 {m['precision']} 재현율 {m['recall']}")
    print("  점수 구간별 실제 무례 비율: " + ", ".join(f"{b['score']} {b['rude_rate']}(n={b['n']})" for b in out["reliability"] if b["n"]))
    if a.llm:
        c = out["compare_same_rows"]
        print(f"  같은 {c['n']}문장: LLM 단독 F1 {c['llm_alone']['f1']} (FP {c['llm_alone']['fp']} FN {c['llm_alone']['fn']}) · "
              f"단계적 F1 {c['cascade']['f1']} (FP {c['cascade']['fp']} FN {c['cascade']['fn']}) · "
              f"F1 차이 95% 구간(대화 {c['f1_diff_ci95_by_conversation']['conversations']}개 단위) "
              f"[{c['f1_diff_ci95_by_conversation']['low']}, {c['f1_diff_ci95_by_conversation']['high']}]")
    print(f"  저장: {path.relative_to(HERE.parent.parent)}")


if __name__ == "__main__":
    main()

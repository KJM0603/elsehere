"""모델별 AI 회화 코치 평가 하네스 (S15P31A305-2/3 공용).

예)
  python run_eval.py --models ollama:qwen2.5:1.5b-instruct ollama:qwen2.5:3b-instruct anthropic:claude-haiku-4-5
  python run_eval.py --models ollama:exaone3.5:2.4b --constrain      # 구조화 출력 강제(비교용)
  python run_eval.py --models ollama:qwen2.5:0.5b-instruct --scenario cafe --limit 3

--constrain 없이 돌린 parse 성공률이 '프롬프트만으로 JSON을 지키는 능력'이다. 기본값으로 비교할 것.
결과: results/<시각>/ 에 raw.jsonl(전체 기록), cases.csv(수동 평가용), summary.md(모델별 비교표)
"""
import argparse, csv, json, os, re, statistics
from datetime import datetime
from pathlib import Path

import backends, coach

HERE = Path(__file__).resolve().parent
HANGUL = re.compile(r"[가-힣]")


def load_env():
    env = HERE.parent.parent / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def auto_checks(case, obj):
    """자동으로 판단 가능한 항목. 품질(자연스러움 등)은 사람이 cases.csv에 기록한다.
    schema_raw_ok는 모델 출력 그대로, schema_ok는 서버 후처리(coach.normalize) 적용 후 기준이다."""
    if obj is None:
        return {"schema_raw_ok": False, "schema_ok": False}
    raw_errs = coach.validate(obj)
    obj, fixes = coach.normalize(obj)
    errs = coach.validate(obj)
    out = {"schema_raw_ok": not raw_errs, "schema_ok": not errs, "schema_errors": errs, "fixes": fixes}
    if errs:
        return out
    say = obj["say_this"]
    out["say_this_ok"] = bool(say) and all(s.strip() and not HANGUL.search(s) and len(s.split()) <= 12 for s in say)
    out["npc_ok"] = bool(obj["npc_response"].strip()) and not HANGUL.search(obj["npc_response"])
    out["goal_match"] = obj["goal_success"] == case["expected_goal_success"]
    return out


def run_model(spec, cases, constrain, warmup):
    be = backends.make(spec, constrain)
    if warmup:  # 첫 호출은 모델 로딩 시간이 섞이므로 측정에서 제외
        try:
            be.generate(coach.SYSTEM, coach.user_prompt(cases[0]), coach.SCHEMA)
        except Exception as e:
            print(f"  warmup 실패: {e}")
    rows = []
    for i, c in enumerate(cases, 1):
        raw, info, err = "", {}, None
        try:
            raw, info = be.generate(coach.SYSTEM, coach.user_prompt(c), coach.SCHEMA)
        except Exception as e:
            err = f"request failed: {e}"
        strict, lenient, perr = coach.parse(raw) if raw else (None, None, err or "empty response")
        obj = strict if strict is not None else lenient
        row = {"model": spec, "constrain": constrain, "prompt_version": coach.PROMPT_VERSION, "case_id": c["id"], "scenario": c["scenario"], "tag": c["tag"],
               "input_mode": c["input_mode"], "context": c["context"], "user_input": c["user_input"],
               "expected_goal_success": c["expected_goal_success"], "expected_intent_note": c["expected_intent_note"],
               "raw": raw, "parse_strict": strict is not None, "parse_lenient": obj is not None,
               "parse_error": perr, "output": obj, **info, **auto_checks(c, obj)}
        rows.append(row)
        print(f"  [{i:02d}/{len(cases)}] {c['id']:<14} {info.get('latency_s', 0):5.2f}s  "
              f"strict={'O' if row['parse_strict'] else 'X'} schema={'O' if row.get('schema_ok') else 'X'}")
    return rows


def pct(rows, key):
    return f"{100 * sum(1 for r in rows if r.get(key)) / len(rows):.0f}%" if rows else "-"


def goal_counts(rows):
    """'goal 일치'만 보면 항상 false라고 답해도 높게 나온다(정답 대부분이 false). 성공 감지와 오탐을 따로 센다.
    성공 감지: 정답 true 중 true라고 답한 수 / 정답 true 수 (스키마 실패는 놓친 것으로 셈)
    오탐: 정답 false 중 true라고 답한 수 / 정답 false 중 판정이 나온 수"""
    pos = [r for r in rows if r["expected_goal_success"]]
    neg = [r for r in rows if not r["expected_goal_success"] and "goal_match" in r]
    tp = sum(1 for r in pos if r.get("goal_match"))
    fp = sum(1 for r in neg if not r["goal_match"])
    return f"{tp}/{len(pos)}", f"{fp}/{len(neg)}"


def summarize(all_rows, note=""):
    models = list(dict.fromkeys(r["model"] for r in all_rows))
    scs = sorted({r["scenario"] for r in all_rows})
    lines = ["# 평가 요약", ""] + ([note, ""] if note else []) + [
             "| 모델 | N | parse(엄격) | parse(관대) | 스키마(원본) | 스키마(보정후) | say_this OK | NPC OK | goal 일치 | 성공 감지 | 오탐 | latency 평균 | p50 | p95 |",
             "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for m in models:
        rs = [r for r in all_rows if r["model"] == m]
        lat = sorted(r["latency_s"] for r in rs if r.get("latency_s") is not None)

        def p(q):
            return f"{lat[min(len(lat) - 1, int(q * len(lat)))]:.2f}s" if lat else "-"

        avg = f"{statistics.mean(lat):.2f}s" if lat else "-"
        hit, false_alarm = goal_counts(rs)
        lines.append(f"| {m} | {len(rs)} | {pct(rs, 'parse_strict')} | {pct(rs, 'parse_lenient')} | {pct(rs, 'schema_raw_ok')} | {pct(rs, 'schema_ok')} | "
                     f"{pct(rs, 'say_this_ok')} | {pct(rs, 'npc_ok')} | {pct(rs, 'goal_match')} | {hit} | {false_alarm} | "
                     f"{avg} | {p(0.5)} | {p(0.95)} |")
    lines += ["", "## 상황별 스키마 통과율(보정후)", "", "| 모델 | " + " | ".join(scs) + " |", "|---|" + "---|" * len(scs)]
    for m in models:
        cells = [pct([r for r in all_rows if r["model"] == m and r["scenario"] == s], "schema_ok") for s in scs]
        lines.append(f"| {m} | " + " | ".join(cells) + " |")
    lines += ["", "품질(Context/Intent/Hint/NPC/Scenario, 실사용 가능·애매함·불가능, 이유)은 cases.csv에 사람이 기록한다.",
              "latency는 모델 호출 전체 시간(비스트리밍)이며 첫 호출(warmup)은 제외했다. 하드웨어를 함께 기록할 것."]
    return "\n".join(lines)


def write_csv(path, all_rows):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["model", "case_id", "input_mode", "user_input", "intent", "keywords", "say_this", "npc_response",
                    "goal_success", "expected_goal", "latency_s", "parse_ok", "context_q", "intent_q", "hint_q", "npc_q",
                    "scenario_q", "usable(실사용 가능/애매함/불가능)", "reason"])
        for r in all_rows:
            o = r["output"] if isinstance(r["output"], dict) else {}
            kw = o.get("keywords") if isinstance(o.get("keywords"), list) else []
            st = o.get("say_this") if isinstance(o.get("say_this"), list) else []
            w.writerow([r["model"], r["case_id"], r["input_mode"], r["user_input"], o.get("intent", ""),
                        "; ".join(map(str, kw)), " | ".join(map(str, st)), o.get("npc_response", ""),
                        o.get("goal_success", ""), r["expected_goal_success"], f"{r.get('latency_s', 0):.2f}",
                        r["parse_strict"], "", "", "", "", "", "", ""])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", nargs="+", required=True)
    ap.add_argument("--testset", default=str(HERE / "testset.json"))
    ap.add_argument("--constrain", action="store_true", help="구조화 출력(JSON schema) 강제")
    ap.add_argument("--scenario", help="특정 상황만 (cafe/pharmacy/hotel/restaurant/interview)")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--no-warmup", action="store_true")
    a = ap.parse_args()
    load_env()
    ts = json.loads(Path(a.testset).read_text(encoding="utf-8"))
    cases = [c for c in ts["cases"] if not a.scenario or c["scenario"] == a.scenario][: a.limit]
    out = HERE / "results" / datetime.now().strftime("%Y%m%d-%H%M%S")
    out.mkdir(parents=True, exist_ok=True)

    all_rows = []
    for spec in a.models:
        print(f"== {spec} (constrain={a.constrain}, testset v{ts['version']}, {len(cases)} cases)")
        all_rows += run_model(spec, cases, a.constrain, not a.no_warmup)
    with open(out / "raw.jsonl", "w", encoding="utf-8") as f:
        for r in all_rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    write_csv(out / "cases.csv", all_rows)
    summary = summarize(all_rows, f"prompt v{coach.PROMPT_VERSION} · testset v{ts['version']} · constrain={a.constrain}")
    (out / "summary.md").write_text(summary, encoding="utf-8")
    print(f"\n{summary}\n\n결과 저장: {out}")


if __name__ == "__main__":
    main()

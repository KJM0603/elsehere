"""파일로 받은 모델 출력(llm_baseline/outputs_<model>.json: {case_id: JSON객체 또는 문자열})을 run_eval과 같은 기준으로 채점한다.
latency는 측정할 수 없다(서브에이전트 경유). 예: python score_outputs.py haiku sonnet opus"""
import json, sys
from pathlib import Path
import coach, run_eval

HERE = Path(__file__).resolve().parent
cases = {c["id"]: c for c in json.loads((HERE / "testset.json").read_text(encoding="utf-8"))["cases"]}
lines = ["| 모델 | N | 스키마 | say_this OK | NPC OK | goal 일치 | 성공 감지(정답 true) | 오탐(정답 false) |", "|---|---|---|---|---|---|---|---|"]
for name in sys.argv[1:]:
    outs = json.loads((HERE / "llm_baseline" / f"outputs_{name}.json").read_text(encoding="utf-8"))
    rows = []
    for cid, c in cases.items():
        raw = outs.get(cid)
        strict, lenient, _ = coach.parse(raw) if isinstance(raw, str) else (raw, None, None)
        obj = strict if strict is not None else lenient
        rows.append({**run_eval.auto_checks(c, obj), "obj": obj, "exp": c["expected_goal_success"]})
    pos = [r for r in rows if r["exp"]]; neg = [r for r in rows if not r["exp"]]
    hit = lambda r: isinstance(r["obj"], dict) and r["obj"].get("goal_success") is True
    pct = lambda k: run_eval.pct(rows, k)
    lines.append(f"| {name} | {len(rows)} | {pct('schema_ok')} | {pct('say_this_ok')} | {pct('npc_ok')} | {pct('goal_match')} | "
                 f"{sum(map(hit, pos))}/{len(pos)} | {sum(map(hit, neg))}/{len(neg)} |")
print("\n".join(lines))
(HERE / "llm_baseline" / "summary.md").write_text("\n".join(lines), encoding="utf-8")

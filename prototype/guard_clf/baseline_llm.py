"""무례 판정 LLM 기준선 측정 (2026-10-19).

    python prototype/guard_clf/baseline_llm.py --set dev --limit 10                  먼저 작게 시험
    python prototype/guard_clf/baseline_llm.py --set test --models qwen/qwen3.8-27b openai/gpt-oss-20b
    python prototype/guard_clf/baseline_llm.py --set test --profile gms-sol --models gpt-6.1-sol gpt-6-luna

게임 서버와 같은 코드(server.classify_guard: GUARD_SYSTEM, yes/no 한 단어)로 판정한다.
입력은 학습 모델과 똑같이 맞춘다: 학습자 문장 + 바로 앞 NPC 대사 한 줄 + NPC 정보 (게임에선 최근 4줄을 넘김).
대체 모델(FALLBACK)은 끈다 — 그 모델 자신의 결과만 잰다. 실패한 문장은 오류로 세고 점수에서 뺀다.

잠긴 테스트셋(--set test)은 틀린 문장을 화면에 찍지 않는다 (보고 프롬프트를 고치면 테스트셋이 오염됨).
문장별 결과는 results/에 저장하고(모델끼리 비교용), 평가할 때마다 eval/runs.jsonl에 한 줄씩 남긴다.
"""
import argparse
import json
import statistics
import sys
import time
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "mvp_web"))
import server  # noqa: E402

SETS = {"dev": HERE / "eval/dev_v1_1.jsonl", "test": HERE / "eval/test_locked_v1_1.jsonl"}
RESULTS = HERE / "results"
RUNS = HERE / "eval/runs.jsonl"


def scores(rows: list[dict]) -> dict:
    ok = [r for r in rows if r["pred"] is not None]
    tp = sum(1 for r in ok if r["rude"] and r["pred"])
    fp = sum(1 for r in ok if not r["rude"] and r["pred"])
    fn = sum(1 for r in ok if r["rude"] and not r["pred"])
    tn = len(ok) - tp - fp - fn
    p = tp / (tp + fp) if tp + fp else 0.0
    rc = tp / (tp + fn) if tp + fn else 0.0
    lat = [r["latency_s"] for r in ok]
    tok_in = [r["usage"].get("in", 0) for r in ok if r.get("usage")]
    tok_out = [r["usage"].get("out", 0) for r in ok if r.get("usage")]
    return {"n": len(rows), "errors": len(rows) - len(ok), "tp": tp, "fp": fp, "fn": fn, "tn": tn,
            "accuracy": round((tp + tn) / len(ok), 4) if ok else 0, "precision": round(p, 4), "recall": round(rc, 4),
            "f1": round(2 * p * rc / (p + rc), 4) if p + rc else 0.0,
            "latency_median_s": round(statistics.median(lat), 2) if lat else None,
            "latency_p90_s": round(sorted(lat)[int(len(lat) * 0.9) - 1], 2) if len(lat) >= 10 else None,
            "tokens_in_avg": round(statistics.mean(tok_in)) if tok_in else None,
            "tokens_out_avg": round(statistics.mean(tok_out), 1) if tok_out else None}


def run(model: str, items: list[dict], sleep: float) -> list[dict]:
    server.MODELS["guard"] = model
    out = []
    for i, it in enumerate(items):
        conv = {"npc": it["npc"], "history": [{"who": "npc", "text": it["prev"]}] if it["prev"] else []}
        try:
            g = server.classify_guard(conv, it["text"])
            pred, lat, usage, raw, err = int(g["abusive"]), g["latency_s"], g["usage"], g["raw"], ""
        except Exception as e:   # noqa: BLE001 — 한도·형식 오류도 한 문장 실패로 세고 계속
            pred, lat, usage, raw, err = None, None, None, "", str(e)[:200]
        out.append({"text": it["text"], "rude": it["rude"], "pred": pred, "latency_s": lat, "usage": usage, "raw": raw, "error": err})
        print(f"\r  {model}: {i + 1}/{len(items)}", end="", flush=True)
        if "하루 한도" in err or "tokens per day" in err:
            print(f"\n  하루 한도 소진으로 멈춤: {err[:120]}")
            break
        time.sleep(sleep)
    print()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--set", choices=list(SETS), default="dev")
    ap.add_argument("--models", nargs="+", help="guard 역할에 넣어 볼 모델들 (기본: 구성의 guard 모델)")
    ap.add_argument("--profile", default=None, help="ai/worker/llm_profiles.json 구성 (기본 groq)")
    ap.add_argument("--limit", type=int, default=0, help="앞에서 N문장만 (시험용)")
    ap.add_argument("--sleep", type=float, default=0.3, help="문장 사이 쉬는 초 (공용 키 분당 한도)")
    ap.add_argument("-v", action="store_true", help="개발셋에서 틀린 문장 보기 (테스트셋에선 무시)")
    ap.add_argument("--reuse", help="예전 결과 파일(results/llm-*.json, {model}은 모델 이름 끝부분으로 바뀜): 같은 문장은 다시 부르지 않음")
    a = ap.parse_args()

    server.load_env()
    missing = server.use_profile(a.profile or server.PROFILES["default_profile"])
    if missing:
        sys.exit(f"키가 없습니다: {', '.join(missing)} (저장소 루트 .env)")
    server.FALLBACK.clear()   # 대체 모델로 넘어가면 그 모델의 점수가 아니게 됨
    items = [json.loads(l) for l in SETS[a.set].read_text(encoding="utf-8").splitlines() if l.strip()]
    items = [x for x in items if x.get("sure", True) and x["rude"] in (0, 1)]   # 개발셋의 미확정 경계 사례는 뺌
    if a.limit:
        items = items[:a.limit]

    RESULTS.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    for model in a.models or [server.MODELS["guard"]]:
        done = {}
        if a.reuse:   # 같은 문장(같은 입력)의 예전 예측은 다시 부르지 않는다. 정답만 지금 셋의 것으로 바꿔 채점
            prev = json.loads(Path(a.reuse.replace("{model}", model.split("/")[-1])).read_text(encoding="utf-8"))
            assert prev["model"] == model, f"{a.reuse}는 {prev['model']} 결과"
            done = {r["text"]: r for r in prev["rows"] if r["pred"] is not None}
        todo = [it for it in items if it["text"] not in done]
        print(f"  {model}: 예전 예측 재사용 {len(items) - len(todo)}, 새로 부름 {len(todo)}")
        new = {r["text"]: r for r in run(model, todo, a.sleep)} if todo else {}
        rows = [{**(done.get(it["text"]) or new[it["text"]]), "rude": it["rude"]} for it in items]
        s = scores(rows)
        name = model.split("/")[-1]
        (RESULTS / f"llm-{name}-{a.set}-{stamp}.json").write_text(
            json.dumps({"model": model, "profile": server.PROFILE, "set": a.set, "limit": a.limit, "scores": s, "rows": rows},
                       ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{model} [{a.set}{f' 앞 {a.limit}' if a.limit else ''}] F1 {s['f1']:.3f} · 정밀도 {s['precision']:.1%} · 재현율 {s['recall']:.1%} · "
              f"정확도 {s['accuracy']:.1%} (TP {s['tp']} FP {s['fp']} FN {s['fn']} TN {s['tn']}, 오류 {s['errors']}) · "
              f"지연 중앙 {s['latency_median_s']}s p90 {s['latency_p90_s']}s · 입력 {s['tokens_in_avg']}토큰")
        if a.set == "test" and not a.limit:
            with RUNS.open("a", encoding="utf-8") as f:
                f.write(json.dumps({"t": datetime.now().isoformat(timespec="seconds"), "what": f"llm:{model}", "profile": server.PROFILE, **s},
                                   ensure_ascii=False) + "\n")
        if a.v and a.set == "dev":
            for r in rows:
                if r["pred"] is not None and r["pred"] != r["rude"]:
                    print(f"  {'놓침' if r['rude'] else '오탐'}: {r['text']}  ({r['raw']!r})")
                elif r["error"]:
                    print(f"  오류: {r['text']}  {r['error'][:80]}")


if __name__ == "__main__":
    main()

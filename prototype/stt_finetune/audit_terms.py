"""저장된 게임 녹음 결과(rec-*.json, cond-*.json)에 메뉴·수량·부정어·번역 둔갑 지표를 다시 계산한다 (stt_metrics.py).
다시 인식하지 않고 저장된 인식 문장만 쓴다. 정답 후보(accept)는 지금 collect_prompts.json 기준 (eval_recordings.score와 같음).

  .venv/Scripts/python audit_terms.py results/rec-20261015-215141.json results/cond-20261022-144250.json

출력은 집계만 (문장은 찍지 않는다). 원래 결과의 WER이 그대로 재현되는지도 확인한다.
"""
import argparse
import json
from pathlib import Path

from eval_recordings import MVP, score, summarize


def audit(path):
    d = json.loads(Path(path).read_text(encoding="utf-8"))
    refs = {r["id"]: r for r in json.loads((MVP / "static" / "collect_prompts.json").read_text(encoding="utf-8"))["prompts"]}
    names = d.get("models") or d.get("conditions")
    out = {}
    for m in names:
        rows = [{**score({**refs.get(r["prompt"], {}), "text": r["text"]}, r[m]["hyp"]), "category": r["category"]} for r in d["rows"]]
        s = summarize(rows)
        old = d["summary"][m]["ALL"]["wer"]
        out[m] = {**s, "wer_saved": old, "wer_same": abs(s["wer"] - old) < 0.0015}
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("results", nargs="+")
    ap.add_argument("--json", help="집계를 이 파일로도 저장")
    a = ap.parse_args()
    all_out = {}
    fmt = lambda t: f"{t['missing']}/{t['extra']}/{t['ref']}"
    print(f"{'결과 파일 · 모델':58}{'WER':>7}{'재현':>5}{'메뉴 빠짐/생김/정답':>16}{'수량':>11}{'부정어':>11}{'번역·로마자/한글정답':>16}")
    for p in a.results:
        res = audit(p)
        all_out[Path(p).name] = res
        for m, s in res.items():
            print(f"{(Path(p).stem[-15:] + ' ' + m)[:58]:58}{s['wer'] * 100:6.1f}%{'예' if s['wer_same'] else '아니오':>5}"
                  f"{fmt(s['menu']):>16}{fmt(s['quantity']):>11}{fmt(s['negation']):>11}"
                  f"{str(s['translation']['번역']) + '·' + str(s['translation']['로마자']) + '/' + str(s['translation']['ko_ref']):>16}")
    if a.json:
        Path(a.json).write_text(json.dumps(all_out, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()

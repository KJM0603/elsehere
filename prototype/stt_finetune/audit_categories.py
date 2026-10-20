"""저장된 STT 결과를 원 평가 도구로 범주별 재집계한다. API 호출·음성 재인식 없음.

저장소 루트, STT 가상환경에서:
  python prototype/stt_finetune/audit_categories.py --output docs/ai-plan/stt-category-audit.json

원 결과의 전체·범주별 WER가 재현되는지 확인한 뒤 전사 없는 집계만 출력한다.
정답 후보는 현재 collect_prompts.json을 사용하므로 그 파일의 해시도 함께 기록한다.
"""
import argparse
import hashlib
import json
from pathlib import Path

from eval_local import NORMALIZER
from eval_recordings import score, summarize

ROOT = Path(__file__).resolve().parents[2]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--input", type=Path, default=ROOT / "prototype/stt_finetune/results/rec-20261015-215141.json")
    ap.add_argument("--prompts", type=Path, default=ROOT / "prototype/mvp_web/static/collect_prompts.json")
    ap.add_argument("--output", type=Path)
    args = ap.parse_args()
    data = json.loads(args.input.read_text(encoding="utf-8"))
    refs = {r["id"]: r for r in json.loads(args.prompts.read_text(encoding="utf-8"))["prompts"]}
    result = {
        "source": args.input.name,
        "source_sha256": hashlib.sha256(args.input.read_bytes()).hexdigest(),
        "prompts_sha256": hashlib.sha256(args.prompts.read_bytes()).hexdigest(),
        "evaluator_sha256": {name: hashlib.sha256((Path(__file__).parent / name).read_bytes()).hexdigest()
                             for name in ("eval_local.py", "eval_recordings.py")},
        "speakers": len(data["speakers"]),
        "normalizer": bool(NORMALIZER),
        "aggregation": "reference-word-weighted WER; original evaluator; current prompt accept candidates",
        "models": {},
    }
    for model in data["models"]:
        scored = [(r["category"], score({**refs[r["prompt"]], "text": r["text"]}, r[model]["hyp"]))
                  for r in data["rows"]]
        groups = {"all": [s for _, s in scored], "non_mix": [s for c, s in scored if c != "mix"]}
        groups.update({cat: [s for c, s in scored if c == cat] for cat, _ in scored})
        values = {key: {**summarize(rows), "reference_words": sum(r["ref_words"] for r in rows)}
                  for key, rows in groups.items()}
        for key, original in data["summary"][model].items():
            actual = values["all" if key == "ALL" else key]["wer"]
            if actual != original["wer"]:
                raise ValueError(f"원 평가 재현 실패: {model}/{key}, {actual} != {original['wer']}")
        result["models"][model] = values
    result["original_summary_reproduced"] = True
    output = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.write_text(output, encoding="utf-8")
        print(f"원 전체·범주별 WER 재현 확인. 전사 없는 집계 저장: {args.output}")
    else:
        print(output, end="")


if __name__ == "__main__":
    main()

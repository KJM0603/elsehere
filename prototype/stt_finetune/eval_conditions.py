"""STT 한영 혼합 원인 가르기 (2026-10-20): 같은 대본 녹음을 로컬 모델로 언어 설정·프롬프트를 하나씩 바꿔 다시 인식한다.
외부 API는 부르지 않는다. eval_recordings.py는 로컬 모델을 language="en"으로 고정했으므로, 한국어를 영어로 번역한 결과가
모델 한계인지 이 설정 탓인지 여기서 가른다 (docs/ai-plan/README.md 트랙 B 1단계).

  .venv/Scripts/python eval_conditions.py                              기본: small·small-e1 × (en, auto, ko) × (프롬프트 없음, 있음)
  .venv/Scripts/python eval_conditions.py --models small --langs en auto --limit 4 --device cpu      작게 시험

조건 이름: <모델>/<언어>[+prompt]. 언어 auto면 Whisper가 고른 언어와 그 확률도 남긴다 (혼합 감지기 후보의 출발점).
지표·정규화·정답 후보는 eval_recordings.py와 같다 (score, summarize).
GPU를 쓰므로 게임을 테스트하는 중에는 돌리지 않는다.
결과: results/cond-<시각>.json (리포에 올리지 않음 — 인식 문장이 들어 있음)
"""
import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

from eval_local import load_audio
from eval_recordings import HERE, MVP, load_recordings, score, summarize

MODELS = {"small": "small", "small-e1": "checkpoints/small-lora-e1/ct2",
          "turbo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo",
          "turbo-e1": "checkpoints/turbo-lora-e1/ct2"}   # GPU 서버(H200)에서 같은 71418 세트로 학습한 turbo LoRA


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--speaker")
    ap.add_argument("--models", nargs="+", default=["small", "small-e1"],
                    help=f"{', '.join(MODELS)} 또는 train_lora.py --name으로 학습한 이름 (checkpoints/<이름>/ct2)")
    ap.add_argument("--langs", nargs="+", default=["en", "auto", "ko"], choices=["en", "auto", "ko"])
    ap.add_argument("--prompt", choices=["both", "off", "on"], default="both", help="게임 STT_PROMPT를 initial_prompt로")
    ap.add_argument("--device", default="cuda", choices=["cuda", "cpu"])
    ap.add_argument("--limit", type=int, default=0, help="앞에서 N개만 (시험용)")
    a = ap.parse_args()

    sys.path.insert(0, str(MVP))
    import server   # 게임과 같은 STT 프롬프트
    recs = load_recordings(a.speaker)
    if a.limit:
        recs = recs[:a.limit]
    if not recs:
        sys.exit("녹음이 없습니다. collect.html로 먼저 녹음하세요.")
    cats = json.loads((MVP / "static" / "collect_prompts.json").read_text(encoding="utf-8"))["categories"]
    refs = {r["id"]: r for r in json.loads((MVP / "static" / "collect_prompts.json").read_text(encoding="utf-8"))["prompts"]}
    print(f"녹음 {len(recs)}개, 화자 {sorted({r['speaker'] for r in recs})}", flush=True)

    from faster_whisper import WhisperModel
    audio = [load_audio(MVP / r["file"]) for r in recs]
    prompts = {"off": [None], "on": [server.STT_PROMPT], "both": [None, server.STT_PROMPT]}[a.prompt]
    hyps, detected = {}, {}
    for mname in a.models:
        path = MODELS.get(mname, f"checkpoints/{mname}/ct2")
        if mname not in MODELS and not (HERE / path).exists():
            sys.exit(f"모델 {mname}: {path}가 없습니다")
        model = WhisperModel(str(HERE / path) if (HERE / path).exists() else path, device=a.device,
                             compute_type="float16" if a.device == "cuda" else "int8")
        for lang in a.langs:
            for prompt in prompts:
                cond = f"{mname}/{lang}" + ("+prompt" if prompt else "")
                out, det = [], []
                for x in audio:
                    segs, info = model.transcribe(x, language=None if lang == "auto" else lang, beam_size=5,
                                                  condition_on_previous_text=False, initial_prompt=prompt)
                    out.append(" ".join(s.text.strip() for s in segs).strip())
                    det.append({"language": info.language, "prob": round(info.language_probability, 3)})
                hyps[cond] = out
                if lang == "auto":
                    detected[cond] = det
                print(f"  {cond} 끝", flush=True)
        del model

    conds = list(hyps)
    # 정답 후보(accept)는 지금 collect_prompts.json 기준 (audit_categories.py와 같음)
    rows = {c: [{**score({**refs.get(r["prompt"], {}), **r}, h), "category": r["category"]} for r, h in zip(recs, hyps[c])] for c in conds}
    table = {}
    for c in conds:
        table[c] = {"ALL": summarize(rows[c]), "non_mix": summarize([x for x in rows[c] if x["category"] != "mix"])}
        mix = [x for x in rows[c] if x["category"] == "mix"]
        if mix:
            table[c]["mix"] = summarize(mix)
    if detected:   # 자동 감지: 혼합 문장을 한국어로, 영어 문장을 영어로 골랐는가
        for c, det in detected.items():
            is_mix = [r["category"] == "mix" for r in recs]
            table[c]["detect"] = {"mix_as_ko": f"{sum(1 for d, m in zip(det, is_mix) if m and d['language'] == 'ko')}/{sum(is_mix)}",
                                  "english_as_ko": f"{sum(1 for d, m in zip(det, is_mix) if not m and d['language'] == 'ko')}/{len(is_mix) - sum(is_mix)}"}

    print(f"\n{'조건':26}{'전체 WER':>10}{'혼합 제외':>10}{'혼합 WER':>10}{'한글 유지':>10}{'혼합→ko':>9}{'영어→ko':>9}")
    for c in conds:
        t = table[c]
        print(f"{c:26}{t['ALL']['wer'] * 100:9.1f}%{t['non_mix']['wer'] * 100:9.1f}%"
              + (f"{t['mix']['wer'] * 100:9.1f}%{t['mix']['ko_kept']:>10}" if "mix" in t else f"{'-':>10}{'-':>10}")
              + (f"{t['detect']['mix_as_ko']:>9}{t['detect']['english_as_ko']:>9}" if "detect" in t else ""))

    path = HERE / "results" / f"cond-{datetime.now():%Y%m%d-%H%M%S}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps({"speakers": sorted({r['speaker'] for r in recs}), "conditions": conds, "device": a.device,
                                "categories": {k: v for k, v in cats.items()}, "summary": table,
                                "rows": [{"prompt": r["prompt"], "category": r["category"], "text": r["text"],
                                          **{c: {"hyp": hyps[c][i], "wer": round(rows[c][i]["wer"], 3),
                                                 **(detected[c][i] if c in detected else {})} for c in conds}}
                                         for i, r in enumerate(recs)]}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n결과:", path)


if __name__ == "__main__":
    main()

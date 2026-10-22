"""게임 녹음(collect.html 대본)으로 STT 비교: 지금 게임 경로(Groq turbo + 게임 STT 프롬프트) vs 로컬 모델들. (.venv에서 실행)

  .venv/Scripts/python eval_recordings.py
  .venv/Scripts/python eval_recordings.py --speaker emma --skip-groq

비교 대상 (같은 녹음):
  groq            게임과 같은 server.stt() — whisper-large-v3-turbo API, 게임 STT_PROMPT
  local:<이름>    faster-whisper 로컬 (--local 이름=경로[+prompt], +prompt면 게임 STT_PROMPT를 initial_prompt로)
지표 (분류별): WER(정답 후보 text+accept 중 최소, 단어 수 가중, eval_local.py와 같은 정규화) · 한글 유지(정답에 한글이 있을 때)
  · 그대로 받아씀(err 분류: 틀린 문법을 고치지 않고 정답과 똑같이 적은 비율) · 빈 결과
  · 메뉴·수량·부정어 빠짐/생김, 번역 둔갑 후보 (stt_metrics.py)
녹음은 사용자 본인 목소리라 Groq로 보내도 된다(게임이 평소 하는 일). AI Hub 음성과 섞지 않는다.
결과: results/rec-<시각>.json (리포에 올리지 않음)
"""
import argparse, json, re, statistics, sys, time
from collections import defaultdict
from datetime import datetime
from pathlib import Path

from eval_local import load_audio, wer, words
from stt_metrics import summarize_terms, term_errors, translation_flag

HERE = Path(__file__).resolve().parent
MVP = HERE.parent / "mvp_web"
HANGUL = re.compile(r"[가-힣]")
DEFAULT_LOCAL = ["small=small", "small-e1=checkpoints/small-lora-e1/ct2", "small-e1+prompt=checkpoints/small-lora-e1/ct2+prompt",
                 "turbo+prompt=mobiuslabsgmbh/faster-whisper-large-v3-turbo+prompt"]


def load_recordings(speaker):
    rows = [json.loads(l) for l in (MVP / "data" / "recordings" / "manifest.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    latest = {}
    for r in rows:   # (화자, 문장)마다 마지막 녹음
        if r.get("kind") == "script" and (not speaker or r["speaker"] == speaker):
            latest[(r["speaker"], r["prompt"])] = r
    return sorted((r for r in latest.values() if (MVP / r["file"]).exists()), key=lambda r: (r["speaker"], r["prompt"]))


def score(r, hyp):
    refs = [r["text"], *r.get("accept", [])]
    best = min(refs, key=lambda x: wer(x, hyp))
    return {"wer": wer(best, hyp), "ref_words": len(words(best)), "exact": words(best) == words(hyp),
            "ko_ref": bool(HANGUL.search(r["text"])), "ko_kept": bool(HANGUL.search(hyp)), "empty": not hyp.strip(),
            "terms": term_errors(best, hyp), "translation": translation_flag(r["text"], hyp)}


def summarize(rows):
    n = sum(x["ref_words"] for x in rows)
    ko = [x for x in rows if x["ko_ref"]]
    return {"n": len(rows), "wer": round(sum(x["wer"] * x["ref_words"] for x in rows) / max(n, 1), 3),
            "ko_kept": f"{sum(x['ko_kept'] for x in ko)}/{len(ko)}" if ko else "",
            "exact": f"{sum(x['exact'] for x in rows)}/{len(rows)}", "empty": sum(x["empty"] for x in rows),
            **summarize_terms(rows)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--speaker")
    ap.add_argument("--local", nargs="*", default=DEFAULT_LOCAL, metavar="이름=경로[+prompt]")
    ap.add_argument("--skip-groq", action="store_true")
    ap.add_argument("--pause", type=float, default=3.1, help="Groq 호출 사이 쉬는 초 (분당 요청 한도)")
    a = ap.parse_args()

    sys.path.insert(0, str(MVP))
    import server   # 게임과 같은 STT 호출·프롬프트
    recs = load_recordings(a.speaker)
    if not recs:
        sys.exit("녹음이 없습니다. collect.html로 먼저 녹음하세요.")
    cats = json.loads((MVP / "static" / "collect_prompts.json").read_text(encoding="utf-8"))["categories"]
    print(f"녹음 {len(recs)}개, 화자 {sorted({r['speaker'] for r in recs})}", flush=True)
    hyps = {}   # 모델 → [인식 결과]

    if not a.skip_groq:
        server.load_env()
        server.API_KEY = server.os.environ.get("GROQ_API_KEY") or server.os.environ.get("GROK_API_KEY") or ""
        if not server.API_KEY:
            sys.exit("Groq API 키가 없습니다 (저장소 루트 .env). --skip-groq로 로컬만 비교할 수 있음")
        out = []
        for i, r in enumerate(recs):
            p = MVP / r["file"]
            try:
                out.append(server.stt(p.read_bytes(), r.get("mime") or "audio/webm")["text"])
            except Exception as e:
                print(f"  groq {r['prompt']} 오류: {e}", file=sys.stderr); out.append("")
            if i < len(recs) - 1: time.sleep(a.pause)
        hyps["groq"] = out
        print("  groq 끝", flush=True)

    from faster_whisper import WhisperModel
    audio = [load_audio(MVP / r["file"]) for r in recs]
    loaded = {}
    for spec in a.local:
        name, path = spec.split("=", 1)
        use_prompt = path.endswith("+prompt")
        path = path.removesuffix("+prompt")
        if path not in loaded:
            loaded[path] = WhisperModel(str(HERE / path) if (HERE / path).exists() else path, device="cuda", compute_type="float16")
        m = loaded[path]
        hyps[name] = [" ".join(s.text.strip() for s in m.transcribe(x, language="en", beam_size=5, condition_on_previous_text=False,
                                                                     initial_prompt=server.STT_PROMPT if use_prompt else None)[0]).strip()
                      for x in audio]
        print(f"  {name} 끝", flush=True)

    models = list(hyps)
    rows = {m: [{**score(r, h), "prompt": r["prompt"], "category": r["category"]} for r, h in zip(recs, hyps[m])] for m in models}
    table = {m: {"ALL": summarize(rows[m]), **{c: summarize([x for x in rows[m] if x["category"] == c]) for c in cats
                                               if any(x["category"] == c for x in rows[m])}} for m in models}

    print(f"\nWER (낮을수록 좋음)\n{'분류':22}" + "".join(f"{m:>16}" for m in models))
    for c in ["ALL", *[c for c in cats if c in table[models[0]]]]:
        print(f"{('전체' if c == 'ALL' else cats[c]):22}" + "".join(f"{table[m][c]['wer'] * 100:15.1f}%" for m in models))
    print(f"{'한글 유지 (한영 혼합)':22}" + "".join(f"{table[m]['ALL']['ko_kept']:>16}" for m in models))
    if "err" in table[models[0]]:
        print(f"{'틀린 문법 그대로 적음':22}" + "".join(f"{table[m]['err']['exact']:>16}" for m in models))
    print(f"{'빈 결과':22}" + "".join(f"{table[m]['ALL']['empty']:>16}" for m in models))

    for c in ("mix", "err"):
        if c not in cats: continue
        print(f"\n[{cats[c]}]")
        for i, r in enumerate(recs):
            if r["category"] != c: continue
            print(f"  {r['prompt']} 정답: {r['text']}")
            for m in models:
                print(f"      {m:>15}: {hyps[m][i]}")

    path = HERE / "results" / f"rec-{datetime.now():%Y%m%d-%H%M%S}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps({"speakers": sorted({r['speaker'] for r in recs}), "models": models, "summary": table,
                                "rows": [{"prompt": r["prompt"], "category": r["category"], "text": r["text"],
                                          **{m: {"hyp": hyps[m][i], "wer": round(rows[m][i]["wer"], 3)} for m in models}}
                                         for i, r in enumerate(recs)]}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n결과:", path)


if __name__ == "__main__":
    main()

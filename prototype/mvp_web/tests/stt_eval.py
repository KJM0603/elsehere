"""녹음 평가: collect.html로 모은 대본 녹음을 서버와 같은 STT(server.stt)로 인식해 정답과 비교한다.

    python tests/stt_eval.py                    # 모든 화자
    python tests/stt_eval.py --speaker minsu
    python tests/stt_eval.py --no-prompt        # 한영 혼합 예시 프롬프트(STT_PROMPT)를 빼고 — 프롬프트 효과 비교용

지표 (분류별·화자별):
  WER   단어 오류율. 소문자·구두점 제거, 머뭇거림 말(um, uh, 음, 어 …) 제거, 정답 후보(text + accept) 중 가장 낮은 값
  빈 결과  인식 결과가 비었거나 프롬프트를 되풀이해 버려진 비율 (말이 통째로 사라진 것)
  한글 유지  정답에 한글이 있을 때 인식 결과에도 한글이 남았는지 (번역·음차로 바뀌었는지 보는 참고값)
  지연  STT 호출 시간
Groq Whisper는 qwen과 한도가 따로지만 분당 요청 수가 작아서 호출 사이를 쉰다 (--pause).
결과: results/stt-<시각>.json
"""
import argparse, json, re, statistics, sys, time
from collections import defaultdict
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
import server  # noqa: E402

RESULTS = ROOT / "results"
FILLERS = {"um", "umm", "uh", "uhh", "hmm", "hm", "er", "ah", "음", "어", "으음", "그"}
HANGUL = re.compile(r"[가-힣]")
MIME = {"webm": "audio/webm", "ogg": "audio/ogg", "mp4": "audio/mp4", "wav": "audio/wav", "mp3": "audio/mpeg"}


def words(s: str) -> list[str]:
    s = s.lower().replace("...", " ").replace("wi-fi", "wifi")
    s = re.sub(r"[^\w\s']", " ", s)
    return [w for w in s.split() if w not in FILLERS]


def wer(ref: str, hyp: str) -> float:
    r, h = words(ref), words(hyp)
    if not r:
        return 0.0 if not h else 1.0
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]
            d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
            prev = cur
    return d[len(h)] / len(r)


def load_recordings(speaker: str | None) -> list[dict]:
    """manifest.jsonl에서 (화자, 문장)마다 마지막 녹음만. 파일이 지워진 것은 뺀다."""
    manifest = server.RECORDINGS / "manifest.jsonl"
    if not manifest.exists():
        return []
    latest = {}
    for line in manifest.read_text(encoding="utf-8").splitlines():
        if line.strip():
            r = json.loads(line)
            if r.get("kind") == "script" and (not speaker or r["speaker"] == speaker):
                latest[(r["speaker"], r["prompt"])] = r
    return [r for r in latest.values() if (ROOT / r["file"]).exists()]


def main():
    ap = argparse.ArgumentParser(description="대본 녹음 STT 평가")
    ap.add_argument("--speaker")
    ap.add_argument("--no-prompt", action="store_true", help="STT_PROMPT 없이 인식")
    ap.add_argument("--pause", type=float, default=3.1, help="호출 사이 쉬는 초 (Groq Whisper 분당 요청 한도)")
    ap.add_argument("--limit", type=int, default=0, help="앞에서 N개만 (빠른 확인용)")
    a = ap.parse_args()

    server.load_env()
    server.API_KEY = server.os.environ.get("GROQ_API_KEY") or server.os.environ.get("GROK_API_KEY") or ""
    if not server.API_KEY:
        sys.exit("Groq API 키가 없습니다 (저장소 루트 .env)")
    if a.no_prompt:
        server.STT_PROMPT = ""
    recs = sorted(load_recordings(a.speaker), key=lambda r: (r["speaker"], r["prompt"]))
    if a.limit:
        recs = recs[:a.limit]
    if not recs:
        sys.exit("평가할 녹음이 없습니다. collect.html로 먼저 녹음하세요.")
    cats = json.loads(server.PROMPTS.read_text(encoding="utf-8"))["categories"]
    print(f"녹음 {len(recs)}개, 화자 {len({r['speaker'] for r in recs})}명, 프롬프트 {'없음' if a.no_prompt else '있음'}\n", flush=True)

    rows = []
    for i, r in enumerate(recs):
        path = ROOT / r["file"]
        mime = r.get("mime") or MIME.get(path.suffix[1:], "audio/webm")
        try:
            out = server.stt(path.read_bytes(), mime)
            hyp, lat, err = out["text"], out["latency_s"], ""
        except Exception as e:
            hyp, lat, err = "", None, str(e)[:160]
        refs = [r["text"], *r.get("accept", [])]
        row = {**{k: r[k] for k in ("speaker", "prompt", "category", "text", "file")}, "hyp": hyp, "latency_s": lat, "error": err,
               "wer": min(wer(x, hyp) for x in refs), "empty": not hyp.strip(),
               "ko_ref": bool(HANGUL.search(r["text"])), "ko_kept": bool(HANGUL.search(hyp))}
        rows.append(row)
        print(f"  {r['speaker']:>8} {r['prompt']}  WER {row['wer']:.2f}  {hyp or ('(오류) ' + err if err else '(빈 결과)')}", flush=True)
        if i < len(recs) - 1:
            time.sleep(a.pause)

    def summary(group: list[dict]) -> dict:
        ko = [x for x in group if x["ko_ref"]]
        lats = [x["latency_s"] for x in group if x["latency_s"] is not None]
        return {"n": len(group), "wer": round(statistics.mean(x["wer"] for x in group), 3),
                "empty": sum(x["empty"] for x in group), "errors": sum(bool(x["error"]) for x in group),
                "ko_kept": f"{sum(x['ko_kept'] for x in ko)}/{len(ko)}" if ko else "",
                "latency_median_s": round(statistics.median(lats), 2) if lats else None}

    by_cat, by_speaker = defaultdict(list), defaultdict(list)
    for x in rows:
        by_cat[x["category"]].append(x)
        by_speaker[x["speaker"]].append(x)
    print(f"\n{'분류':14} {'개수':>4} {'WER':>6} {'빈 결과':>6} {'한글 유지':>8} {'지연':>6}")
    table = {}
    for c in list(cats) + sorted(set(by_cat) - set(cats)):
        if c in by_cat:
            s = table[c] = summary(by_cat[c])
            print(f"{cats.get(c, c):14} {s['n']:>4} {s['wer']:>6.2f} {s['empty']:>6} {s['ko_kept']:>8} {s['latency_median_s'] or '-':>6}")
    total = summary(rows)
    print(f"{'전체':14} {total['n']:>4} {total['wer']:>6.2f} {total['empty']:>6} {total['ko_kept']:>8} {total['latency_median_s'] or '-':>6}")
    if len(by_speaker) > 1:
        print("\n화자별 WER: " + ", ".join(f"{k} {summary(v)['wer']:.2f}" for k, v in sorted(by_speaker.items())))
    worst = sorted(rows, key=lambda x: -x["wer"])[:5]
    print("\n가장 많이 틀린 문장:")
    for x in worst:
        print(f"  {x['speaker']} {x['prompt']} WER {x['wer']:.2f}  정답 {x['text']!r} → {x['hyp']!r}")

    RESULTS.mkdir(exist_ok=True)
    out = RESULTS / f"stt-{datetime.now():%Y%m%d-%H%M%S}.json"
    out.write_text(json.dumps({"model": server.MODELS["stt"], "prompt": server.STT_PROMPT, "by_category": table, "total": total,
                               "by_speaker": {k: summary(v) for k, v in by_speaker.items()}, "rows": rows},
                              ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n결과: {out.relative_to(ROOT)}")


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()

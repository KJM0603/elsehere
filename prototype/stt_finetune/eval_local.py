"""로컬 Whisper(faster-whisper)로 prepare_aihub.py가 만든 구간을 받아써 정답과 비교한다. AI Hub 음성은 외부 API로 보내지 않는다.

  python eval_local.py --model small --per-level 40
  python eval_local.py --model mobiuslabsgmbh/faster-whisper-large-v3-turbo --per-level 40

지표 (수준별):
  WER        단어 오류율. Whisper 영어 정규화(숫자·철자 통일, .venv에 transformers가 있을 때) 후 소문자·구두점·머뭇거림 말 제거
  첫·끝 단어  정답의 첫 단어가 인식 앞부분(3단어)에, 끝 단어가 뒷부분에 있는 비율. 낮으면 구간 경계가 말을 자른 것
  지연       구간 하나 받아쓰는 시간
표본은 수준별로 고정 시드로 뽑아 모델끼리 같은 구간을 비교한다. 결과: results/local-<모델>-<시각>.json (리포에 올리지 않음)
"""
import argparse, json, random, re, statistics, time, unicodedata, wave
from collections import defaultdict
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = Path.home() / "data" / "aihub" / "71418"
RESULTS = HERE / "results"
LEVELS = ["IG", "TL", "TM", "TH", "NA"]
FILLERS = {"um", "umm", "uhm", "uh", "uhh", "hmm", "hm", "er", "ah", "음", "어", "으음", "그"}


def _whisper_normalizer():
    """Whisper 논문의 영어 정규화(숫자 "seven thirty" = "7:30", 영·미 철자, 머뭇거림 말 제거). 학습 환경(.venv)에만 있다"""
    try:
        from transformers.models.whisper.english_normalizer import EnglishTextNormalizer
    except ImportError:
        return None
    spelling = next(Path.home().glob(".cache/huggingface/hub/models--openai--whisper-*/snapshots/*/normalizer.json"), None)
    return EnglishTextNormalizer(json.loads(spelling.read_text(encoding="utf-8")) if spelling else {})


NORMALIZER = _whisper_normalizer()


def words(s: str) -> list[str]:
    if NORMALIZER:
        s = unicodedata.normalize("NFC", NORMALIZER(s))   # Whisper 정규화가 NFKD로 한글을 자모로 쪼갬 → 다시 합침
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


def edges(ref: str, hyp: str) -> tuple[bool, bool]:
    r, h = words(ref), words(hyp)
    if not r or not h:
        return False, False
    return r[0] in h[:3], r[-1] in h[-3:]


def load_wav(path: Path):
    """16kHz 모노 16비트 wav → float32 배열. 경로를 넘기면 faster-whisper가 PyAV로 읽는데, 설치된 PyAV와 버전이 안 맞는다"""
    import numpy as np
    with wave.open(str(path)) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768


def load_audio(path: Path):
    """wav는 바로, 브라우저 녹음(webm·ogg·mp4)은 PyAV로 16kHz 모노로 바꿔 읽는다.
    faster-whisper의 decode_audio는 설치된 PyAV에 없는 인자(metadata_errors)를 넘겨 실패한다"""
    if str(path).lower().endswith(".wav"):
        return load_wav(path)
    import av, numpy as np
    out = []
    with av.open(str(path)) as c:
        rs = av.AudioResampler(format="s16", layout="mono", rate=16000)
        for frame in c.decode(audio=0):
            for f in rs.resample(frame):
                out.append(f.to_ndarray().reshape(-1))
        for f in rs.resample(None):
            out.append(f.to_ndarray().reshape(-1))
    return (np.concatenate(out).astype(np.float32) / 32768) if out else np.zeros(0, np.float32)


def sample(manifest: Path, per_level: int, seed: int) -> list[dict]:
    by = defaultdict(list)
    for line in manifest.read_text(encoding="utf-8").splitlines():
        r = json.loads(line); by[r["level"]].append(r)
    rng = random.Random(seed)
    return [r for lv in LEVELS for r in rng.sample(by[lv], min(per_level, len(by[lv])))]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default="small", help="faster-whisper 모델 이름 또는 경로")
    ap.add_argument("--split", default="validation")
    ap.add_argument("--manifest", default="manifest.clean.jsonl", help="split 폴더 안 목록 (짝 오류를 뺀 것이 기본, 없으면 manifest.jsonl)")
    ap.add_argument("--per-level", type=int, default=40)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--device", default="cuda")
    ap.add_argument("--compute-type", default="float16")
    ap.add_argument("--beam", type=int, default=5)
    ap.add_argument("--language", default="en", help="서비스는 ko 고정 (S15P31A305-791 한국어 섞은 모델 비교용)")
    a = ap.parse_args()

    from faster_whisper import WhisperModel
    split_dir = DATA / a.split
    if not (split_dir / a.manifest).exists():
        print(f"{a.manifest}이 없어 manifest.jsonl로 평가 (check_pairs.py를 먼저 돌리면 짝 오류 파일이 빠짐)")
        a.manifest = "manifest.jsonl"
    rows = sample(split_dir / a.manifest, a.per_level, a.seed)
    model = WhisperModel(a.model, device=a.device, compute_type=a.compute_type)
    out = []
    for i, r in enumerate(rows, 1):
        t = time.time()
        segs, _ = model.transcribe(load_wav(split_dir / r["audio"]), language=a.language, beam_size=a.beam,
                                   condition_on_previous_text=False, vad_filter=False)
        hyp = " ".join(s.text.strip() for s in segs)
        first, last = edges(r["text"], hyp)
        out.append({"id": r["id"], "level": r["level"], "duration": r["duration"], "ref": r["text"], "hyp": hyp,
                    "wer": round(wer(r["text"], hyp), 4), "first": first, "last": last, "latency_s": round(time.time() - t, 3)})
        if i % 25 == 0:
            print(f"  {i}/{len(rows)}", flush=True)

    summary = {}
    for lv in LEVELS + ["ALL"]:
        g = [x for x in out if lv == "ALL" or x["level"] == lv]
        if not g: continue
        ref_words = sum(len(words(x["ref"])) for x in g)
        summary[lv] = {"n": len(g),
                       "wer": round(sum(x["wer"] * len(words(x["ref"])) for x in g) / max(ref_words, 1), 4),   # 단어 수 가중
                       "first_ok": round(sum(x["first"] for x in g) / len(g), 3),
                       "last_ok": round(sum(x["last"] for x in g) / len(g), 3),
                       "latency_med_s": round(statistics.median(x["latency_s"] for x in g), 3)}
    RESULTS.mkdir(exist_ok=True)
    name = re.sub(r"[^\w.-]", "_", a.model.split("/")[-1])
    path = RESULTS / f"local-{name}-{datetime.now():%Y%m%d-%H%M%S}.json"
    path.write_text(json.dumps({"model": a.model, "split": a.split, "per_level": a.per_level, "seed": a.seed,
                                "manifest": a.manifest, "whisper_normalizer": NORMALIZER is not None,
                                "beam": a.beam, "summary": summary, "rows": out}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    print("결과:", path)


if __name__ == "__main__":
    main()

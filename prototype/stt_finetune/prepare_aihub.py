"""AI Hub 71418(한국인의 주제적응형 영어말하기) → Whisper 학습용 구간 wav + 목록(jsonl).

  python prepare_aihub.py --split validation
  python prepare_aihub.py --split training --levels IG TL TM --level-hours TL=60 TM=32

원본 파일 하나는 질문 하나에 대한 답 전체(중앙값 88초)라 Whisper가 한 번에 받는 30초를 넘는다.
라벨의 단어별 시각(utterance.words)으로 단어 경계에서 자른다:
  1) <s> ~ </s> 정렬 구간(최대 32초 안팎)을 단위로 삼고
  2) 이어지는 구간을 --max-sec 이하로 합치며, 그보다 긴 구간은 단어 경계에서 고르게 나눈다.
학습에 해로운 구간은 뺀다: 이름 가림(@NAME), 로마자로 적은 한국어(han.geul), 알 수 없는 표시(#), 빈 전사.
zip은 풀지 않고 필요한 파일만 읽는다. AI Hub 데이터라 결과는 리포 밖(--out)에 두고 외부 API로 보내지 않는다.
"""
import argparse, io, json, math, re, sys, time, wave, zipfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path.home() / "Downloads" / "144.한국인의 주제적응형 영어말하기 평가데이터" / "01-1.정식개방데이터"
ZIPS = {"training": ("Training/01.원천데이터/TS.zip", "Training/02.라벨링데이터/TL.zip"),
        "validation": ("Validation/01.원천데이터/VS.zip", "Validation/02.라벨링데이터/VL.zip")}
OUT = Path.home() / "data" / "aihub" / "71418"
SR = 16000
PAD = 0.15   # 자른 구간 앞뒤 여유(초). 단어 시각이 빈틈 없이 붙어 있어 경계가 살짝 잘리는 걸 막는다
LEVELS = ["IG", "TL", "TM", "TH", "NA"]   # 초급 → 원어민

ROMANIZED = re.compile(r"[a-z]\.[a-z]", re.I)   # han.geul, ojing.eo
# 점 없이 로마자로 적은 한국어(neomu, geureonde, yogiyo, tteokbokki): 로마자 표기 음절로만 이뤄지고 영어 사전 빈도가 낮은 단어.
# 게임은 학습자가 섞어 말한 한국어를 한글로 받길 기대하니, 로마자로 배우면 안 된다 (검증셋 구간의 약 3%)
RR_SYLLABLES = re.compile(r"^(?:(?:kk|tt|pp|ss|jj|ch|ng|[gkndrlmbsjchtph])?(?:yae|yeo|wae|ae|ya|eo|ye|wa|oe|yo|wo|we|wi|yu|eu|ui|a|e|o|u|i)(?:ng|[kntlmp])?)+$")


def korean_like(w: str) -> bool:
    from wordfreq import zipf_frequency
    w = w.lower()
    return len(w) >= 3 and bool(RR_SYLLABLES.match(w)) and zipf_frequency(w, "en") < 1.5


DROP_RULES = [("name_mask", lambda w: "@NAME" in w), ("romanized_korean", lambda w: bool(ROMANIZED.search(w))),
              ("unknown_mark", lambda w: "#" in w), ("romanized_korean_plain", korean_like)]


def stem(name):
    return name.rsplit("/", 1)[-1].rsplit(".", 1)[0]


def spans_of(words):
    """<s> ~ </s> 정렬 구간별 단어 목록. 표시 밖에 놓인 단어도 버리지 않는다."""
    spans, cur = [], []
    for w in words:
        n = w["name"]
        if n == "<s>":
            if cur: spans.append(cur)
            cur = []
        elif n == "</s>":
            if cur: spans.append(cur)
            cur = []
        else:
            cur.append({"w": n, "s": float(w["start"]), "e": float(w["end"])})
    if cur: spans.append(cur)
    return spans


def split_long(ws, max_sec):
    """max_sec보다 긴 단어 묶음을 단어 경계에서 거의 같은 길이로 나눈다."""
    dur = ws[-1]["e"] - ws[0]["s"]
    if dur <= max_sec: return [ws]
    k = math.ceil(dur / max_sec)
    out, start = [], 0
    for j in range(1, k):
        target = ws[0]["s"] + dur * j / k
        cut = min(range(start + 1, len(ws)), key=lambda i: abs(ws[i]["s"] - target), default=None)
        if cut is None or cut <= start: continue
        out.append(ws[start:cut]); start = cut
    out.append(ws[start:])
    if len(out) == 1: return out   # 단어 하나가 max_sec보다 긴 경우 — 더 못 나눔 (뒤에서 걸러짐)
    return [p for q in out for p in split_long(q, max_sec)]   # 단어 길이가 고르지 않아 아직 긴 조각만 다시 나눔


def segments(words, max_sec):
    """정렬 구간을 max_sec 이하로 합치거나 나눈 단어 묶음들."""
    pieces = [p for sp in spans_of(words) for p in split_long(sp, max_sec)]
    out, cur = [], []
    for p in pieces:
        if cur and p[-1]["e"] - cur[0]["s"] <= max_sec:
            cur += p
        else:
            if cur: out.append(cur)
            cur = list(p)
    if cur: out.append(cur)
    return out


def read_wav(data):
    with wave.open(io.BytesIO(data)) as w:
        if (w.getframerate(), w.getnchannels(), w.getsampwidth()) != (SR, 1, 2):
            raise ValueError(f"형식 다름: {w.getframerate()}Hz {w.getnchannels()}ch {8 * w.getsampwidth()}bit")
        return w.readframes(w.getnframes())


def write_wav(path, pcm):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--split", choices=list(ZIPS), required=True)
    ap.add_argument("--root", type=Path, default=ROOT, help="AI Hub 압축 파일이 있는 폴더 (01-1.정식개방데이터)")
    ap.add_argument("--out", type=Path, default=OUT)
    ap.add_argument("--max-sec", type=float, default=20.0, help="구간 최대 길이 (Whisper 한계는 30초)")
    ap.add_argument("--min-sec", type=float, default=2.0)
    ap.add_argument("--levels", nargs="+", choices=LEVELS, default=LEVELS)
    ap.add_argument("--max-hours", type=float, default=None, help="이 시간만큼 모이면 멈춤 (초급 수준부터 채움)")
    ap.add_argument("--level-hours", nargs="+", default=[], metavar="LV=H",
                    help="수준별 상한 시간 (예: TL=60 TM=32). 안 적은 수준은 상한 없음")
    ap.add_argument("--limit", type=int, default=None, help="원본 파일 수 제한 (시험용)")
    a = ap.parse_args()
    assert a.max_sec <= 30, "Whisper는 30초까지만 받는다"
    caps = {k: float(v) for k, v in (x.split("=") for x in a.level_hours)}

    wav_zip, lab_zip = (zipfile.ZipFile(a.root / p) for p in ZIPS[a.split])
    wavs = {stem(i.filename): i for i in wav_zip.infolist() if i.filename.lower().endswith(".wav")}
    labs = [i for i in lab_zip.infolist() if i.filename.lower().endswith(".json")]
    print(f"[{a.split}] wav {len(wavs)}개, 라벨 {len(labs)}개, 라벨 없는 wav {len(set(wavs) - {stem(i.filename) for i in labs})}개", flush=True)

    # 라벨을 먼저 다 읽어 수준별로 정렬 (--max-hours면 초급부터 채운다)
    items = []
    for i in labs:
        d = json.loads(lab_zip.read(i).decode("utf-8-sig"))
        lv = d["speaker"]["level"]["final"]
        if lv in a.levels: items.append((LEVELS.index(lv), i.filename, d))
    items.sort(key=lambda x: (x[0], x[1]))
    if a.limit: items = items[:a.limit]

    out_dir = a.out / a.split
    (out_dir / "wav").mkdir(parents=True, exist_ok=True)
    manifest = open(out_dir / "manifest.jsonl", "w", encoding="utf-8")
    kept = Counter(); hours = defaultdict(float); dropped = Counter(); dropped_sec = Counter()
    speakers = set(); t0 = time.time(); total_sec = 0.0
    for n, (_, fname, d) in enumerate(items, 1):
        sid = stem(fname)
        lv = d["speaker"]["level"]["final"]
        if lv in caps and hours[lv] >= caps[lv]: continue
        if sid not in wavs: dropped["no_wav"] += 1; continue
        try:
            pcm = read_wav(wav_zip.read(wavs[sid]))
        except Exception as e:
            dropped["bad_wav"] += 1; print(f"  건너뜀 {sid}: {e}", file=sys.stderr); continue
        n_samples = len(pcm) // 2
        for k, ws in enumerate(segments(d["utterance"].get("words") or [], a.max_sec)):
            text = " ".join(w["w"] for w in ws).strip()
            dur = ws[-1]["e"] - ws[0]["s"]
            reason = "empty" if not text else next((r for r, f in DROP_RULES if any(f(w["w"]) for w in ws)), None)
            if not reason and dur < a.min_sec: reason = "too_short"
            if not reason and dur > 30: reason = "too_long"
            if reason: dropped[reason] += 1; dropped_sec[reason] += dur; continue
            s = max(0, int((ws[0]["s"] - PAD) * SR)); e = min(n_samples, int((ws[-1]["e"] + PAD) * SR))
            seg_id = f"{sid}_{k:02d}"
            write_wav(out_dir / "wav" / f"{seg_id}.wav", pcm[s * 2:e * 2])
            sec = (e - s) / SR
            manifest.write(json.dumps({"id": seg_id, "audio": f"wav/{seg_id}.wav", "text": text, "duration": round(sec, 2),
                                       "level": lv, "speaker": d["speaker"]["id"], "question": d["prompt"]["Question_number"],
                                       "source": sid, "start": round(s / SR, 2), "end": round(e / SR, 2)},
                                      ensure_ascii=False) + "\n")
            kept[lv] += 1; hours[lv] += sec / 3600; total_sec += sec; speakers.add(d["speaker"]["id"])
        if n % 200 == 0:
            print(f"  {n}/{len(items)} 파일, 구간 {sum(kept.values())}개 {total_sec / 3600:.1f}시간, {time.time() - t0:.0f}초", flush=True)
        if a.max_hours and total_sec / 3600 >= a.max_hours:
            print(f"  --max-hours {a.max_hours} 도달, {n}번째 파일에서 멈춤"); break
    manifest.close()

    summary = {"split": a.split, "max_sec": a.max_sec, "min_sec": a.min_sec, "segments": sum(kept.values()),
               "hours": round(total_sec / 3600, 2), "speakers": len(speakers),
               "by_level": {lv: {"segments": kept[lv], "hours": round(hours[lv], 2)} for lv in LEVELS if kept[lv]},
               "dropped": {r: {"count": c, "minutes": round(dropped_sec[r] / 60, 1)} for r, c in dropped.most_common()},
               "elapsed_s": round(time.time() - t0)}
    (out_dir / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

"""TTS 기준선 (트랙 C2, 2026-10-20): make_set.py 문장을 Kokoro로 읽어 합성 시간을 재고, 로컬 Whisper로 다시 받아써 알아듣기 쉬운지 본다.
가상환경이 둘이라 단계를 나눈다 (Kokoro는 워커 .venv, Whisper는 stt_finetune/.venv). 외부 API는 부르지 않는다.

  <워커 .venv>/Scripts/python baseline.py synth --model <kokoro onnx> --voices <voices bin>     CPU, 문장 수×약 1초
  <stt .venv>/Scripts/python baseline.py asr                                                  GPU (게임 테스트 중에는 돌리지 않음)
  python baseline.py report [--log <turns.jsonl>]                                             표 출력 + report.md

synth  워커와 같은 코드(ai/worker/app: npc.Splitter로 조각 나누기, Kokoro 엔진)로 조각마다 합성. 저장본(캐시)은 쓰지 않고 매번 새로 만든다.
       말 속도는 프로토타입과 같은 NPC별 값 (워커 NPC 스트림은 아직 속도를 넘기지 않음 — 보고서 참고).
       시작과 끝에 같은 문장을 5번씩, 중간에는 20문장마다 한 번 읽어 측정 중 CPU 상태가 변했는지 본다 (3D 화면 등이 CPU를 쓰면
       몇 배 느려짐). 기준 문장이 시작의 1.5배를 넘거나 배터리로 돈 구간의 문장은 slow로 표시하고 지연 집계에서 뺀다.
       배터리면 시작하지 않는다 (10/20 측정: 충전기가 끊긴 동안 기준 문장 1.0초 → 7~10초). 멈췄으면 --resume <폴더>로 이어서.
asr    조각을 이어 붙인 음성을 16kHz로 바꿔 faster-whisper(기본 large-v3-turbo, 영어 고정, 프롬프트 없음)로 받아쓴다.
       WER은 stt_finetune/eval_local.py와 같은 정규화("$5" = "five dollars"). Whisper가 관대해서 어색한 발음도 맞게 받아쓸 수 있으니
       낮은 WER은 "알아들을 수 있다"는 뜻이지 "자연스럽다"는 뜻이 아니다. 높은 WER 문장은 직접 들어 확인한다.
report 지연(첫 조각·전체·실시간 배수), 시간 상한(2.5초) 넘는 조각, WER(전체·태그별·목소리별), 나쁜 문장 목록.
       --log를 주면 게임 기록(turns.jsonl의 tts·tts_error)의 실제 합성 시간도 같이 요약한다.
결과: results/c2-<시각>/ (리포에 올리지 않음)
"""
import argparse
import json
import statistics
import sys
import time
import wave
from collections import defaultdict
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
RESULTS = HERE / "results"
CALIB = "Hi! Welcome to Maple Cafe. What can I get for you?"
GAP_S = 0.15            # 조각 사이 무음 (재생할 때 조각이 바로 붙지 않음)
BUDGET_S = 2.5          # 워커 TTS_CHUNK_BUDGET_S 기본값
CALIB_EVERY = 20        # 이만큼마다 기준 문장을 다시 잼
SLOW_X = 1.5            # 기준 문장이 시작의 이 배수를 넘으면 그 구간을 '느림'으로 표시 (10/20 시험 중 1초 → 7초가 1~2분 이어짐)


def latest_run() -> Path:
    runs = sorted(RESULTS.glob("c2-*"))
    if not runs:
        sys.exit("synth를 먼저 돌리세요.")
    return runs[-1]


def read_jsonl(p: Path) -> list[dict]:
    return [json.loads(x) for x in p.read_text(encoding="utf-8").splitlines() if x.strip()]


def write_wav(path: Path, audio, sr: int):
    import numpy as np
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes())


# ---------------------------------------------------------------- synth

def cmd_synth(a):
    import numpy as np
    import onnxruntime
    sys.path.insert(0, str(REPO / "ai" / "worker"))
    from app.npc import Splitter
    from app.tts import Kokoro

    rows = read_jsonl(a.set)
    voices = sorted({r["voice"] for r in rows})
    jobs = [{**r, "key": r["id"]} for r in rows]
    jobs += [{**r, "key": f"{r['id']}__{v}", "voice": v, "speed": 1.0, "panel_of": r["id"]}
             for r in rows if r.get("panel") for v in voices]
    if a.limit:
        jobs = jobs[:a.limit]
    kept = []
    if a.resume:   # 정상 구간에서 잰 것은 두고, 느린 구간·안 한 것만 다시
        run = a.resume
        old = read_jsonl(run / "synth.jsonl") if (run / "synth.jsonl").exists() else []
        if old and (run / "meta.json").exists():
            mark_suspect(old, json.loads((run / "meta.json").read_text(encoding="utf-8")))
        kept = [r for r in old if not r.get("slow")]
        done = {r["key"] for r in kept}
        jobs = [j for j in jobs if j["key"] not in done]
    else:
        run = RESULTS / f"c2-{datetime.now():%Y%m%d-%H%M%S}"
    if on_ac() is False and not a.allow_battery:
        sys.exit("노트북이 배터리로 돌고 있습니다 (Kokoro가 약 7배 느려짐). 충전기를 연결하거나 --allow-battery.")

    t = time.perf_counter()
    k = Kokoro.load(str(a.model), str(a.voices))
    if not k:
        sys.exit(f"Kokoro를 못 읽음: {a.model}, {a.voices}")
    load_s = time.perf_counter() - t
    engine = k.engine

    def synth(text, voice, speed):
        t = time.perf_counter()
        audio, sr = engine.create(text, voice=voice, speed=speed, lang="en-us")
        return audio, sr, time.perf_counter() - t

    def calib():
        return [round(synth(CALIB, "af_heart", 1.0)[2], 3) for _ in range(5)]

    (run / "wav").mkdir(parents=True, exist_ok=True)
    calib_start = calib()
    base = statistics.median(calib_start)
    prev = json.loads((run / "meta.json").read_text(encoding="utf-8")) if (run / "meta.json").exists() else {}
    if kept and not prev.get("calib_base"):   # meta.json을 쓰기 전에 멈춘 폴더: 정상 구간 행의 기준 문장 값으로
        prev["calib_base"] = statistics.median(r["calib_s"] for r in kept)
    if prev.get("calib_base") and base > SLOW_X * prev["calib_base"]:
        sys.exit(f"기준 문장이 {base}초로 처음({prev['calib_base']}초)보다 느립니다. CPU를 쓰는 프로그램을 끄고 다시.")
    base = prev.get("calib_base", base)
    meta = {**prev, "set": str(a.set), "model": Path(a.model).name, "voices_file": Path(a.voices).name,
            "onnxruntime": onnxruntime.__version__, "providers": onnxruntime.get_available_providers(),
            "load_s": round(load_s, 2), "calib_text": CALIB, "calib_base": base,
            "calib_start": prev.get("calib_start", calib_start), "jobs": len(kept) + len(jobs), "gap_s": GAP_S,
            "started": run.name[3:], "resumed": prev.get("resumed", []) + ([datetime.now().isoformat(timespec="seconds")] if a.resume else [])}
    (run / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"모델 적재 {load_s:.1f}초, 기준 문장 {calib_start}, 할 일 {len(jobs)}개 (둔 것 {len(kept)}개) → {run}", flush=True)

    t0 = time.perf_counter()
    with open(run / "synth.jsonl", "w", encoding="utf-8") as out:
        for r in kept:
            out.write(json.dumps(r, ensure_ascii=False) + "\n")
        for i, j in enumerate(jobs, 1):
            if i % CALIB_EVERY == 1:
                now, ac = round(synth(CALIB, "af_heart", 1.0)[2], 3), on_ac()
                if now > SLOW_X * base or ac is False:
                    print(f"  기준 문장 {now}초 (기준 {base}초의 {now / base:.1f}배), 전원 {'어댑터' if ac else '배터리'}"
                          " — 이 구간은 느림으로 표시", flush=True)
            sp = Splitter()
            chunks = sp.feed(j["text"]) + sp.flush()
            parts, info, sr = [], [], 24000
            for c in chunks:
                audio, sr, took = synth(c, j["voice"], j["speed"])
                parts += [audio, np.zeros(int(sr * GAP_S), dtype=audio.dtype)]
                info.append({"text": c, "synth_s": round(took, 3), "audio_s": round(len(audio) / sr, 3)})
            wav = run / "wav" / f"{j['key']}.wav"
            write_wav(wav, np.concatenate(parts[:-1]) if parts else np.zeros(1), sr)
            total = sum(x["synth_s"] for x in info)
            audio_s = sum(x["audio_s"] for x in info)
            rec = {k_: j.get(k_) for k_ in ("key", "id", "npc", "voice", "speed", "text", "source", "tags", "panel_of")}
            rec.update(chunks=info, first_s=info[0]["synth_s"] if info else None, total_s=round(total, 3),
                       audio_s=round(audio_s, 3), rtf=round(total / audio_s, 3) if audio_s else None, wav=wav.name,
                       calib_s=now, ac=ac, slow=now > SLOW_X * base or ac is False)
            out.write(json.dumps(rec, ensure_ascii=False) + "\n")
            out.flush()
            if i % 25 == 0 or i == len(jobs):
                el = time.perf_counter() - t0
                print(f"  {i}/{len(jobs)}  {el / 60:.1f}분 지남, 남은 시간 약 {el / i * (len(jobs) - i) / 60:.1f}분"
                      f"  (최근 첫 조각 {rec['first_s']}초)", flush=True)

    meta["calib_end"] = calib()
    (run / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"기준 문장 끝 {meta['calib_end']} (기준 {base})")


def on_ac() -> bool | None:
    """Windows 어댑터 연결 여부 (GetSystemPowerStatus). 알 수 없으면 None."""
    try:
        import ctypes

        class SPS(ctypes.Structure):
            _fields_ = [("ACLineStatus", ctypes.c_byte), ("BatteryFlag", ctypes.c_byte), ("BatteryLifePercent", ctypes.c_byte),
                        ("SystemStatusFlag", ctypes.c_byte), ("BatteryLifeTime", ctypes.c_ulong), ("BatteryFullLifeTime", ctypes.c_ulong)]
        s = SPS()
        if not ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(s)):
            return None
        return {0: False, 1: True}.get(s.ACLineStatus)
    except (AttributeError, OSError):
        return None


# ---------------------------------------------------------------- asr

def to_16k(x):
    """24kHz → 16kHz (2배 올리고 저역 통과 후 3분의 1로). scipy가 없는 환경이라 직접."""
    import numpy as np
    up, down, half = 2, 3, 60
    n = np.arange(-half, half + 1)
    fc = 0.5 / max(up, down)
    h = 2 * fc * np.sinc(2 * fc * n) * np.hamming(len(n)) * up
    y = np.zeros(len(x) * up, dtype=np.float32)
    y[::up] = x
    return np.convolve(y, h, mode="same")[::down].astype(np.float32)


def cmd_asr(a):
    import numpy as np
    sys.path.insert(0, str(HERE.parent / "stt_finetune"))
    from eval_local import NORMALIZER, wer, words
    from faster_whisper import WhisperModel

    run = a.run or latest_run()
    rows = read_jsonl(run / "synth.jsonl")
    model = WhisperModel(a.whisper, device=a.device, compute_type="float16" if a.device == "cuda" else "int8")
    done = read_jsonl(run / "asr.jsonl") if (run / "asr.jsonl").exists() else []   # 같은 문장·목소리는 다시 합성해도 같은 음성
    keys = {r["key"] for r in rows}
    done = [d for d in done if d["key"] in keys]
    rows = [r for r in rows if r["key"] not in {d["key"] for d in done}]
    print(f"{run.name}: 할 일 {len(rows)}개 (이미 한 것 {len(done)}개), {a.whisper} ({a.device}), "
          f"Whisper 정규화 {'있음' if NORMALIZER else '없음'}", flush=True)
    t0 = time.perf_counter()
    with open(run / "asr.jsonl", "w", encoding="utf-8") as out:
        for d in done:
            out.write(json.dumps(d, ensure_ascii=False) + "\n")
        for i, r in enumerate(rows, 1):
            with wave.open(str(run / "wav" / r["wav"])) as w:
                sr = w.getframerate()
                x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
            if sr == 24000:
                x = to_16k(x)
            t = time.perf_counter()
            segs, _ = model.transcribe(x, language="en", beam_size=5, condition_on_previous_text=False)
            hyp = " ".join(s.text.strip() for s in segs).strip()
            out.write(json.dumps({"key": r["key"], "hyp": hyp, "wer": round(wer(r["text"], hyp), 4),
                                  "ref_words": len(words(r["text"])), "exact": words(r["text"]) == words(hyp),
                                  "asr_s": round(time.perf_counter() - t, 3)}, ensure_ascii=False) + "\n")
            out.flush()
            if i % 50 == 0 or i == len(rows):
                el = time.perf_counter() - t0
                print(f"  {i}/{len(rows)}  {el / 60:.1f}분 지남, 남은 시간 약 {el / i * (len(rows) - i) / 60:.1f}분", flush=True)
    (run / "asr_meta.json").write_text(json.dumps({"whisper": a.whisper, "device": a.device, "language": "en", "beam_size": 5,
                                                   "normalizer": bool(NORMALIZER)}, indent=1), encoding="utf-8")


# ---------------------------------------------------------------- report

def q(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(p * (len(xs) - 1))))] if xs else None


def lat(rows):
    first = [r["first_s"] for r in rows if r["first_s"] is not None]
    chunks = [c["synth_s"] for r in rows for c in r["chunks"]]
    return {"n": len(rows), "first_med": round(statistics.median(first), 2), "first_p90": round(q(first, .9), 2),
            "first_max": round(max(first), 2), "rtf_med": round(statistics.median(r["rtf"] for r in rows if r["rtf"]), 3),
            "chunks": len(chunks), "over_budget": sum(c > BUDGET_S for c in chunks)}


def werstat(rows):
    n = sum(r["ref_words"] for r in rows)
    return {"n": len(rows), "wer": round(sum(r["wer"] * r["ref_words"] for r in rows) / max(n, 1), 3),
            "exact": f"{sum(r['exact'] for r in rows)}/{len(rows)}", "bad": sum(r["wer"] >= 0.2 for r in rows)}


def game_log(path: Path) -> dict:
    """게임(mvp_web) 기록의 실제 합성. cache miss만 합성 시간으로 본다. 날짜별로 나눔 (10/14는 3D 탭과 CPU를 나눠 씀)."""
    by_day = defaultdict(lambda: {"miss": [], "hit": 0, "error": 0})
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        if d.get("kind") == "tts":
            day = by_day[d["t"][:10]]
            if d.get("cache") == "miss":
                day["miss"].append((d["synth_s"], d.get("audio_s") or 0))
            else:
                day["hit"] += 1
        elif d.get("kind") == "tts_error":
            by_day[d["t"][:10]]["error"] += 1
    out = {}
    for day, v in sorted(by_day.items()):
        s = [x[0] for x in v["miss"]]
        out[day] = {"miss": len(s), "hit": v["hit"], "error": v["error"],
                    "synth_med": round(statistics.median(s), 2) if s else None, "synth_p90": round(q(s, .9), 2) if s else None,
                    "over_budget": sum(x > BUDGET_S for x in s)}
    return out


def mark_suspect(rows, meta):
    """기준 문장은 묶음(20문장) 시작에만 재므로 묶음 중간에 느려지면 못 잡는다 (10/20: Rosa 문장이 기준 1.0초 구간에서 3.6~6초).
    다음 묶음의 기준 문장이 느리면 앞 묶음도 slow로 본다. 끝 기준값 없이 멈춘 측정의 마지막 묶음도 slow."""
    base = meta.get("calib_base") or statistics.median(meta["calib_start"])
    windows = []
    for r in rows:   # 파일 순서 = 측정 순서. 같은 기준 값이 이어지는 행이 한 묶음
        if not windows or windows[-1][0] != r["calib_s"]:
            windows.append((r["calib_s"], []))
        windows[-1][1].append(r)
    ends = [w[0] for w in windows[1:]] + [statistics.median(meta["calib_end"]) if meta.get("calib_end") else None]
    for (_, rs), nxt in zip(windows, ends):
        if nxt is None or nxt > SLOW_X * base:
            for r in rs:
                r["slow"] = True


def table(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] +
                     ["| " + " | ".join(str(c) for c in r) + " |" for r in rows])


def cmd_report(a):
    run = a.run or latest_run()
    meta = json.loads((run / "meta.json").read_text(encoding="utf-8"))
    syn = {r["key"]: r for r in read_jsonl(run / "synth.jsonl")}
    asr = {r["key"]: r for r in read_jsonl(run / "asr.jsonl")} if (run / "asr.jsonl").exists() else {}
    rows = [{**s, **asr.get(k, {})} for k, s in syn.items()]
    mark_suspect(rows, meta)
    own = [r for r in rows if not r.get("panel_of")]
    panel = [r for r in rows if r.get("panel_of")]
    md = [f"# TTS 기준선 {run.name}", "",
          f"모델 `{meta['model']}` (onnxruntime {meta['onnxruntime']}, CPU), 문장 {len(own)}개 + 목소리 비교 {len(panel)}개. "
          f"기준 문장 합성 기준값 {meta.get('calib_base', statistics.median(meta['calib_start']))}초"
          + (f", 끝 {statistics.median(meta['calib_end'])}초." if meta.get("calib_end") else " (끝 값 없음: 중간에 멈춘 측정)."), ""]

    slow = [r for r in own if r.get("slow")]
    md += ["## 지연 (NPC별 목소리·속도)", "",
           f"기준 문장이 느려진 구간의 문장 {len(slow)}개는 뺐습니다 (전원·발열 제한이나 다른 프로그램 때문에 CPU가 느려진 구간)." if slow else "", ""]
    by_npc = defaultdict(list)
    for r in own:
        if r.get("slow"):
            continue
        by_npc[r["npc"]].append(r)
    L = [("전체", "", "", lat([r for r in own if not r.get("slow")]))] + [(n, rs[0]["voice"], rs[0]["speed"], lat(rs)) for n, rs in sorted(by_npc.items())]
    md += [table(["NPC", "목소리", "속도", "문장", "첫 조각 중앙", "p90", "최대", "실시간 배수", "조각", f">{BUDGET_S}초"],
                 [(n, v, s, x["n"], x["first_med"], x["first_p90"], x["first_max"], x["rtf_med"], x["chunks"], x["over_budget"])
                  for n, v, s, x in L]), ""]

    if asr:
        md += ["## 역인식 WER (Kokoro → Whisper)", ""]
        groups = [("전체", own)]
        for tag in ["plain", "digits", "price", "dash", "informal", "long", "markup", "hangul"]:
            rs = [r for r in own if (tag in r["tags"]) or (tag == "plain" and not r["tags"])]
            if rs:
                groups.append((tag, rs))
        for src in ["place", "log_reply", "log_greeting"]:
            rs = [r for r in own if r["source"] == src]
            if rs:
                groups.append((f"출처 {src}", rs))
        md += [table(["묶음", "문장", "WER", "완전 일치", "WER≥0.2"],
                     [(g, *werstat(rs).values()) for g, rs in groups]), ""]
        if panel:
            by_v = defaultdict(list)
            for r in panel:
                by_v[r["voice"]].append(r)
            md += ["### 목소리 비교판 (같은 문장, 속도 1.0)", "",
                   table(["목소리", "문장", "WER", "완전 일치", "WER≥0.2", "첫 조각 중앙"],
                         [(v, *werstat(rs).values(), lat(rs)["first_med"]) for v, rs in
                          sorted(by_v.items(), key=lambda x: werstat(x[1])["wer"])]), ""]
        worst = sorted(own, key=lambda r: -r["wer"])[:a.worst]
        md += [f"### WER 높은 문장 {len(worst)}개 (직접 들어 볼 것: wav/<키>.wav)", "",
               table(["키", "NPC", "태그", "WER", "원문", "받아쓴 것"],
                     [(r["key"], r["npc"], ",".join(r["tags"]), r["wer"], r["text"].replace("|", "/"), r["hyp"].replace("|", "/"))
                      for r in worst]), ""]

    top = sorted([r for r in own if not r.get("slow")], key=lambda r: -r["first_s"])[:5]
    md += ["### 첫 조각이 가장 느린 문장", "",
           table(["키", "첫 조각 초", "첫 조각 글자 수", "첫 조각"], [(r["key"], r["first_s"], len(r["chunks"][0]["text"]),
                                                          r["chunks"][0]["text"]) for r in top]), ""]
    if a.log:
        g = game_log(a.log)
        md += ["## 게임 기록의 실제 합성 (mvp_web turns.jsonl, 캐시 miss만)", "",
               table(["날짜", "합성", "캐시 hit", "오류(시간 초과)", "중앙", "p90", f">{BUDGET_S}초"],
                     [(d, v["miss"], v["hit"], v["error"], v["synth_med"], v["synth_p90"], v["over_budget"]) for d, v in g.items()]), ""]
    text = "\n".join(md)
    (run / "report.md").write_text(text, encoding="utf-8")
    print(text)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("synth")
    s.add_argument("--set", type=Path, default=RESULTS / "set-v1.jsonl")
    s.add_argument("--model", type=Path, default=REPO / "ai" / "worker" / "models" / "kokoro-v1.0.int8.onnx")
    s.add_argument("--voices", type=Path, default=REPO / "ai" / "worker" / "models" / "voices-v1.0.bin")
    s.add_argument("--limit", type=int, default=0, help="앞에서 N개만 (시험용)")
    s.add_argument("--resume", type=Path, help="이 결과 폴더에서 느린 구간·안 한 것만 다시")
    s.add_argument("--allow-battery", action="store_true")
    r = sub.add_parser("asr")
    r.add_argument("--run", type=Path)
    r.add_argument("--whisper", default="mobiuslabsgmbh/faster-whisper-large-v3-turbo")
    r.add_argument("--device", default="cuda", choices=["cuda", "cpu"])
    p = sub.add_parser("report")
    p.add_argument("--run", type=Path)
    p.add_argument("--log", type=Path)
    p.add_argument("--worst", type=int, default=15)
    a = ap.parse_args()
    {"synth": cmd_synth, "asr": cmd_asr, "report": cmd_report}[a.cmd](a)


if __name__ == "__main__":
    main()

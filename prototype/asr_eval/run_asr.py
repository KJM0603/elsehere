"""ASR/VAD 평가 (S15P31A305-1). faster-whisper(내장 Silero VAD)로 audio/*.wav를 인식하고
정답(testset.json의 user_input)과 비교한다.

  python run_asr.py --models tiny base small            # 영어/한국어 자동 감지
  python run_asr.py --models small --language en        # 언어 고정 비교
  python run_asr.py --models small --device cpu

지표: WER(단어 오류율, 소문자·구두점 제거), 한글 보존율(한글 포함 정답에서 한글이 인식 결과에 남았는지),
      latency(인식 호출 전체), RTF(처리시간/오디오길이), VAD가 잡은 말 구간 수와 말 비율.
결과: results_asr/<시각>/ 에 raw.jsonl, summary.md
"""
import argparse, json, os, re, statistics, sys, time, wave
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
HANGUL = re.compile(r"[가-힣]")


def add_cuda_dlls():
    """pip의 nvidia-* 패키지(cuBLAS/cuDNN) DLL을 ctranslate2가 찾도록 PATH에 추가 (Windows)."""
    import site
    for base in site.getsitepackages():
        for d in (Path(base) / "nvidia").glob("*/bin"):
            os.add_dll_directory(str(d))
            os.environ["PATH"] = str(d) + os.pathsep + os.environ["PATH"]


def norm(s):
    s = s.lower().replace("...", " ")
    s = re.sub(r"[^\w\s']", " ", s)
    return s.split()


def wer(ref, hyp):
    r, h = norm(ref), norm(hyp)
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


def load_wav(path):
    """16kHz mono 16bit wav -> float32 배열. (faster-whisper가 경로를 받으면 PyAV를 쓰는데, 설치된 PyAV와 버전이 안 맞아 배열로 넘긴다)"""
    import numpy as np
    with wave.open(str(path)) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def duration(path):
    with wave.open(str(path)) as w:
        return w.getnframes() / w.getframerate()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", nargs="+", default=["tiny", "base", "small"])
    ap.add_argument("--language", default=None, help="en/ko, 생략하면 자동 감지")
    ap.add_argument("--device", default="cuda")
    ap.add_argument("--compute-type", default=None)
    ap.add_argument("--no-vad", action="store_true")
    a = ap.parse_args()
    if a.device == "cuda":
        add_cuda_dlls()
    from faster_whisper import WhisperModel

    cases = json.loads((HERE.parent / "slm_eval" / "testset.json").read_text(encoding="utf-8"))["cases"]
    out = HERE / "results_asr" / datetime.now().strftime("%Y%m%d-%H%M%S")
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for name in a.models:
        ct = a.compute_type or ("float16" if a.device == "cuda" else "int8")
        print(f"== whisper {name} ({a.device}/{ct}, lang={a.language or 'auto'}, vad={not a.no_vad})")
        t0 = time.perf_counter()
        model = WhisperModel(name, device=a.device, compute_type=ct)
        print(f"  load {time.perf_counter() - t0:.1f}s")
        wav0 = HERE / "audio" / f"{cases[0]['id']}.wav"
        list(model.transcribe(load_wav(wav0), language=a.language)[0])  # warmup
        for c in cases:
            wav = HERE / "audio" / f"{c['id']}.wav"
            dur = duration(wav)
            t = time.perf_counter()
            segs, info = model.transcribe(load_wav(wav), language=a.language, beam_size=1, vad_filter=not a.no_vad,
                                          vad_parameters={"min_silence_duration_ms": 500})
            segs = list(segs)
            lat = time.perf_counter() - t
            text = " ".join(s.text.strip() for s in segs)
            ref = c["user_input"]
            speech = sum(s.end - s.start for s in segs)
            rows.append({"model": name, "case_id": c["id"], "scenario": c["scenario"], "tag": c["tag"], "ref": ref,
                         "hyp": text, "wer": wer(ref, text), "has_ko_ref": bool(HANGUL.search(ref)),
                         "ko_kept": bool(HANGUL.search(text)), "lang": info.language, "latency_s": lat,
                         "audio_s": dur, "rtf": lat / dur, "n_segments": len(segs), "speech_ratio": speech / dur})
            print(f"  {c['id']:<14} wer={rows[-1]['wer']:.2f} {lat:5.2f}s  {text}")
    (out / "raw.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows), encoding="utf-8")

    def avg(rs, k):
        return statistics.mean(r[k] for r in rs) if rs else float("nan")

    lines = [f"# ASR 평가 요약 (language={a.language or 'auto'}, vad={not a.no_vad}, 합성 음성 25개)", "",
             "| Whisper | WER 전체 | WER 영어만 | WER 한영혼합 | 한글 보존율 | latency 평균 | RTF | 분할 구간 수 |",
             "|---|---|---|---|---|---|---|---|"]
    for m in a.models:
        rs = [r for r in rows if r["model"] == m]
        en = [r for r in rs if not r["has_ko_ref"]]
        ko = [r for r in rs if r["has_ko_ref"]]
        kept = f"{100 * sum(r['ko_kept'] for r in ko) / len(ko):.0f}%" if ko else "-"
        lines.append(f"| {m} | {avg(rs, 'wer'):.2f} | {avg(en, 'wer'):.2f} | {avg(ko, 'wer'):.2f} | {kept} | "
                     f"{avg(rs, 'latency_s'):.2f}s | {avg(rs, 'rtf'):.2f} | {avg(rs, 'n_segments'):.1f} |")
    lines += ["", "합성 음성(Windows TTS) 기준이라 실제 학습자 발화(억양·소음·더듬음)보다 쉬운 조건이다. 실제 녹음으로 재검증이 필요하다."]
    (out / "summary.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n" + "\n".join(lines) + f"\n\n결과 저장: {out}")


if __name__ == "__main__":
    main()

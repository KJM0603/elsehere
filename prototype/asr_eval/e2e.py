"""E2E 지연 측정 (S15P31A305-4 초안): VAD 엔드포인팅 -> ASR -> 코치 LLM. TTS는 아직 미포함.

  python e2e.py --asr small --llm ollama:qwen2.5:1.5b-instruct
  python e2e.py --asr base  --llm ollama:qwen2.5:1.5b-instruct --silence-ms 300 700

단계별 지연 정의 (사용자가 말을 끝낸 시점 = 0):
  endpoint : 말이 끝난 뒤 VAD가 '끝났다'고 판단하기까지의 시간 (min_silence_ms + 모델 판단 오차)
  asr      : 모인 발화를 Whisper가 받아쓰는 시간
  llm      : 코치 LLM이 JSON을 내는 시간 (비스트리밍 전체 시간)
  total    : 위 셋의 합 = 사용자가 체감하는 'AI가 답을 시작하기까지' (TTS 제외)

VAD는 Silero v6(faster-whisper 내장)의 창(32ms)별 말소리 확률을 구한 뒤, 실시간과 동일한 규칙(시작/종료 임계값,
최소 무음 길이)으로 상태를 갱신해 엔드포인트 시점을 얻는다. 모델 호출은 창 단위로 독립이라 확률 값은 실시간 실행과 같다.
"""
import argparse, json, statistics, sys, time, wave
from datetime import datetime
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "slm_eval"))
import backends, coach  # noqa: E402
import run_asr  # noqa: E402

SR, WIN = 16000, 512  # 32ms


def speech_probs(audio):
    from faster_whisper.vad import get_vad_model
    n = len(audio) // WIN * WIN
    t = time.perf_counter()
    p = get_vad_model()(audio[:n].astype(np.float32), num_samples=WIN).reshape(-1)
    return p, (time.perf_counter() - t) / (n // WIN)


def endpoint(probs, silence_ms, start_thr=0.5, end_thr=0.35, min_speech_ms=250):
    """(말 시작 시각, 엔드포인트 확정 시각) 초. 확정 못 하면 (None, None)."""
    win_s = WIN / SR
    need_sil = int(silence_ms / 1000 / win_s)
    need_sp = int(min_speech_ms / 1000 / win_s)
    speech_run, sil_run, start = 0, 0, None
    for i, p in enumerate(probs):
        if start is None:
            speech_run = speech_run + 1 if p >= start_thr else 0
            if speech_run >= need_sp:
                start = (i - speech_run + 1) * win_s
                sil_run = 0
        else:
            sil_run = sil_run + 1 if p < end_thr else 0
            if sil_run >= need_sil:
                return start, (i + 1) * win_s
    return start, None


def add_noise(audio, snr_db, rng):
    sig = np.sqrt(np.mean(audio ** 2) + 1e-9)
    noise = rng.normal(0, sig / (10 ** (snr_db / 20)), len(audio)).astype(np.float32)
    return audio + noise


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--asr", default="small")
    ap.add_argument("--llm", default="ollama:qwen2.5:1.5b-instruct")
    ap.add_argument("--silence-ms", nargs="+", type=int, default=[500])
    ap.add_argument("--snr", type=float, default=None, help="배경 소음 SNR(dB). 생략하면 깨끗한 음성")
    ap.add_argument("--language", default=None)
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    run_asr.add_cuda_dlls()
    from faster_whisper import WhisperModel

    cases = json.loads((HERE.parent / "slm_eval" / "testset.json").read_text(encoding="utf-8"))["cases"][: a.limit]
    rng = np.random.default_rng(0)
    asr = WhisperModel(a.asr, device="cuda", compute_type="float16")
    llm = backends.make(a.llm, constrain=False)
    pad = np.zeros(int(SR * 2.0), dtype=np.float32)  # 실제 마이크는 말 뒤에도 무음이 계속 들어온다
    wav0 = run_asr.load_wav(HERE / "audio" / f"{cases[0]['id']}.wav")
    list(asr.transcribe(wav0, language=a.language)[0])
    llm.generate(coach.SYSTEM, coach.user_prompt(cases[0]), coach.SCHEMA)  # warmup

    out = HERE / "results_e2e" / datetime.now().strftime("%Y%m%d-%H%M%S")
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for sil in a.silence_ms:
        print(f"== asr={a.asr} llm={a.llm} min_silence={sil}ms snr={a.snr}")
        for c in cases:
            speech = run_asr.load_wav(HERE / "audio" / f"{c['id']}.wav")
            if a.snr is not None:
                speech = add_noise(speech, a.snr, rng)
            audio = np.concatenate([speech, pad])
            true_end = len(speech) / SR
            probs, vad_cost = speech_probs(audio)
            start, ep = endpoint(probs, sil)
            row = {"case_id": c["id"], "silence_ms": sil, "snr": a.snr, "true_end_s": true_end, "vad_start_s": start,
                   "vad_ms_per_window": vad_cost * 1000}
            if ep is None:
                row["status"] = "no_endpoint"
            else:
                row["endpoint_delay_s"] = ep - true_end
                row["premature"] = ep < true_end - 0.05  # 말 도중에 끊김
                seg = audio[: int(ep * SR)]
                t = time.perf_counter()
                segs, _ = asr.transcribe(seg, language=a.language, beam_size=1, vad_filter=False)
                text = " ".join(s.text.strip() for s in segs)
                row["asr_s"] = time.perf_counter() - t
                case = dict(c, user_input=text)
                raw, info = llm.generate(coach.SYSTEM, coach.user_prompt(case), coach.SCHEMA)
                row["llm_s"] = info["latency_s"]
                strict, lenient, _ = coach.parse(raw)
                obj, _ = coach.normalize(strict if strict is not None else lenient)
                ok = obj is not None and not coach.validate(obj)
                row.update(status="ok", asr_text=text, ref=c["user_input"], schema_ok=ok, output=obj,
                           goal_match=bool(ok and obj["goal_success"] == c["expected_goal_success"]),
                           total_s=row["endpoint_delay_s"] + row["asr_s"] + row["llm_s"])
                print(f"  {c['id']:<14} ep+{row['endpoint_delay_s']:.2f}s asr {row['asr_s']:.2f}s llm {row['llm_s']:.2f}s "
                      f"= {row['total_s']:.2f}s{'  [끊김]' if row['premature'] else ''}")
            rows.append(row)
    (out / "raw.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows), encoding="utf-8")

    def m(rs, k):
        v = [r[k] for r in rs if k in r]
        return f"{statistics.mean(v):.2f}s" if v else "-"

    lines = [f"# E2E 지연 요약 (asr={a.asr}, llm={a.llm}, snr={a.snr}, TTS 제외)", "",
             "| 무음 임계 | N | 말 도중 끊김 | 끝까지 들음 | 엔드포인트 지연 | ASR | LLM | **합계 평균** | 합계 p95 |",
             "|---|---|---|---|---|---|---|---|---|"]
    for sil in a.silence_ms:
        rs = [r for r in rows if r["silence_ms"] == sil]
        ok_all = [r for r in rs if r["status"] == "ok"]
        cut = sum(r["premature"] for r in ok_all)
        ok = [r for r in ok_all if not r["premature"]]  # 지연 평균은 발화를 끝까지 들은 경우만
        tot = sorted(r["total_s"] for r in ok)
        p95 = f"{tot[min(len(tot) - 1, int(0.95 * len(tot)))]:.2f}s" if tot else "-"
        lines.append(f"| {sil}ms | {len(rs)} | {cut} | {len(ok)} | {m(ok, 'endpoint_delay_s')} | {m(ok, 'asr_s')} | "
                     f"{m(ok, 'llm_s')} | **{m(ok, 'total_s')}** | {p95} |")
    lines += ["", "말 도중 끊김 = 말이 끝나기 전에 VAD가 엔드포인트를 확정한 경우(문장 사이·쉼표 뒤 pause에서 발생). 지연 평균은 끝까지 들은 경우만 집계.", "합성 음성 + 인위적 무음 패딩 기준. 실제 마이크 입력, 네트워크 전송, TTS 시간은 포함되지 않았다."]
    (out / "summary.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n" + "\n".join(lines) + f"\n\n결과 저장: {out}")


if __name__ == "__main__":
    main()

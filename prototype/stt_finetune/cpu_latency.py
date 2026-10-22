"""STT 후보의 CPU 지연 (docs/ai-plan/README.md 트랙 B 실험 순서 3). 배포 서버에 GPU가 없을 때를 가정한다.

  .venv/Scripts/python cpu_latency.py --models turbo turbo-lr1e4 small-e1 --threads 4 8 --beams 5 1

게임 대본 녹음(eval_recordings.load_recordings)을 서비스와 같은 설정(language="ko" + 게임 STT_PROMPT)으로 받아쓴다.
모델마다 앞 2개로 예열한 뒤, 발화 하나를 받아쓰는 데 걸린 시간을 잰다(음성 디코드 제외, 생성기를 끝까지 소비).
지표: 지연 p50·p95·최대, 실시간 배율(받아쓰기 시간 ÷ 음성 길이). int8로 돌린다. LoRA를 합친 모델은 원본과 구조가 같아
같은 조건이면 지연도 같아야 한다 — 차이가 나면 출력 길이(반복·환각) 차이다.
결과: results/cpu-<시각>.json (인식 문장은 넣지 않음)
"""
import argparse
import json
import statistics
import sys
import time
from datetime import datetime

from eval_conditions import MODELS
from eval_local import load_audio
from eval_recordings import HERE, MVP, load_recordings


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--models", nargs="+", default=["turbo", "small-e1"])
    ap.add_argument("--threads", nargs="+", type=int, default=[4, 8])
    ap.add_argument("--beams", nargs="+", type=int, default=[5])
    ap.add_argument("--speaker")
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()

    sys.path.insert(0, str(MVP))
    import server   # 게임과 같은 STT 프롬프트
    from faster_whisper import WhisperModel
    recs = load_recordings(a.speaker)[:a.limit or None]
    audio = [load_audio(MVP / r["file"]) for r in recs]
    secs = [len(x) / 16000 for x in audio]
    print(f"녹음 {len(recs)}개, 길이 중앙 {statistics.median(secs):.1f}초", flush=True)

    out = []
    for mname in a.models:
        path = MODELS.get(mname, f"checkpoints/{mname}/ct2")
        for th in a.threads:
            model = WhisperModel(str(HERE / path) if (HERE / path).exists() else path, device="cpu", compute_type="int8",
                                 cpu_threads=th, num_workers=1)
            for beam in a.beams:
                run = lambda x: list(model.transcribe(x, language="ko", beam_size=beam, condition_on_previous_text=False,
                                                      initial_prompt=server.STT_PROMPT)[0])
                for x in audio[:2]:
                    run(x)
                lat = []
                for x in audio:
                    t0 = time.perf_counter(); run(x); lat.append(time.perf_counter() - t0)
                s = sorted(lat)
                row = {"model": mname, "threads": th, "beam": beam, "n": len(lat), "p50": round(statistics.median(s), 3),
                       "p95": round(s[max(0, int(0.95 * len(s)) - 1)], 3), "max": round(s[-1], 3),
                       "rtf": round(sum(lat) / sum(secs), 3)}
                out.append(row)
                print(json.dumps(row, ensure_ascii=False), flush=True)
            del model

    path = HERE / "results" / f"cpu-{datetime.now():%Y%m%d-%H%M%S}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps({"speakers": sorted({r['speaker'] for r in recs}), "audio_sec_median": round(statistics.median(secs), 2),
                                "rows": out}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("결과:", path)


if __name__ == "__main__":
    main()

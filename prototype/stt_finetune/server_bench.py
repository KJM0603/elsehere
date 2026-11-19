"""배포 서버에서 STT CPU 지연 재기 (S15P31A305-223). 서버 담당자가 사용자 폴더의 가상환경에서 한 번 돌리고 지운다.

  python server_bench.py              small (서비스 후보 small-lr1e4와 같은 구조 — 지연도 같다)
  python server_bench.py --turbo      turbo도 (약 1.6GB 더 받음)

공개 예시 음성(whisper.cpp 저장소의 jfk.wav 11초, 16kHz)을 받아 앞 3초와 11초 전체를 받아쓴다.
wav는 파이썬 wave로 읽는다 — PyAV 버전에 따라 faster_whisper.decode_audio가 실패하는 문제를 피하려고. 게임과 같은 설정
(language="ko" + 게임 STT 프롬프트, beam 5, int8)으로, 스레드 1·2·4개에서 예열 2번 뒤 10번 잰다.
우리 녹음이나 개인정보는 쓰지 않는다. 출력: CPU 정보와 지연 표 (이 출력만 AI 담당에게 보내면 된다)
"""
import argparse
import os
import platform
import statistics
import time
import urllib.request
import wave
from pathlib import Path

STT_PROMPT = "I want... 아이스 라떼... Can I get a muffin, 음, 하나? The bus stop is over there."   # prototype/mvp_web/server.py와 같게
AUDIO_URL = "https://github.com/ggml-org/whisper.cpp/raw/master/samples/jfk.wav"
MODELS = {"small": "Systran/faster-whisper-small", "turbo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo"}


def cpu_name():
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                return line.split(":", 1)[1].strip()
    except OSError:
        pass
    return platform.processor()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--turbo", action="store_true")
    ap.add_argument("--threads", nargs="+", type=int, default=[1, 2, 4])
    ap.add_argument("--reps", type=int, default=10)
    a = ap.parse_args()

    import numpy as np
    from faster_whisper import WhisperModel
    path = Path("jfk.wav")
    if not path.exists():
        urllib.request.urlretrieve(AUDIO_URL, path)
    with wave.open(str(path)) as w:
        assert w.getframerate() == 16000 and w.getnchannels() == 1 and w.getsampwidth() == 2, "16kHz mono 16bit wav가 아님"
        full = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    clips = {"3초": full[:16000 * 3], f"{len(full) / 16000:.0f}초": full}
    print(f"CPU {cpu_name()} · 코어 {os.cpu_count()} · 부하 {os.getloadavg() if hasattr(os, 'getloadavg') else '-'}")
    print(f"{'모델':6}{'스레드':>6}{'음성':>6}{'p50':>8}{'p95':>8}{'최대':>8}")
    for name in ["small"] + (["turbo"] if a.turbo else []):
        for th in a.threads:
            model = WhisperModel(MODELS[name], device="cpu", compute_type="int8", cpu_threads=th, num_workers=1)
            run = lambda x: list(model.transcribe(x, language="ko", beam_size=5, condition_on_previous_text=False,
                                                  initial_prompt=STT_PROMPT)[0])
            for label, x in clips.items():
                run(x); run(x)
                lat = []
                for _ in range(a.reps):
                    t0 = time.perf_counter(); run(x); lat.append(time.perf_counter() - t0)
                s = sorted(lat)
                print(f"{name:6}{th:>6}{label:>6}{statistics.median(s):7.2f}s{s[max(0, int(0.95 * len(s)) - 1)]:7.2f}s{s[-1]:7.2f}s", flush=True)
            del model


if __name__ == "__main__":
    main()

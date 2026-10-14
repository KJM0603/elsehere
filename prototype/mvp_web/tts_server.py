"""NPC 음성 합성 서버 (Kokoro-82M, 8비트 ONNX, CPU). 게임 서버(server.py)가 /api/tts를 이쪽으로 넘긴다.

게임 서버는 파이썬 기본 라이브러리만 쓰므로, Kokoro는 따로 만든 가상환경에서 별도 프로세스로 띄운다.
  python -m venv .venv-tts
  .venv-tts/Scripts/python -m pip install -r tts_requirements.txt
  models/ 에 kokoro-v1.0.int8.onnx, voices-v1.0.bin (README 참고)
  .venv-tts/Scripts/python tts_server.py            # http://127.0.0.1:8012

POST /tts {"text", "voice", "speed"} → audio/wav (24kHz 16bit). 헤더 X-Synth-S(합성 초), X-Audio-S(소리 길이), X-Cache(hit/miss)
GET /health → {"ok": true, "model": ...}
이 PC(i7-13700H) 측정: 실제 NPC 대사 8개 실시간 배수 0.38, 한 문장 0.44~1.16초 (2026-10-14)
"""
import argparse, io, json, sys, threading, time, wave
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent
LOCK = threading.Lock()          # 합성은 한 번에 하나 (CPU를 나눠 쓰면 둘 다 느려짐)
CACHE: OrderedDict = OrderedDict()   # 같은 문장(인사, 다시 듣기, 단어 발음)은 다시 만들지 않는다
CACHE_MAX = 300
KOKORO = None
MODEL = ""


def to_wav(audio: np.ndarray, sr: int) -> bytes:
    pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm)
    return buf.getvalue()


def synth(text: str, voice: str, speed: float) -> tuple[bytes, float, float, bool]:
    key = (text, voice, speed)
    with LOCK:
        if key in CACHE:
            CACHE.move_to_end(key)
            wav, dur = CACHE[key]
            return wav, 0.0, dur, True
        t = time.perf_counter()
        audio, sr = KOKORO.create(text, voice=voice, speed=speed, lang="en-us")
        took = time.perf_counter() - t
        wav, dur = to_wav(audio, sr), len(audio) / sr
        CACHE[key] = (wav, dur)
        if len(CACHE) > CACHE_MAX:
            CACHE.popitem(last=False)
    return wav, took, dur, False


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: bytes, ctype: str, extra: dict | None = None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self._send(200, json.dumps({"ok": True, "model": MODEL}).encode(), "application/json")
        self._send(404, b"{}", "application/json")

    def do_POST(self):
        if self.path != "/tts":
            return self._send(404, b"{}", "application/json")
        try:
            req = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            text = str(req.get("text", "")).strip()[:400]
            if not text:
                return self._send(400, b'{"error":"empty"}', "application/json")
            wav, took, dur, hit = synth(text, str(req.get("voice") or "af_heart"), float(req.get("speed") or 1.0))
            self._send(200, wav, "audio/wav", {"X-Synth-S": f"{took:.3f}", "X-Audio-S": f"{dur:.3f}", "X-Cache": "hit" if hit else "miss"})
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            pass   # 게임 쪽이 기다리다 끊은 요청 (합성본은 캐시에 남아 다음에 바로 씀)
        except Exception as e:
            self._send(500, json.dumps({"error": f"{e.__class__.__name__}: {e}"}).encode(), "application/json")

    def log_message(self, fmt, *args):
        pass


def main():
    global KOKORO, MODEL
    ap = argparse.ArgumentParser(description="Kokoro TTS 서버")
    ap.add_argument("--port", type=int, default=8012)
    ap.add_argument("--model", default=str(HERE / "models" / "kokoro-v1.0.int8.onnx"))
    ap.add_argument("--voices", default=str(HERE / "models" / "voices-v1.0.bin"))
    a = ap.parse_args()
    t = time.perf_counter()
    KOKORO, MODEL = Kokoro(a.model, a.voices), Path(a.model).name
    KOKORO.create("Ready.", voice="af_heart", speed=1.0, lang="en-us")   # 첫 호출 준비 시간을 미리 써 둔다
    print(f"Kokoro TTS: http://127.0.0.1:{a.port}  ({MODEL}, 준비 {time.perf_counter() - t:.1f}s)", flush=True)
    ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()

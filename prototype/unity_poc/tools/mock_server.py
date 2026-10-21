"""Unity WebGL PoC용 목업 서버 (표준 라이브러리만 사용).

- WebGL 빌드(Builds/WebGL)를 Brotli 헤더와 함께 내보낸다.
- AI 워커 계약(docs/api/ai-worker.md)의 모양을 흉내 낸다. 모델은 부르지 않는다.
  POST /v1/npc/reply  SSE: delta* → audio* → done. 첫 글자 지연은 ?first_ms=, 기본 600ms
  GET  /v1/audio/<id> 24kHz 16비트 WAV(사인파, 조각 길이만큼)
  POST /v1/stt        multipart file → WAV 머리만 읽어 표본율·길이를 돌려줌 (내용은 저장하지 않음)

실행: python tools/mock_server.py [--port 8770]
"""

import argparse
import email.parser
import email.policy
import io
import json
import math
import struct
import sys
import time
import uuid
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BUILD_DIR = Path(__file__).resolve().parent.parent / "Builds" / "WebGL"
REPLY_SENTENCES = ["Hi there, welcome to Maple Cafe!", "One latte coming right up. Hot or iced?"]
DELTA_INTERVAL_S = 0.08
TTS_DELAY_S = 0.4
SECONDS_PER_WORD = 0.32
AUDIO_RATE = 24000

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript",
    ".wasm": "application/wasm",
    ".data": "application/octet-stream",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".ico": "image/x-icon",
}

audio_store: dict[str, bytes] = {}


def sine_wav(seconds: float) -> bytes:
    frames = int(seconds * AUDIO_RATE)
    pcm = b"".join(
        struct.pack("<h", int(8000 * math.sin(2 * math.pi * 330 * i / AUDIO_RATE))) for i in range(frames)
    )
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(AUDIO_RATE)
        out.writeframes(pcm)
    return buffer.getvalue()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"   # 길이 없이 보내고 연결을 닫는 방식이라 SSE를 그대로 흘려보낼 수 있다

    def log_message(self, fmt, *args):
        sys.stderr.write(f"{time.strftime('%H:%M:%S')} {self.command} {self.path} {fmt % args}\n")

    def do_GET(self):
        path = urlparse(self.path).path
        if path.startswith("/v1/audio/"):
            self.send_audio(path.rsplit("/", 1)[-1])
        else:
            self.send_static(path)

    def do_POST(self):
        url = urlparse(self.path)
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if url.path == "/v1/npc/reply":
            first_ms = int(parse_qs(url.query).get("first_ms", ["600"])[0])
            self.send_reply(first_ms / 1000)
        elif url.path == "/v1/stt":
            self.send_stt(body)
        else:
            self.send_json(404, {"error": {"code": "not_found"}})

    def send_json(self, status: int, payload: dict):
        data = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_static(self, path: str):
        relative = "index.html" if path in ("", "/") else path.lstrip("/")
        file = (BUILD_DIR / relative).resolve()
        if BUILD_DIR not in file.parents or not file.is_file():
            self.send_json(404, {"error": {"code": "not_found", "path": path}})
            return
        data = file.read_bytes()
        self.send_response(200)
        suffixes = file.suffixes
        if suffixes and suffixes[-1] == ".br":
            self.send_header("Content-Encoding", "br")
            suffixes = suffixes[:-1]
        self.send_header("Content-Type", CONTENT_TYPES.get(suffixes[-1] if suffixes else "", "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def send_event(self, name: str, payload: dict):
        self.wfile.write(f"event: {name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n".encode())
        self.wfile.flush()

    def send_reply(self, first_delay_s: float):
        started = time.perf_counter()
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.flush()
        time.sleep(first_delay_s)

        pending_audio = []   # (보낼 시각, 이벤트) — 문장이 끝나고 TTS_DELAY_S 뒤에 audio를 보낸다
        for seq, sentence in enumerate(REPLY_SENTENCES):
            words = sentence.split(" ")
            for index, word in enumerate(words):
                self.send_event("delta", {"text": word if index == 0 and seq == 0 else " " + word})
                time.sleep(DELTA_INTERVAL_S)
                self.flush_audio(pending_audio)
            audio_id = uuid.uuid4().hex
            duration = round(len(words) * SECONDS_PER_WORD, 2)
            audio_store[audio_id] = sine_wav(duration)
            pending_audio.append((time.perf_counter() + TTS_DELAY_S,
                                  {"seq": seq, "text": sentence, "audio_id": audio_id, "duration_s": duration, "tts": True}))

        while pending_audio:
            time.sleep(0.02)
            self.flush_audio(pending_audio)

        total = time.perf_counter() - started
        self.send_event("done", {"text": " ".join(REPLY_SENTENCES), "first_token_s": first_delay_s,
                                 "total_s": round(total, 2), "usage": []})

    def flush_audio(self, pending_audio: list):
        now = time.perf_counter()
        while pending_audio and pending_audio[0][0] <= now:
            self.send_event("audio", pending_audio.pop(0)[1])

    def send_audio(self, audio_id: str):
        data = audio_store.get(audio_id)
        if data is None:
            self.send_json(404, {"error": {"code": "not_found"}})
            return
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_stt(self, body: bytes):
        message = email.parser.BytesParser(policy=email.policy.default).parsebytes(
            b"Content-Type: " + self.headers.get("Content-Type", "").encode() + b"\r\n\r\n" + body
        )
        file = next((part for part in message.iter_parts() if part.get_param("name", header="content-disposition") == "file"), None)
        if file is None:
            self.send_json(400, {"error": {"code": "empty"}})
            return
        audio = file.get_payload(decode=True)
        try:
            with wave.open(io.BytesIO(audio)) as wav:
                rate, channels, width, frames = wav.getframerate(), wav.getnchannels(), wav.getsampwidth(), wav.getnframes()
        except wave.Error as error:
            self.send_json(400, {"error": {"code": "not_wav", "message": str(error)}})
            return
        audio_s = round(frames / rate, 2)
        self.send_json(200, {"text": f"(mock) {rate}Hz {channels}ch {width * 8}bit {audio_s}s {len(audio)}B",
                             "latency_s": 0.0, "audio_s": audio_s, "usage": []})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8770)
    args = parser.parse_args()
    print(f"serving {BUILD_DIR} on http://127.0.0.1:{args.port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()

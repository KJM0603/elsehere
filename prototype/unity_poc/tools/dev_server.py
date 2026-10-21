"""Unity WebGL 프로토타입 개발 서버 (표준 라이브러리만 사용).

- WebGL 빌드(--build, 기본 Builds/WebGL)를 Brotli 헤더와 함께 내보낸다.
- GET /game/npcs: 대화할 NPC 정의. 웹 프로토타입 장소 파일(prototype/mvp_web/places)의 npc를 그대로 읽는다.
- /v1/*: --worker를 주면 AI 워커로 중계한다. 토큰(X-Internal-Token)은 서버에서만 붙여 브라우저에 보이지 않는다.
  실서비스에서 Spring이 할 중계를 대신하는 것이며, 상태 규칙·크레딧은 없다.
  --worker가 없으면 AI 워커 계약(docs/api/ai-worker.md) 모양만 흉내 낸다. 모델은 부르지 않는다.
    POST /v1/npc/reply  SSE: delta* → audio* → done. 첫 글자 지연은 ?first_ms=, 기본 600ms
    GET  /v1/audio/<id> 24kHz 16비트 WAV(사인파, 조각 길이만큼)
    POST /v1/stt        multipart file → WAV 머리만 읽어 표본율·길이를 돌려줌 (내용은 저장하지 않음)

실행: python tools/dev_server.py [--port 8770] [--build Builds/Game] [--worker http://127.0.0.1:8020 --token <AI_WORKER_TOKEN>]
"""

import argparse
import email.parser
import email.policy
import io
import json
import math
import os
import struct
import sys
import time
import urllib.error
import urllib.request
import uuid
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PROJECT_DIR = Path(__file__).resolve().parent.parent
PLACES_DIR = PROJECT_DIR.parent / "mvp_web" / "places"
BUILD_DIR = PROJECT_DIR / "Builds" / "WebGL"
WORKER_URL = ""
WORKER_TOKEN = ""

# 게임 NPC id → (장소 파일, 처음 말을 걸 때 지시). 대화 중 지시는 TALK_INSTRUCTION 하나를 같이 쓴다.
NPC_SOURCES = {
    "emma": ("cafe", "The learner just walked up to your counter. Greet them warmly in one short sentence "
                     "and ask what they would like."),
    "alex": ("street", "You just stopped the learner on the sidewalk. Politely say excuse me and ask how to get "
                       "to the bus stop, in one or two short sentences."),
}
TALK_INSTRUCTION = "Keep chatting naturally in your role. Answer in one or two short sentences."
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
        if path == "/game/npcs":
            self.send_json(200, load_npcs())
        elif path.startswith("/v1/") and WORKER_URL:
            self.proxy(None)
        elif path.startswith("/v1/audio/"):
            self.send_audio(path.rsplit("/", 1)[-1])
        else:
            self.send_static(path)

    def do_POST(self):
        url = urlparse(self.path)
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if url.path.startswith("/v1/") and WORKER_URL:
            self.proxy(body)
        elif url.path == "/v1/npc/reply":
            first_ms = int(parse_qs(url.query).get("first_ms", ["600"])[0])
            self.send_reply(first_ms / 1000)
        elif url.path == "/v1/stt":
            self.send_stt(body)
        else:
            self.send_json(404, {"error": {"code": "not_found"}})

    def proxy(self, body: bytes | None):
        """AI 워커로 그대로 넘기고 응답을 조각째 흘려보낸다 (SSE가 끊기지 않게 조각마다 flush)."""
        request = urllib.request.Request(WORKER_URL + self.path, data=body, method=self.command)
        for name in ("Content-Type", "Accept"):
            if self.headers.get(name):
                request.add_header(name, self.headers[name])
        request.add_header("X-Internal-Token", WORKER_TOKEN)
        try:
            upstream = urllib.request.urlopen(request, timeout=60)
        except urllib.error.HTTPError as error:
            upstream = error   # 4xx·5xx도 본문(오류 JSON)을 그대로 넘긴다
        except OSError as error:
            self.send_json(502, {"error": {"code": "worker_unreachable", "message": str(error)}})
            return

        with upstream:
            self.send_response(upstream.status)
            for name in ("Content-Type", "Cache-Control", "X-Request-Id", "X-Audio-S"):
                if upstream.headers.get(name):
                    self.send_header(name, upstream.headers[name])
            self.end_headers()
            read = getattr(upstream, "read1", upstream.read)
            while chunk := read(8192):
                self.wfile.write(chunk)
                self.wfile.flush()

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


def load_npcs() -> dict:
    """장소 파일의 npc에서 AI 워커 Npc 칸(id·name·role·facts·scene·tts_voice)만 골라 게임용으로 묶는다."""
    npcs = {}
    for npc_id, (place, greeting) in NPC_SOURCES.items():
        data = json.loads((PLACES_DIR / f"{place}.json").read_text(encoding="utf-8"))["npc"]
        npcs[npc_id] = {
            "npc": {key: data[key] for key in ("id", "name", "role", "facts", "scene", "tts_voice") if key in data},
            "title_ko": data.get("title_ko", ""),
            "greeting_instruction": greeting,
            "talk_instruction": TALK_INSTRUCTION,
        }
    return npcs


def main():
    global BUILD_DIR, WORKER_URL, WORKER_TOKEN
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8770)
    parser.add_argument("--build", default="Builds/WebGL", help="내보낼 WebGL 빌드 폴더 (프로젝트 기준 상대 경로)")
    parser.add_argument("--worker", default="", help="AI 워커 주소. 없으면 목업 응답")
    parser.add_argument("--token", default=os.environ.get("AI_WORKER_TOKEN", ""), help="AI 워커 내부 토큰")
    args = parser.parse_args()
    BUILD_DIR = (PROJECT_DIR / args.build).resolve()
    WORKER_URL = args.worker.rstrip("/")
    WORKER_TOKEN = args.token
    if WORKER_URL and not WORKER_TOKEN:
        parser.error("--worker를 쓰면 --token(또는 AI_WORKER_TOKEN)이 필요합니다")
    print(f"serving {BUILD_DIR} on http://127.0.0.1:{args.port}, ai: {WORKER_URL or 'mock'}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()

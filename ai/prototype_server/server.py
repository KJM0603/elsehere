"""웹 프로토타입용 로컬 AI 서버. NPC 자유 회화(LLM)와 혼합 언어 음성 인식(STT) API를 제공한다.

프론트엔드 개발 서버(Vite)가 /api 요청을 이 서버로 넘긴다. 127.0.0.1에서만 듣고,
로컬 화면이 보낸 요청만 받는다. 발화·음성·API 키는 로그에 남기지 않는다.
"""
import argparse
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import sys
import threading
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from ai.prototype_server import npc_dialogue, stt  # noqa: E402

# 서버 폴더의 .env를 먼저 읽고, 55번 프로토타입처럼 저장소 최상위 .env의 GROQ_API_KEY도 쓴다.
ENV_FILES = (Path(__file__).resolve().parent / ".env", Path(__file__).resolve().parents[2] / ".env")
LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1")
GAME_URL = os.environ.get("GAME_URL", "http://localhost:5173/")
MAX_JSON_BYTES = 16 * 1024
MAX_AUDIO_BYTES = 4 * 1024 * 1024
AUDIO_TYPES = ("audio/webm", "audio/ogg", "audio/wav", "audio/mp4")
# 모델 호출은 느리므로 동시에 처리하는 요청 수를 제한한다.
CAPACITY = threading.BoundedSemaphore(4)

TURN_PATH = re.compile(r"^/api/conversations/(conv_[0-9a-f]{16})/(turns|end)$")

conversations = npc_dialogue.ConversationStore()


class Handler(BaseHTTPRequestHandler):
    server_version = "LanguageTownPrototype/1.0"

    def log_message(self, *_):
        pass  # 발화 내용이 경로·본문에 섞일 수 있어 요청 로그를 남기지 않는다.

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/":
            return self.send_page()
        if self.path != "/api/health":
            return self.send_json(404, {"error": "not_found"})
        self.send_json(200, {
            "status": "ok",
            "llmConfigured": npc_dialogue.configured(),
            "llmProvider": npc_dialogue.provider(),
            "llmModel": npc_dialogue.model_name() or None,
            "sttAvailable": stt.available(),
            "sttReady": stt.ready(),
            "sttModel": stt.model_name(),
        })

    def send_page(self):
        """API 전용 서버라 주소창으로 열면 게임 화면(개발 서버)으로 보낸다."""
        self.send_response(302)
        self.send_header("Location", GAME_URL)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).hostname not in LOCAL_HOSTS:
            return self.send_json(403, {"error": "origin_not_allowed"})
        if self.path == "/api/transcribe":
            return self.transcribe()
        if self.path == "/api/conversations":
            return self.with_capacity(self.start_conversation)
        match = TURN_PATH.match(self.path)
        if not match:
            return self.send_json(404, {"error": "not_found"})
        conversation_id, action = match.groups()
        if action == "turns":
            return self.with_capacity(lambda: self.send_turn(conversation_id))
        return self.with_capacity(lambda: self.end_conversation(conversation_id))

    def with_capacity(self, handle):
        if not CAPACITY.acquire(blocking=False):
            return self.send_json(429, {"error": "busy"})
        try:
            handle()
        except npc_dialogue.UnknownConversation:
            self.send_json(404, {"error": "conversation_not_found"})
        except npc_dialogue.ProviderError as error:
            status = 503 if str(error) == "provider_not_configured" else 502
            self.send_json(status, {"error": str(error)})
        except ValueError:
            self.send_json(400, {"error": "invalid_request"})
        finally:
            CAPACITY.release()

    def read_json(self):
        size = int(self.headers.get("Content-Length", "0"))
        if not 0 <= size <= MAX_JSON_BYTES:
            raise ValueError("invalid_body_size")
        if size and self.headers.get_content_type() != "application/json":
            raise ValueError("expected_json")
        data = json.loads(self.rfile.read(size)) if size else {}
        if not isinstance(data, dict):
            raise ValueError("expected_object")
        return data

    def start_conversation(self):
        data = self.read_json()
        if not npc_dialogue.configured():
            raise npc_dialogue.ProviderError("provider_not_configured")
        result = npc_dialogue.start(conversations, data.get("npcId"), data.get("trigger"),
                                    data.get("introLine"))
        self.send_json(200, result)

    def send_turn(self, conversation_id):
        data = self.read_json()
        self.send_json(200, npc_dialogue.reply(conversations, conversation_id, data.get("text")))

    def end_conversation(self, conversation_id):
        self.read_json()
        self.send_json(200, npc_dialogue.finish(conversations, conversation_id))

    def transcribe(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            size = -1
        if not 0 < size <= MAX_AUDIO_BYTES:
            return self.send_json(413, {"error": "invalid_audio_size"})
        if self.headers.get_content_type() not in AUDIO_TYPES:
            return self.send_json(415, {"error": "expected_audio"})
        if not stt.available():
            return self.send_json(503, {"error": "stt_not_installed"})
        body = self.rfile.read(size)
        try:
            self.send_json(200, stt.transcribe(body))
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except (RuntimeError, OSError):
            self.send_json(503, {"error": "stt_unavailable"})


def warm_up_stt():
    try:
        stt.warmup()
        print(f"STT ready: {stt.model_name()}", flush=True)
    except (RuntimeError, OSError, ValueError) as error:
        print(f"STT unavailable: {type(error).__name__}", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8766)
    args = parser.parse_args()
    for env_file in ENV_FILES:
        npc_dialogue.load_env_file(env_file)
    if stt.available():
        # 모델 로딩에 시간이 걸리므로 서버를 먼저 띄우고 뒤에서 준비한다.
        threading.Thread(target=warm_up_stt, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    # 파이프로 받은 출력이 Windows에서 깨지지 않도록 영어로 남긴다.
    source = {"api": npc_dialogue.api_base(), "claude-cli": "Claude CLI (no API key, temporary)",
              None: "none"}[npc_dialogue.provider()]
    print(f"Prototype AI server: http://127.0.0.1:{args.port}  LLM: {source} "
          f"{npc_dialogue.model_name()}  STT: {'installed' if stt.available() else 'not installed'}",
          flush=True)
    if not npc_dialogue.configured():
        print("No API key: NPC conversation is unavailable. Put GROQ_API_KEY=... in the "
              "repository root .env and restart.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

"""Local prototype server: WebGL static files + same-origin coaching API."""
import argparse
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import threading
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ai import coach
from backend import stt
from backend import translation

CAPACITY = threading.BoundedSemaphore(4)


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm", ".data": "application/octet-stream", ".js": "application/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "frontend/unity/Builds/WebGL"), **kwargs)

    def log_message(self, *_):
        pass  # Never log utterances or provider secrets.

    def json_response(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/health":
            return self.json_response(200, {"status": "ok", "llmConfigured": coach.configured(),
                                            "sttAvailable": stt.ready(), "sttModel": stt.model_name(),
                                            "translationAvailable": translation.ready()})
        if self.path.startswith("/api/"):
            return self.json_response(404, {"error": "not_found"})
        super().do_GET()

    def list_directory(self, path):
        self.send_error(404, "Build WebGL first; directory listing is disabled")
        return None

    def do_POST(self):
        # Only our local same-origin frontend may initiate browser API requests.
        origin = self.headers.get("Origin")
        if origin and urlparse(origin).netloc != self.headers.get("Host"):
            return self.json_response(403, {"error": "origin_not_allowed"})
        route = self.path.removeprefix("/api/")
        if self.path not in ("/api/dialogue", "/api/recommend", "/api/translate", "/api/transcribe"):
            return self.json_response(404, {"error": "not_found"})
        if self.path == "/api/transcribe":
            return self.transcribe_audio()
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 131072:
                return self.json_response(413, {"error": "invalid_body_size"})
            if self.headers.get_content_type() != "application/json":
                return self.json_response(415, {"error": "expected_json"})
            self.connection.settimeout(12)
            data = coach.validate(json.loads(self.rfile.read(size)))
        except (ValueError, OSError):
            return self.json_response(400, {"error": "invalid_request"})
        if not CAPACITY.acquire(blocking=False):
            return self.json_response(429, {"error": "busy"})
        try:
            if route == "translate" and translation.ready():
                try:
                    return self.json_response(200, translation.translate(data.get("partial", ""), data.get("sourceLanguage", "en")))
                except ValueError:
                    return self.json_response(400, {"error": "invalid_translation_request"})
                except (RuntimeError, OSError):
                    pass  # A configured LLM may still be available.
            self.json_response(200, coach.complete(route, data))
        finally:
            CAPACITY.release()

    def transcribe_audio(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4 * 1024 * 1024:
                return self.json_response(413, {"error": "invalid_audio_size"})
            if self.headers.get_content_type() not in ("audio/webm", "audio/ogg", "audio/wav", "audio/mp4"):
                return self.json_response(415, {"error": "expected_audio"})
            if not stt.available():
                return self.json_response(503, {"error": "stt_not_installed"})
            self.connection.settimeout(40)
            body = self.rfile.read(size)
            return self.json_response(200, stt.transcribe(body))
        except ValueError:
            return self.json_response(400, {"error": "invalid_audio"})
        except (RuntimeError, OSError):
            return self.json_response(503, {"error": "stt_unavailable"})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if stt.available():
        try:
            stt.warmup()
        except (RuntimeError, OSError, ValueError) as error:
            print(f"Local STT unavailable: {type(error).__name__}", flush=True)
    if translation.available():
        try:
            translation.warmup()
        except (RuntimeError, OSError, ValueError) as error:
            print(f"Local translation unavailable: {type(error).__name__}", flush=True)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Language Town: http://127.0.0.1:{args.port}  (LLM: {coach.configured()}, STT: {stt.ready()})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

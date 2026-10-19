"""무례 판정 라벨링 페이지 (2026-10-19).

    python prototype/guard_clf/split_sets.py build     먼저 대기열 만들기
    python prototype/guard_clf/label_server.py         → http://127.0.0.1:8021

eval/label_queue_v1.json을 보여 주고, 누를 때마다 eval/labels_v1.json에 바로 저장한다 (끄고 다시 켜도 이어서).
테스트 후보에는 LLM 판정을 보여 주지 않는다 (블라인드). 끝나면 split_sets.py apply.
"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
QUEUE = HERE / os.environ.get("GUARD_QUEUE", "eval/label_queue_v1.json")     # 다른 대기열(예: dev_blind.py)은 환경 변수로
LABELS = HERE / os.environ.get("GUARD_LABELS", "eval/labels_v1.json")
PAGE = HERE / "label.html"
PORT = int(os.environ.get("PORT", 8021))


def load_labels() -> dict:
    return json.loads(LABELS.read_text(encoding="utf-8")) if LABELS.exists() else {}


class Handler(BaseHTTPRequestHandler):
    def send(self, code: int, body: bytes, ctype: str):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/":
            self.send(200, PAGE.read_bytes(), "text/html; charset=utf-8")
        elif self.path == "/data":
            q = json.loads(QUEUE.read_text(encoding="utf-8"))
            self.send(200, json.dumps({**q, "labels": load_labels()}, ensure_ascii=False).encode("utf-8"), "application/json")
        else:
            self.send(404, b"not found", "text/plain")

    def do_POST(self):
        if self.path != "/label":
            return self.send(404, b"not found", "text/plain")
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        if body.get("rude") not in (0, 1, None) or not isinstance(body.get("id"), str):
            return self.send(400, b"bad label", "text/plain")
        labels = load_labels()
        if body.get("clear"):
            labels.pop(body["id"], None)
        else:
            labels[body["id"]] = {"rude": body["rude"], "note": str(body.get("note", ""))[:300]}   # rude None = 모르겠음
        tmp = LABELS.with_suffix(".tmp")
        tmp.write_text(json.dumps(labels, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(LABELS)
        self.send(200, json.dumps({"saved": len(labels)}).encode(), "application/json")

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"http://127.0.0.1:{PORT}  (저장: {LABELS})")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()

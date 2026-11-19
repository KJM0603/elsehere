"""캐릭터 랩 정적 서버 + 화면 저장(POST /snap?name=...).

미리보기 창이 가려져 있어도 페이지가 직접 렌더링한 PNG를 --snap-dir에 저장해 확인할 수 있다.
"""
import argparse
import functools
import http.server
import pathlib
import re
from urllib.parse import parse_qs, urlparse

ROOT = pathlib.Path(__file__).resolve().parent


class Handler(http.server.SimpleHTTPRequestHandler):
    snap_dir: pathlib.Path

    def do_POST(self):
        url = urlparse(self.path)
        if url.path != "/snap":
            self.send_error(404)
            return
        name = parse_qs(url.query).get("name", ["snap"])[0]
        name = re.sub(r"[^\w-]", "_", name)[:60] or "snap"
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.snap_dir.mkdir(parents=True, exist_ok=True)
        (self.snap_dir / f"{name}.png").write_bytes(body)
        self.send_response(204)
        self.end_headers()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8030)
    ap.add_argument("--snap-dir", default=str(ROOT / "_snaps"))
    args = ap.parse_args()
    Handler.snap_dir = pathlib.Path(args.snap_dir)
    handler = functools.partial(Handler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as srv:
        print(f"character lab: http://127.0.0.1:{args.port}  snaps → {Handler.snap_dir}")
        srv.serve_forever()


if __name__ == "__main__":
    main()

"""icon_render.html жіберген PNG-терді icons/ папкасына сақтайтын шағын жергілікті сервер (тек localhost)."""
import http.server, pathlib, re

OUT = pathlib.Path(__file__).resolve().parent.parent / "icons"


class H(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "http://localhost:8765")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()

    def do_POST(self):
        name = self.path.strip("/")
        if not re.fullmatch(r"icon-[a-z0-9-]+\.png", name):
            self.send_response(400); self._cors(); self.end_headers(); return
        data = self.rfile.read(int(self.headers["Content-Length"]))
        (OUT / name).write_bytes(data)
        print("saved", name, len(data))
        self.send_response(200); self._cors(); self.end_headers()


http.server.HTTPServer(("127.0.0.1", 8766), H).serve_forever()

"""Loopback-only viewer and step bridge. Run only your trusted local Verilog."""
import argparse
from functools import partial
from http.server import HTTPServer, SimpleHTTPRequestHandler
import json
from pathlib import Path
import subprocess
from urllib.parse import urlsplit
from boardrun.live import DEFAULT_PORTS, make_testbench, run_steps
from boardrun.simulate import GENERATIONS
from boardrun.workspace import run_project

ROOT = Path(__file__).resolve().parents[1]


def handler_for(sources, top, mapping, generation, port, enable_editor=False):
    origin = f"http://127.0.0.1:{port}"
    host = f"127.0.0.1:{port}"

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def reply(self, status, data):
            payload = json.dumps(data, separators=(",", ":")).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def allowed(self):
            return self.headers.get("Host") == host

        def do_GET(self):
            if not self.allowed():
                return self.send_error(403)
            path = urlsplit(self.path).path
            if path == "/api/live":
                return self.reply(200, {"available": True, "top": top, "editor": enable_editor})
            if path == "/":
                self.send_response(302)
                self.send_header("Location", "/web/")
                self.end_headers()
                return
            if path == "/web/board-preview.svg":
                payload = (ROOT / "docs/assets/nexys2-board.svg").read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "image/svg+xml")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            # Only serve viewer resources; no repository listings or user RTL.
            if "%" in path or "\\" in path or ".." in path.split("/"):
                return self.send_error(404)
            if path not in ("/web/", "/web/index.html", "/web/style.css", "/web/favicon.png",
                            "/web/viewer.js", "/web/layout.js", "/web/board.js", "/web/trace.js", "/web/live.js", "/web/editor.js", "/web/waveform.js", "/web/vcd.js", "/web/engine.js", "/web/engine-worker.js", "/web/persistent.js", "/web/persistent-worker.js", "/web/ports.js", "/web/projects.js", "/web/examples.js", "/web/pwa.js", "/web/studio.js", "/web/boardrun-mark.svg", "/web/boardrun-mark.png", "/web/manifest.webmanifest", "/web/constraints.js", "/web/project-tools.js", "/web/update.js", "/web/release.js", "/web/release.json",
                            "/build/board/playback.json") and not (
                path in tuple("/web/engine/"+f for f in ("ivl.js","ivl.wasm","ivlpp.js","ivlpp.wasm","vvp.js","vvp.wasm","LICENSE","SOURCE.txt"))
            ):
                return self.send_error(404)
            return super().do_GET()

        def do_HEAD(self):
            self.send_error(405)

        def list_directory(self, path):
            return self.send_error(404)

        def do_POST(self):
            if not self.allowed() or self.headers.get("Origin") != origin:
                return self.reply(403, {"error": "Local origin required"})
            if self.path not in ("/api/live", "/api/workspace") or (self.path == "/api/workspace" and not enable_editor):
                return self.reply(404, {"error": "Not found"})
            if self.headers.get("Content-Type") != "application/json":
                return self.reply(415, {"error": "JSON required"})
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= (1048576 if self.path == "/api/workspace" else 32768):
                    return self.reply(413, {"error": "Invalid request size"})
                data = json.loads(self.rfile.read(size))
                if self.path == "/api/workspace":
                    return self.reply(200, run_project(data))
                if not isinstance(data, dict) or set(data) != {"steps"}:
                    raise ValueError("Expected steps")
                result = run_steps(sources, top, mapping, data["steps"], generation)
                return self.reply(200, result)
            except (ValueError, TypeError) as exc:
                return self.reply(400, {"error": str(exc)})
            except (OSError, RuntimeError, subprocess.SubprocessError):
                return self.reply(422, {"error": "Local simulation failed; check terminal diagnostics"})

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", nargs="*", type=Path)
    parser.add_argument("--top", default="nexys2_demo")
    parser.add_argument("--mapping", type=Path)
    parser.add_argument("--generation", choices=GENERATIONS, default="2012")
    parser.add_argument("--enable-editor", action="store_true", help="Allow running explicitly trusted HDL from the local browser")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    sources = [p.resolve(strict=True) for p in args.sources] or [ROOT / "examples/nexys2_demo.v"]
    mapping = json.loads(args.mapping.read_text(encoding="utf-8")) if args.mapping else DEFAULT_PORTS
    make_testbench(args.top, mapping, [{"switches": 0, "buttons": 0, "cycles": 1}])
    if not 1024 <= args.port <= 65535:
        parser.error("Port must be between 1024 and 65535")
    handler = handler_for(sources, args.top, mapping, args.generation, args.port, args.enable_editor)
    with HTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"BoardRun: http://127.0.0.1:{args.port}/web/ (trusted local designs only)", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

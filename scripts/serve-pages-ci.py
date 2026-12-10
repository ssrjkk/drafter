"""Serve the unpacked GitHub Pages artifact for browser tests, on loopback only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PACKAGE_ROOT = Path('.pages-ci').resolve()


class Handler(SimpleHTTPRequestHandler):
    def redirect_to_app(self):
        self.send_response(302)
        self.send_header('Location', '/drafter/')
        self.end_headers()

    def do_GET(self):
        if self.path == '/':
            self.redirect_to_app()
        else:
            super().do_GET()

    def do_HEAD(self):
        if self.path == '/':
            self.redirect_to_app()
        else:
            super().do_HEAD()


if __name__ == '__main__':
    if not (PACKAGE_ROOT / 'drafter' / 'index.html').is_file():
        raise SystemExit('Unpack the GitHub Pages artifact in .pages-ci/drafter first.')
    handler = partial(Handler, directory=str(PACKAGE_ROOT))
    ThreadingHTTPServer(('127.0.0.1', 5173), handler).serve_forever()

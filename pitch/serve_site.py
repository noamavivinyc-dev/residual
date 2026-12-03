"""Serve vercel-site/public locally with the same headers and rewrites as vercel.json, to catch CSP problems."""
import json, http.server, functools
from pathlib import Path
SITE = Path(__file__).parent / 'out' / 'vercel-site'
cfg = json.loads((SITE / 'vercel.json').read_text())
HEAD = cfg['headers'][0]['headers']
RW = {r['source']: r['destination'] for r in cfg['rewrites']}
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        for h in HEAD: self.send_header(h['key'], h['value'])
        super().end_headers()
    def translate_path(self, path):
        p = path.split('?')[0].split('#')[0]
        return super().translate_path(RW.get(p, p))
http.server.ThreadingHTTPServer(('127.0.0.1', 8892), functools.partial(H, directory=str(SITE / 'public'))).serve_forever()

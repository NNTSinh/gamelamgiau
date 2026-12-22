#!/usr/bin/env python3
"""Inline css/js/assets into ONE self-contained html: dist/pixel-tycoon.html
Usage: python3 build.py
Dev mode needs no build: serve this folder (python3 -m http.server) and open index.html."""
import base64, mimetypes, os, re
root = os.path.dirname(os.path.abspath(__file__))
rd = lambda p: open(os.path.join(root, p), encoding='utf-8').read()
html = rd('index.html'); js = rd('src/game.js'); css = rd('src/style.css')
def uri(path):
    mime = mimetypes.guess_type(path)[0] or 'application/octet-stream'
    return f"data:{mime};base64," + base64.b64encode(open(os.path.join(root, path), 'rb').read()).decode()
used = set(re.findall(r"'(assets/[A-Za-z0-9_./-]+)'", js))
for a in sorted(used):
    js = js.replace(f"'{a}'", f"'{uri(a)}'")
html = html.replace('<link rel="stylesheet" href="src/style.css">', f'<style>\n{css}</style>')
html = html.replace('<script src="src/game.js"></script>', f'<script>\n{js}\n</script>')
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
out = os.path.join(root, 'dist', 'pixel-tycoon.html')
open(out, 'w', encoding='utf-8').write(html)
print(f"built {out} ({os.path.getsize(out)/1024:.0f} KB, {len(used)} assets inlined)")

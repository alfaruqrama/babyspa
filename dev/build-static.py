#!/usr/bin/env python3
"""Build frontend statis untuk hosting di luar GAS (mis. Cloudflare Pages).

Usage: python3 -I dev/build-static.py
Writes dist/index.html (tanpa mock rpc). Backend tetap web app GAS via GAS_API di App.html.
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

index = (ROOT / "Index.html").read_text(encoding="utf-8")
styles = (ROOT / "Styles.html").read_text(encoding="utf-8")
app = (ROOT / "App.html").read_text(encoding="utf-8")

index = index.replace("<?!= include('Styles') ?>", styles)
index = index.replace("<?!= include('App') ?>", app)

assert "<?!= " not in index, "Masih ada template tag GAS yang belum di-inline"

DIST.mkdir(exist_ok=True)
out = DIST / "index.html"
out.write_text(index, encoding="utf-8")
print("wrote", out, len(index), "chars")

#!/usr/bin/env python3
"""Assemble the real GAS templates into a single local preview page.

Usage: python3 -I dev/build-preview.py
Writes dev/preview.html. The mock rpc implementation is loaded before App.html
so google.script.run exists when the client boots.
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEV = ROOT / "dev"


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


index = read("Index.html")
styles = read("Styles.html")
app = read("App.html")
mock = read("dev/mock-rpc.js")

index = index.replace("<?!= include('Styles') ?>", styles)
index = index.replace("<?!= include('App') ?>", "<script>\n" + mock + "\n</script>\n" + app)

out = DEV / "preview.html"
out.write_text(index, encoding="utf-8")
print("wrote", out, len(index), "chars")

#!/usr/bin/env python3
"""Actualiza la lista de archivos y la versión del Service Worker.

Recorre los archivos de la interfaz, calcula un hash de su contenido y
reescribe el bloque entre <build:start> y <build:end> de sw.js.
Si ningún archivo cambió, la versión no cambia.

Uso (desde la raíz del proyecto):
    python tools/build-sw.py           # reescribe sw.js
    python tools/build-sw.py --check   # solo comprueba que esté al día (sale con 1 si no)
"""

import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SW = ROOT / "sw.js"

INCLUDE_DIRS = ["css", "js", "assets"]
INCLUDE_FILES = ["index.html", "diagnostico.html", "manifest.webmanifest"]
EXCLUDE_SUFFIXES = {".txt", ".md"}


def collect():
    files = [ROOT / name for name in INCLUDE_FILES]
    for folder in INCLUDE_DIRS:
        files += sorted(p for p in (ROOT / folder).rglob("*") if p.is_file())
    return [f for f in files if f.suffix not in EXCLUDE_SUFFIXES]


def build():
    files = collect()
    digest = hashlib.sha256()
    for f in files:
        digest.update(f.relative_to(ROOT).as_posix().encode())
        digest.update(f.read_bytes())
    version = digest.hexdigest()[:10]
    assets = ["./"] + ["./" + f.relative_to(ROOT).as_posix() for f in files]
    block = (
        "// <build:start>\n"
        f"const VERSION = '{version}';\n"
        f"const ASSETS = {json.dumps(assets, indent=2, ensure_ascii=False)};\n"
        "// <build:end>"
    )
    source = SW.read_text(encoding="utf-8")
    updated = re.sub(r"// <build:start>.*?// <build:end>", block, source, flags=re.S)
    return source, updated, version, len(assets)


if __name__ == "__main__":
    source, updated, version, count = build()
    if "--check" in sys.argv:
        if source != updated:
            print("sw.js no está al día: ejecuta python tools/build-sw.py")
            sys.exit(1)
        print(f"sw.js al día (versión {version}, {count} archivos)")
        sys.exit(0)
    SW.write_text(updated, encoding="utf-8")
    print(f"sw.js actualizado: versión {version}, {count} archivos")

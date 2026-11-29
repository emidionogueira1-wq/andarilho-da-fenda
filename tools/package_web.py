#!/usr/bin/env python3
"""Add static-host metadata and runtime notices to an existing Godot export."""
from pathlib import Path
import json
import shutil
import sys

root = Path(__file__).resolve().parent.parent
destination = Path(sys.argv[1]).resolve()
for filename in ("index.html", "index.js", "index.wasm", "index.pck"):
    if not (destination / filename).is_file():
        raise SystemExit(f"Incomplete Web export: {filename} is missing")
(destination / ".nojekyll").write_text("", encoding="utf-8")
for filename in ("test-recorder.mjs", "recorder.css"):
    shutil.copy2(root / "web" / filename, destination / filename)
for license_file in (root / "third_party").glob("*.txt"):
    shutil.copy2(license_file, destination / license_file.name)
manifest = {p.name: p.stat().st_size for p in sorted(destination.iterdir()) if p.is_file() and p.name != "build-manifest.json"}
(destination / "build-manifest.json").write_text(json.dumps({"version": "0.2.0-dev", "files": manifest}, indent=2)+"\n", encoding="utf-8")
print(f"Packaged {len(manifest)} Web files ({sum(manifest.values()):,} bytes).")

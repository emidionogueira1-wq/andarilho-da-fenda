#!/usr/bin/env python3
"""Bundle the validated original models for builds that do not need Blender."""
from pathlib import Path
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parent.parent
models = ROOT / 'assets/models'
archive = ROOT / 'assets/generated_models.zip'
entries = []
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
    for path in sorted(models.rglob('*.glb')):
        raw = path.read_bytes()
        name = path.relative_to(models).as_posix()
        info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        bundle.writestr(info, raw, compresslevel=9)
        entries.append({'path': name, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()})
if len(entries) != 18:
    raise SystemExit(f'Expected 18 models, found {len(entries)}')
manifest = {'schema': 1, 'archive': archive.name, 'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(), 'files': entries}
(ROOT / 'assets/generated_models.json').write_text(json.dumps(manifest, indent=2)+'\n')
print(json.dumps({'models': len(entries), 'bytes': archive.stat().st_size, 'sha256': manifest['sha256']}))

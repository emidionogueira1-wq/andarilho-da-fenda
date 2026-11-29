#!/usr/bin/env python3
"""Verify and unpack only the game's authored GLBs, without downloading tools."""
from pathlib import Path, PurePosixPath
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parent.parent
manifest = json.loads((ROOT / 'assets/generated_models.json').read_text())
archive = ROOT / 'assets/generated_models.zip'
if hashlib.sha256(archive.read_bytes()).hexdigest() != manifest['sha256']:
    raise SystemExit('Model archive SHA-256 mismatch')
entries = manifest['files']
if len(entries) != 18 or sum(row['bytes'] for row in entries) > 64000000:
    raise SystemExit('Unexpected model bundle')
with zipfile.ZipFile(archive) as bundle:
    if set(bundle.namelist()) != {row['path'] for row in entries}:
        raise SystemExit('Unexpected files in model archive')
    for row in entries:
        name = PurePosixPath(row['path'])
        if name.is_absolute() or '..' in name.parts or name.suffix != '.glb':
            raise SystemExit('Invalid model path')
        raw = bundle.read(row['path'])
        if len(raw) != row['bytes'] or hashlib.sha256(raw).hexdigest() != row['sha256'] or raw[:4] != b'glTF':
            raise SystemExit('Invalid model: '+row['path'])
        target = ROOT / 'assets/models' / name
        if target.is_file() and hashlib.sha256(target.read_bytes()).hexdigest() == row['sha256']:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_suffix('.glb.tmp')
        temporary.write_bytes(raw)
        temporary.replace(target)
print(f'Verified {len(entries)} original models.')

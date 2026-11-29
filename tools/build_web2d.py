#!/usr/bin/env python3
"""Package the illustrated Canvas 2D pilot without a network or engine runtime."""
from pathlib import Path
import argparse
import hashlib
import json
import shutil
import subprocess

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--out', default='dist')
args = parser.parse_args()
destination = Path(args.out).resolve()
if destination in (root, root / 'web2d'):
    raise SystemExit('A saída deve ser uma pasta de distribuição separada.')
destination.mkdir(parents=True, exist_ok=True)
source = root / 'web2d'
for name in ['engine.mjs', 'input.mjs', 'audio.mjs', 'game.mjs']:
    subprocess.run(['node', '--check', str(source / name)], check=True)
files = [source / name for name in ['index.html','style.css','engine.mjs','input.mjs','audio.mjs','game.mjs']]
files += [source / 'assets' / name for name in ['room.webp','title.webp','hero-sheet.webp','enemies-sheet.webp','sprites.json']]
manifest = {'version':'0.3.0-2d','renderer':'Canvas 2D','files':[]}
for path in files:
    if not path.is_file():
        raise SystemExit(f'Recurso ausente: {path.relative_to(root)}')
    relative = path.relative_to(source)
    target = destination / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, target)
    manifest['files'].append({'path':relative.as_posix(),'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
for src, name in [('web/test-recorder.mjs','test-recorder.mjs'),('web/recorder.css','recorder.css')]:
    shutil.copyfile(root / src, destination / name)
(destination / '.nojekyll').write_text('')
(destination / 'build-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
print(json.dumps({'output':str(destination),'files':len(manifest['files']),'bytes':sum(x['bytes'] for x in manifest['files'])}))

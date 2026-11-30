#!/usr/bin/env python3
"""Package the illustrated Canvas 2D campaign without external runtime services."""
from pathlib import Path
import argparse
import hashlib
import json
import re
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
modules = ['campaign.mjs','blessings.mjs','engine.mjs','profile.mjs','input.mjs','touch-controls.mjs','title-scene.mjs','audio.mjs','animation.mjs','sword-rig.mjs','blessing-ui.mjs','magic-fx.mjs','environment-renderer.mjs','campaign-renderer.mjs','campaign-ui.mjs','game.mjs']
for name in modules:
    subprocess.run(['node', '--check', str(source / name)], check=True)
files = [(source / name, name) for name in ['index.html','style.css',*modules]]
files += [(source / 'assets' / name, 'assets/' + name) for name in [
    'room.webp','room-fenda.webp','title.webp','title-background.webp','title-hero.webp','title-scene.json','hero-sheet.webp','enemies-sheet.webp','sprites.json',
    'hero-move.webp','enemy-move-a.webp','enemy-move-b.webp','animation-atlases.json',
    'room-echoes.webp','environment-props.webp','environment-props.json',
    'room-forges.webp','room-crypt.webp','room-throne.webp','hub-sanctuary.webp',
    'hero-campaign-male.webp','hero-campaign-female.webp','hero-campaign.json',
    'boss-campaign.webp','boss-campaign.json']]
files += [(root / 'web/test-recorder.mjs','test-recorder.mjs'),(root / 'web/recorder.css','recorder.css')]
fingerprint = hashlib.sha256()
for path, relative in files:
    if not path.is_file():
        raise SystemExit(f'Recurso ausente: {path.relative_to(root)}')
    fingerprint.update(relative.encode())
    fingerprint.update(path.read_bytes())
build_id = fingerprint.hexdigest()[:12]
manifest = {'version':'1.1.1','buildId':build_id,'renderer':'Canvas 2D','files':[]}
# A normal reload can keep a fresh module from a preceding Pages deployment.
# Version every local runtime reference together so code and art remain aligned.
references = re.compile(r'''(["'])\./([^"'\s?]+\.(?:mjs|css|webp|json))\1''')
for path, relative in files:
    target = destination / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    if path.suffix in {'.html','.css','.mjs'}:
        text = references.sub(lambda m: f'{m[1]}./{m[2]}?v={build_id}{m[1]}', path.read_text())
        target.write_text(text)
    else:
        shutil.copyfile(path, target)
    manifest['files'].append({'path':relative,'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
(destination / '.nojekyll').write_text('')
(destination / 'build-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
print(json.dumps({'output':str(destination),'files':len(manifest['files']),'bytes':sum(x['bytes'] for x in manifest['files'])}))

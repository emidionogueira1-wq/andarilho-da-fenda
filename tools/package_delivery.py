#!/usr/bin/env python3
"""Package the complete editable game, Web export, and a per-file manifest."""
from pathlib import Path
import argparse
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parent.parent
EXCLUDE_DIRS = {'.git', '.godot', '__pycache__', 'generated-art', 'dist', 'build-web', '.ci-tools', 'test-results'}
HISTORICAL_FILES = {'GEMINI.md', 'HANDOVER_PROMPT.md'}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--web', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    web = args.web.resolve()
    output = args.output.resolve()
    for filename in ('index.html', 'index.js', 'index.wasm', 'index.pck', 'test-recorder.mjs'):
        if not (web / filename).is_file(): raise SystemExit(f'Missing Web file: {filename}')
    output.parent.mkdir(parents=True, exist_ok=True)
    manifest = []
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
        for folder, prefix in ((ROOT, 'projeto'), (web, 'web')):
            for path in sorted(folder.rglob('*')):
                relative = path.relative_to(folder)
                if not path.is_file() or path == output: continue
                if any(part in EXCLUDE_DIRS for part in relative.parts): continue
                if path.name in HISTORICAL_FILES or path.suffix in {'.pyc', '.tmp', '.backup', '.blend1'}: continue
                arcname = f'{prefix}/{relative.as_posix()}'
                raw = path.read_bytes()
                bundle.writestr(arcname, raw)
                manifest.append({'path': arcname, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()})
        bundle.writestr('LEIA_PRIMEIRO.txt',
            'ANDARILHO DA FENDA — versão 0.2.0-dev\n\n'
            'projeto/: código completo, modelos, documentação, testes e scripts de geração.\n'
            'Abra projeto/project.godot no Godot 4.7.2 Standard para editar ou executar nativamente.\n'
            'web/: exportação para hospedagem HTTP/HTTPS; não iniciar por file://.\n'
            'Consulte projeto/README.md e projeto/docs/VALIDACAO.md.\n'
            'Esta versão não comprova uma campanha de 20 horas nem QA completo de navegador.\n'
            'A gravação é opcional e local; veja projeto/docs/GRAVACAO_DE_TESTES.md.\n')
        bundle.writestr('MANIFEST.json', json.dumps({'version': '0.2.0-dev', 'files': manifest}, ensure_ascii=False, indent=2)+'\n')
    with zipfile.ZipFile(output) as bundle:
        if bundle.testzip(): raise SystemExit('ZIP verification failed')
    receipt = {'filename': output.name, 'path': str(output), 'bytes': output.stat().st_size,
               'sha256': hashlib.sha256(output.read_bytes()).hexdigest(), 'files': len(manifest)}
    print(json.dumps(receipt))


if __name__ == '__main__': main()

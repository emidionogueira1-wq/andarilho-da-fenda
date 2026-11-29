#!/usr/bin/env python3
"""Install pinned official build tools in CI; no account or paid API required."""
from pathlib import Path
import argparse
import io
import json
import os
import shutil
import tarfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / '.ci-tools'
GODOT_VERSION = '4.7.2'
GODOT_BASE = f'https://godot-releases.nbg1.your-objectstorage.com/{GODOT_VERSION}-stable/'
BLENDER_URL = 'https://download.blender.org/release/Blender4.3/blender-4.3.2-linux-x64.tar.xz'


def download(url, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(target.suffix + '.part')
    print(f'Downloading {target.name}', flush=True)
    with urllib.request.urlopen(url, timeout=90) as response, temporary.open('wb') as file:
        shutil.copyfileobj(response, file)
    temporary.replace(target)


class RangeReader(io.RawIOBase):
    """Read only Web template ZIP members from the official multi-platform TPZ."""
    def __init__(self, url):
        self.url = url
        with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=30) as response:
            self.size = int(response.headers['Content-Length'])
        self.position = 0

    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.position

    def seek(self, offset, whence=0):
        self.position = offset if whence == 0 else self.position + offset if whence == 1 else self.size + offset
        if self.position < 0: raise ValueError('Negative archive position')
        return self.position

    def read(self, amount=-1):
        amount = min(self.size - self.position, amount if amount >= 0 else self.size)
        if amount <= 0: return b''
        end = self.position + amount - 1
        request = urllib.request.Request(self.url, headers={'Range': f'bytes={self.position}-{end}'})
        with urllib.request.urlopen(request, timeout=90) as response:
            if response.status != 206:
                raise RuntimeError('Official template host did not support byte ranges; download the full TPZ manually in CI.')
            data = response.read(amount)
        if len(data) != amount: raise IOError('Truncated template archive transfer')
        self.position += len(data)
        return data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--skip-blender', choices=('yes', 'no'), default='no')
    args = parser.parse_args()
    DEST.mkdir(parents=True, exist_ok=True)
    executable = f'Godot_v{GODOT_VERSION}-stable_linux.x86_64'
    if not (DEST / 'godot').exists():
        archive = DEST / 'godot.zip'
        download(GODOT_BASE + executable + '.zip', archive)
        with zipfile.ZipFile(archive) as bundle:
            (DEST / 'godot').write_bytes(bundle.read(executable))
        (DEST / 'godot').chmod(0o755)
        archive.unlink()
    data_home = Path(os.environ.get('XDG_DATA_HOME', Path.home() / '.local' / 'share'))
    templates = data_home / 'godot' / 'export_templates' / f'{GODOT_VERSION}.stable'
    templates.mkdir(parents=True, exist_ok=True)
    wanted = ('web_nothreads_release.zip', 'web_nothreads_debug.zip', 'version.txt')
    missing = [name for name in wanted if not (templates / name).is_file()]
    if missing:
        remote = RangeReader(GODOT_BASE + f'Godot_v{GODOT_VERSION}-stable_export_templates.tpz')
        with zipfile.ZipFile(remote) as bundle:
            for name in missing:
                (templates / name).write_bytes(bundle.read('templates/' + name))
                print(f'Installed {name}', flush=True)
    if args.skip_blender == 'no' and not (DEST / 'blender' / 'blender').is_file():
        archive = DEST / 'blender.tar.xz'
        download(BLENDER_URL, archive)
        with tarfile.open(archive) as bundle:
            bundle.extractall(DEST, filter='data')
        (DEST / 'blender-4.3.2-linux-x64').rename(DEST / 'blender')
        archive.unlink()
    print(json.dumps({'godot': str(DEST / 'godot'), 'templates': str(templates), 'blender': args.skip_blender == 'no'}))


if __name__ == '__main__': main()

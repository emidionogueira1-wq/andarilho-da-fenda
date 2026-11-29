#!/usr/bin/env python3
"""Rebuild the game's original Blender assets without remote services.

Example:
    python tools/build_assets.py --blender /usr/bin/blender --skip-render

RIFT_ART_OUTPUT selects generated files (default: <project>/generated-art).
RIFT_SKIP_RENDER=1 skips optional studio renders. The intermediate .blend files
remain necessary because subsequent stages load the prior stage's scene.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import time
from datetime import datetime, timezone


PROJECT_ROOT = Path(__file__).resolve().parent.parent
ART_SOURCES = Path(__file__).resolve().parent / "art"
STAGES = (
    "build_elf_pilot.py",
    "build_equipment_enemies.py",
    "build_room_kit.py",
    "build_animation_refinement.py",
)
MODEL_FILES = (
    "elfo_eclipse.glb",
    "elfa_eclipse.glb",
    "elfo_eclipse_equipped.glb",
    "elfa_eclipse_equipped.glb",
    "elfo_eclipse_animated.glb",
    "elfa_eclipse_animated.glb",
    "enemy_sentinel.glb",
    "enemy_archer.glb",
    "enemy_veteran.glb",
    "enemy_guardian.glb",
    "enemy_architect.glb",
)
ENVIRONMENT_FILES = (
    "stone_wall.glb",
    "stone_floor.glb",
    "runic_pillar.glb",
    "portal_arch.glb",
    "key_pedestal.glb",
    "heal_crystal.glb",
    "torch_sconce.glb",
)
BASE_CLIPS = {"idle", "run", "attack_01", "dash", "jump", "hit", "death"}
NEW_CLIPS = {
    "attack_02", "attack_03", "block", "parry", "cast", "bow_shot", "plunge", "ladder"
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--blender", help="Path to Blender, or an executable available on PATH.")
    parser.add_argument("--output-dir", type=Path, help="Generated files directory; overrides RIFT_ART_OUTPUT.")
    parser.add_argument("--skip-render", action="store_true", help="Skip optional studio PNG renders (recommended for CI).")
    parser.add_argument("--no-copy", action="store_true", help="Generate and validate only; keep the game's existing assets untouched.")
    return parser.parse_args()


def find_blender(requested: str | None) -> Path:
    candidate = requested or "blender"
    executable = shutil.which(candidate)
    if executable:
        return Path(executable).resolve()
    path = Path(candidate).expanduser()
    if path.is_file() and os.access(path, os.X_OK):
        return path.resolve()
    raise RuntimeError("Blender was not found. Install Blender or supply --blender /path/to/blender.")


def glb_metadata(path: Path, expected_clips: set[str]) -> dict:
    raw = path.read_bytes()
    if len(raw) < 20:
        raise RuntimeError(f"Invalid or empty GLB: {path.name}")
    magic, version, length = struct.unpack_from("<III", raw)
    json_length, chunk_type = struct.unpack_from("<II", raw, 12)
    if (magic, version, length) != (0x46546C67, 2, len(raw)) or chunk_type != 0x4E4F534A:
        raise RuntimeError(f"Invalid GLB header: {path.name}")
    data = json.loads(raw[20 : 20 + json_length])
    clips = {animation["name"] for animation in data.get("animations", [])}
    if clips != expected_clips:
        raise RuntimeError(
            f"Unexpected clips in {path.name}: missing={sorted(expected_clips-clips)}, "
            f"extra={sorted(clips-expected_clips)}"
        )
    meshes = data.get("meshes", [])
    if not meshes:
        raise RuntimeError(f"No meshes exported: {path.name}")
    skins = data.get("skins", [])
    if expected_clips and (len(skins) != 1 or len(skins[0].get("joints", [])) != 19):
        raise RuntimeError(f"The 19-bone character rig was not preserved: {path.name}")
    if not expected_clips and skins:
        raise RuntimeError(f"Unexpected rig in static scenery: {path.name}")
    durations = {}
    for animation in data.get("animations", []):
        times = [data["accessors"][sampler["input"]].get("max", [0])[0]
                 for sampler in animation.get("samplers", [])]
        durations[animation["name"]] = round(max(times, default=0), 6)
        if durations[animation["name"]] <= 0:
            raise RuntimeError(f"Empty animation {animation['name']} in {path.name}")
    return {
        "file": path.name,
        "bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "meshes": len(meshes),
        "materials": len(data.get("materials", [])),
        "skins": len(skins),
        "bones": len(skins[0]["joints"]) if skins else 0,
        "clips": sorted(clips),
        "duration_seconds": durations,
    }


def validate_outputs(output: Path) -> list[dict]:
    items = []
    for name in MODEL_FILES + ENVIRONMENT_FILES:
        path = output / name
        if not path.is_file():
            raise RuntimeError(f"Expected output was not generated: {path}")
        expected = set() if name in ENVIRONMENT_FILES else BASE_CLIPS
        if name.endswith("_animated.glb"):
            expected = BASE_CLIPS | NEW_CLIPS
        item = glb_metadata(path, expected)
        folder = "assets/models/environment" if name in ENVIRONMENT_FILES else "assets/models"
        item["destination"] = f"{folder}/{name}"
        items.append(item)
    by_name = {item["file"]: item for item in items}
    for sex in ("elfo", "elfa"):
        equipped = by_name[f"{sex}_eclipse_equipped.glb"]
        animated = by_name[f"{sex}_eclipse_animated.glb"]
        if equipped["meshes"] != 10 or animated["meshes"] != 10:
            raise RuntimeError(f"Equipment mesh count changed for {sex}.")
        for clip in BASE_CLIPS:
            if abs(equipped["duration_seconds"][clip] - animated["duration_seconds"][clip]) > 1e-5:
                raise RuntimeError(f"Legacy animation duration changed: {sex}/{clip}")
    return items


def copy_assets(output: Path, items: list[dict]) -> int:
    copied = 0
    for item in items:
        source = output / item["file"]
        destination = PROJECT_ROOT / item["destination"]
        destination.parent.mkdir(parents=True, exist_ok=True)
        if destination.is_file() and hashlib.sha256(destination.read_bytes()).hexdigest() == item["sha256"]:
            continue
        # Atomic replacement avoids exposing a partially written GLB to Godot.
        temporary = destination.with_suffix(destination.suffix + ".tmp")
        shutil.copy2(source, temporary)
        temporary.replace(destination)
        copied += 1
    return copied


def run_stage(blender: Path, name: str, output: Path, env: dict[str, str]) -> dict:
    source = ART_SOURCES / name
    log = output / f"{source.stem}.log"
    print(f"Generating {name} ...", flush=True)
    start = time.perf_counter()
    command = [str(blender), "--background", "--factory-startup", "--python-exit-code", "1", "--python", str(source)]
    with log.open("w", encoding="utf-8") as stream:
        result = subprocess.run(command, cwd=PROJECT_ROOT, env=env, stdout=stream, stderr=subprocess.STDOUT, check=False)
    elapsed = round(time.perf_counter() - start, 3)
    if result.returncode:
        tail = "\n".join(log.read_text(encoding="utf-8", errors="replace").splitlines()[-25:])
        raise RuntimeError(f"{name} failed with exit code {result.returncode}. Log: {log}\n{tail}")
    print(f"Completed {name} in {elapsed:.1f}s", flush=True)
    return {"source": name, "seconds": elapsed, "log": log.name}


def main() -> int:
    args = parse_args()
    started = time.perf_counter()
    blender = find_blender(args.blender)
    output = (args.output_dir or Path(os.environ.get("RIFT_ART_OUTPUT") or PROJECT_ROOT / "generated-art")).expanduser().resolve()
    if output == ART_SOURCES or output == PROJECT_ROOT:
        raise RuntimeError("Choose a dedicated generated-art directory, not the source or project root.")
    output.mkdir(parents=True, exist_ok=True)
    skip_render = args.skip_render or os.environ.get("RIFT_SKIP_RENDER", "").lower() in ("1", "true", "yes", "on")
    env = os.environ.copy()
    env["RIFT_ART_OUTPUT"] = str(output)
    env["RIFT_SKIP_RENDER"] = "1" if skip_render else "0"
    version = subprocess.run([str(blender), "--version"], capture_output=True, text=True, check=True).stdout.splitlines()[0]
    print(f"{version}; output={output}; skip_render={skip_render}", flush=True)
    stages = [run_stage(blender, name, output, env) for name in STAGES]
    items = validate_outputs(output)
    copied = 0 if args.no_copy else copy_assets(output, items)
    report = {
        "schema_version": 1,
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "blender": version,
        "skip_render": skip_render,
        "total_seconds": round(time.perf_counter() - started, 3),
        "copied_assets": copied,
        "copy_enabled": not args.no_copy,
        "stages": stages,
        "files": items,
    }
    manifest = output / "build_manifest.json"
    manifest.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Validated {len(items)} GLBs; copied {copied}; total {report['total_seconds']:.1f}s", flush=True)
    print(f"Manifest: {manifest}", flush=True)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (RuntimeError, OSError, subprocess.CalledProcessError, ValueError, KeyError) as error:
        print(f"Asset build failed: {error}", file=sys.stderr)
        raise SystemExit(1)

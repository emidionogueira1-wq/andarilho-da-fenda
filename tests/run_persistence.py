#!/usr/bin/env python3
"""Fresh-process save/load and fault-injection checks in an isolated directory."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

PROJECT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--godot", default="godot")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if not sys.platform.startswith("linux"):
        parser.error("This fixture requires Linux/WSL for verified XDG_DATA_HOME isolation.")
    base = args.out.resolve()
    base.mkdir(parents=True, exist_ok=True)
    isolated = base / "xdg"
    if isolated.exists() and any(isolated.iterdir()):
        parser.error("The isolated profile directory must be empty before starting this fixture.")
    environment = dict(os.environ, XDG_DATA_HOME=str(isolated), ANDARILHO_TEST_OUT=str(base))
    rows = []

    def execute(mode: str) -> dict:
        command = [args.godot, "--headless", "--path", str(PROJECT), "--log-file", str(base / f"{mode}.log"), "--script", str(PROJECT / "tests/persistence_probe.gd"), "--", mode]
        completed = subprocess.run(command, env=environment, capture_output=True, text=True, timeout=30)
        log = completed.stdout + completed.stderr
        (base / f"{mode}-console.log").write_text(log)
        result_path = base / f"{mode}-results.json"
        data = json.loads(result_path.read_text()) if result_path.exists() else {}
        row = {"mode": mode, "exit_code": completed.returncode, "passed": data.get("passed", 0), "failed": data.get("failed", 1), "script_error": "SCRIPT ERROR:" in log}
        rows.append(row)
        print(json.dumps(row))
        return data

    writer = execute("write")
    if not writer.get("save_path") or writer.get("failed") != 0:
        (base / "summary.json").write_text(json.dumps({"runs": rows, "total_passed": rows[0]["passed"], "total_failed": max(1, rows[0]["failed"])}, indent=2))
        return 1
    primary = Path(writer["save_path"]).resolve()
    if not primary.is_relative_to(isolated):
        raise RuntimeError("Refusing fault injection outside the isolated test directory")
    backup = Path(str(primary) + ".backup")
    temporary = Path(str(primary) + ".tmp")
    backup_temporary = Path(str(primary) + ".backup.tmp")
    primary_bytes = primary.read_bytes()
    backup_bytes = backup.read_bytes()
    try:
        execute("read_main")
        primary.write_text('{"version": 2, "profile": ')
        execute("read_backup")
        primary.unlink()
        execute("read_missing")
        primary.write_text('{"version": 2, "profile": ')
        execute("recover_and_save")
        (base / "backup-after-recovery-save.json").write_bytes(backup.read_bytes())
        primary.write_bytes(primary_bytes)
        backup.write_bytes(backup_bytes)
        invalid_schema = json.loads(primary_bytes)
        invalid_schema["profile"]["upgrades"] = ["not", "a", "dictionary"]
        primary.write_text(json.dumps(invalid_schema))
        execute("read_schema_invalid")
        primary.write_bytes(primary_bytes)
        backup_temporary.mkdir()
        execute("backup_copy_failure")
        backup_temporary.rmdir()
        temporary.mkdir()
        execute("write_failure")
        temporary.rmdir()
        primary.write_text('{"version":')
        backup.write_text('{"profile":')
        execute("corrupt_both")
    finally:
        for staged in (temporary,backup_temporary):
            if staged.is_dir():
                staged.rmdir()
        primary.write_bytes(primary_bytes)
        backup.write_bytes(backup_bytes)
    summary = {
        "runs": rows,
        "total_passed": sum(row["passed"] for row in rows),
        "total_failed": sum(row["failed"] for row in rows),
        "isolated_xdg": str(isolated),
        "primary_restored_after_fault_injection": primary.read_bytes() == primary_bytes,
        "backup_restored_after_fault_injection": backup.read_bytes() == backup_bytes,
    }
    (base / "summary.json").write_text(json.dumps(summary, indent=2))
    return 0 if all(row["exit_code"] == 0 and row["failed"] == 0 and not row["script_error"] for row in rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())

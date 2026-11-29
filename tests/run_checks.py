#!/usr/bin/env python3
"""Execute the native regression gates without touching the player's profile.

Paths are resolved from this file, so the checkout may be moved or renamed.
Linux/WSL is the verified host; XDG_DATA_HOME isolation is mandatory.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

PROJECT = Path(__file__).resolve().parents[1]
SCRIPTS = {
    "combat": "combat_contract_test.gd",
    "flow": "flow_regression.gd",
    "traversal": "traversal_regression.gd",
    "visual": "visual_contract_test.gd",
}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--godot", default=os.environ.get("GODOT_BIN", "godot"))
    parser.add_argument("--out", type=Path, help="New or empty directory for reports; defaults to a temporary directory")
    parser.add_argument("--suite", choices=["all", *SCRIPTS, "persistence"], default="all")
    parser.add_argument("--skip-import", action="store_true", help="Use only after this checkout has already been imported")
    args = parser.parse_args()
    if not sys.platform.startswith("linux"):
        parser.error("This validated runner uses Linux/WSL XDG_DATA_HOME isolation. Other hosts have not been verified.")
    executable = shutil.which(args.godot)
    if executable is None:
        parser.error("Godot was not found. Pass --godot /path/to/godot or set GODOT_BIN.")
    out = args.out.resolve() if args.out else Path(tempfile.mkdtemp(prefix="andarilho-tests-"))
    if out.exists() and any(out.iterdir()):
        parser.error("Report directory is not empty; use a new directory to preserve existing evidence.")
    out.mkdir(parents=True, exist_ok=True)
    version = subprocess.check_output([executable, "--version"], text=True).strip()
    report = {
        "executed_at_utc": datetime.now(timezone.utc).isoformat(),
        "godot": version,
        "host": sys.platform,
        "project": str(PROJECT),
        "suites": {},
        "source_sha256": {},
    }
    for relative in ["project.godot", "scripts/globals.gd", "scripts/player.gd", "scripts/enemy.gd", "scripts/test_world.gd", "scripts/world/ruin_builder.gd", "scripts/world/rift_audio.gd", "scripts/world/rift_lore.gd", "scripts/visuals/actor_visual.gd", "scripts/ui/rift_ui.gd"]:
        report["source_sha256"][relative] = hashlib.sha256((PROJECT / relative).read_bytes()).hexdigest()

    if not args.skip_import:
        environment = dict(os.environ, XDG_DATA_HOME=str(out / "import-xdg"), ANDARILHO_TEST_OUT=str(out))
        command = [executable, "--headless", "--path", str(PROJECT), "--editor", "--import", "--quit"]
        imported = subprocess.run(command, env=environment, capture_output=True, text=True, timeout=120)
        log = imported.stdout + imported.stderr
        (out / "import.log").write_text(log)
        if imported.returncode or "SCRIPT ERROR:" in log or "Parse Error:" in log:
            print(f"Import failed; inspect {out / 'import.log'}", file=sys.stderr)
            return 1

    selected = [*SCRIPTS, "persistence"] if args.suite == "all" else [args.suite]
    for suite in selected:
        suite_out = out / suite
        suite_out.mkdir()
        environment = dict(os.environ, XDG_DATA_HOME=str(suite_out / "xdg"), ANDARILHO_TEST_OUT=str(suite_out))
        if suite == "persistence":
            command = [sys.executable, str(PROJECT / "tests/run_persistence.py"), "--godot", executable, "--out", str(suite_out)]
        else:
            command = [executable, "--headless", "--path", str(PROJECT), "--log-file", str(suite_out / "godot.log")]
            if suite == "traversal":
                command += ["--fixed-fps", "60"]
            command += ["--script", str(PROJECT / "tests" / SCRIPTS[suite])]
        completed = subprocess.run(command, env=environment, capture_output=True, text=True, timeout=120)
        log = completed.stdout + completed.stderr
        (suite_out / "console.log").write_text(log)
        result_path = suite_out / ("summary.json" if suite == "persistence" else "results.json")
        data = json.loads(result_path.read_text()) if result_path.exists() else {}
        passed = data.get("total_passed" if suite == "persistence" else "passed", 0)
        failed = data.get("total_failed" if suite == "persistence" else "failed", 1)
        parse_error = "SCRIPT ERROR:" in log or "Parse Error:" in log
        ok = completed.returncode == 0 and passed > 0 and failed == 0 and not parse_error
        report["suites"][suite] = {"passed": passed, "failed": failed, "exit_code": completed.returncode, "ok": ok, "log": str(suite_out / "console.log")}
        print(f"{suite}: {passed} passed, {failed} failed; {'OK' if ok else 'FAIL'}")
    report["total_passed"] = sum(row["passed"] for row in report["suites"].values())
    report["total_failed"] = sum(row["failed"] for row in report["suites"].values())
    report["ok"] = all(row["ok"] for row in report["suites"].values())
    (out / "summary.json").write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(f"Reports: {out}")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())

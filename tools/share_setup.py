#!/usr/bin/env python3
"""Share your Wicked setup: export/import profiles, schedule and playlist.

Export creates one small JSON file with your scheduler profiles/rules,
playlist picks/loop mode and performance governor settings — send it to
a friend, they import it and get your exact setup. Nothing else (no
tokens, no paths, no personal settings) is included.

Usage:
  python tools/share_setup.py export my-setup.json
  python tools/share_setup.py import my-setup.json
  python tools/share_setup.py --settings-dir <dir> export
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
from datetime import datetime
from pathlib import Path

SHARE_KIND = "wicked-setup-share"
SHARED_KEYS = ("Scheduler", "Playlist", "Performance")


def default_settings_dir() -> Path:
    local = os.environ.get("LOCALAPPDATA")
    if local:
        return Path(local) / "Wicked Wallpaper"
    return Path.home() / ".local" / "share" / "Wicked Wallpaper"


def load_settings(settings_dir: Path) -> dict:
    path = settings_dir / "Settings.json"
    if not path.is_file():
        return {}
    return json.loads(path.read_text(encoding="utf-8-sig"))


def export_setup(settings_dir: Path, out: Path) -> int:
    settings = load_settings(settings_dir)
    shared = {k: settings[k] for k in SHARED_KEYS if k in settings}
    if not shared:
        print(f"No scheduler/playlist/performance settings found in {settings_dir}")
        return 1
    # Never export machine-specific paths.
    scheduler = shared.get("Scheduler") or {}
    for profile in scheduler.get("Profiles", []) or []:
        profile.pop("WallpaperFolderPath", None)
    payload = {
        "app": "Wicked Wallpaper",
        "kind": SHARE_KIND,
        "created": datetime.now().isoformat(timespec="seconds"),
        "setup": shared,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {', '.join(shared)} -> {out}")
    return 0


def import_setup(settings_dir: Path, source: Path) -> int:
    if not source.is_file():
        print(f"Setup file not found: {source}")
        return 1
    payload = json.loads(source.read_text(encoding="utf-8-sig"))
    if payload.get("kind") != SHARE_KIND or not isinstance(payload.get("setup"), dict):
        print("Refusing: not a Wicked setup share file.")
        return 2
    settings_dir.mkdir(parents=True, exist_ok=True)
    settings_path = settings_dir / "Settings.json"
    settings = load_settings(settings_dir)
    if settings_path.exists():
        shutil.copy2(settings_path, settings_path.with_suffix(".json.pre-import"))
    imported = []
    for key in SHARED_KEYS:
        if key in payload["setup"]:
            settings[key] = payload["setup"][key]
            imported.append(key)
    settings_path.write_text(json.dumps(settings, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {', '.join(imported)} into {settings_path} "
          "(previous settings kept as Settings.json.pre-import). "
          "Restart the app; scheduler/playlist stay off until you toggle them.")
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--settings-dir", type=Path, default=default_settings_dir())
    sub = parser.add_subparsers(dest="command", required=True)
    exp = sub.add_parser("export")
    exp.add_argument("out", nargs="?", type=Path, default=Path("wicked-setup.json"))
    imp = sub.add_parser("import")
    imp.add_argument("source", type=Path)
    args = parser.parse_args(argv)
    if args.command == "export":
        return export_setup(args.settings_dir, args.out)
    return import_setup(args.settings_dir, args.source)


if __name__ == "__main__":
    sys.exit(main())

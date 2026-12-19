#!/usr/bin/env python3
"""Back up / restore Wicked Wallpaper settings.

Exports the settings JSON files (app settings incl. scheduler profiles,
app rules, wallpaper layout) into one timestamped zip, and restores them.

Usage:
  python tools/settings_backup.py export [backup.zip]
  python tools/settings_backup.py import backup.zip
  python tools/settings_backup.py --settings-dir <dir> export

Default settings dir: %LOCALAPPDATA%\\Wicked Wallpaper on Windows,
~/.local/share/Wicked Wallpaper elsewhere (override with --settings-dir).
Import refuses archives that do not look like a Wicked settings backup
and keeps a .pre-import copy of anything it overwrites.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import zipfile
from datetime import datetime
from pathlib import Path

# Matches Constants.CommonPaths in the app. Tokens.dat is deliberately
# never backed up.
SETTINGS_FILES = ("Settings.json", "AppRules.json", "WallpaperLayout.json",
                  "ScreenSaverLayout.json", "MusicAppExclusionRules.json",
                  "WeatherSettings.json")


def default_settings_dir() -> Path:
    local = os.environ.get("LOCALAPPDATA")
    if local:
        return Path(local) / "Wicked Wallpaper"
    return Path.home() / ".local" / "share" / "Wicked Wallpaper"


def find_settings_files(settings_dir: Path):
    found = []
    for name in SETTINGS_FILES:
        path = settings_dir / name
        if path.is_file():
            found.append(path)
    if not found:  # fall back: any json in the dir that parses as an object/list
        for path in sorted(settings_dir.glob("*.json")):
            try:
                json.loads(path.read_text(encoding="utf-8-sig"))
                found.append(path)
            except (OSError, ValueError):
                pass
    return found


def export_backup(settings_dir: Path, out: Path) -> int:
    files = find_settings_files(settings_dir)
    if not files:
        print(f"No settings files found in {settings_dir}")
        return 1
    manifest = {
        "app": "Wicked Wallpaper",
        "kind": "settings-backup",
        "created": datetime.now().isoformat(timespec="seconds"),
        "files": [f.name for f in files],
    }
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("wicked-backup-manifest.json", json.dumps(manifest, indent=2))
        for f in files:
            zf.write(f, f.name)
    print(f"Backed up {len(files)} file(s) -> {out}")
    return 0


def import_backup(settings_dir: Path, archive: Path) -> int:
    if not archive.is_file():
        print(f"Backup not found: {archive}")
        return 1
    with zipfile.ZipFile(archive) as zf:
        names = zf.namelist()
        if "wicked-backup-manifest.json" not in names:
            print("Refusing: not a Wicked settings backup (no manifest).")
            return 2
        manifest = json.loads(zf.read("wicked-backup-manifest.json"))
        if manifest.get("kind") != "settings-backup":
            print("Refusing: manifest kind is not settings-backup.")
            return 2
        settings_dir.mkdir(parents=True, exist_ok=True)
        restored = 0
        for name in manifest.get("files", []):
            if name not in names or Path(name).name != name:
                continue  # never write outside the settings dir
            target = settings_dir / name
            if target.exists():
                shutil.copy2(target, target.with_suffix(target.suffix + ".pre-import"))
            target.write_bytes(zf.read(name))
            restored += 1
    print(f"Restored {restored} file(s) into {settings_dir} "
          "(previous copies kept as .pre-import). Restart the app to apply.")
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--settings-dir", type=Path, default=default_settings_dir())
    sub = parser.add_subparsers(dest="command", required=True)
    exp = sub.add_parser("export")
    exp.add_argument("out", nargs="?", type=Path,
                     default=Path(f"wicked-settings-{datetime.now():%Y%m%d-%H%M%S}.zip"))
    imp = sub.add_parser("import")
    imp.add_argument("archive", type=Path)
    args = parser.parse_args(argv)
    if args.command == "export":
        return export_backup(args.settings_dir, args.out)
    return import_backup(args.settings_dir, args.archive)


if __name__ == "__main__":
    sys.exit(main())

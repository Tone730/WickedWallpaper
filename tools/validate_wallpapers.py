#!/usr/bin/env python3
"""Validate bundled Wicked Essentials wallpaper bundles.

Checks every Bundle/wallpapers/*.zip: each wallpaper folder must contain
index.html, app.js, preview.png, LivelyInfo.json and LivelyProperties.json;
both JSON files must parse; LivelyInfo must carry Title/Author/Desc.
Stdlib only. Exit 1 on any problem.
"""
import json, sys, zipfile
from pathlib import Path

REQUIRED = {"index.html", "app.js", "preview.png", "LivelyInfo.json", "LivelyProperties.json"}

def validate_bundle(path):
    problems = []
    with zipfile.ZipFile(path) as zf:
        folders = {}
        for name in zf.namelist():
            parts = name.replace("\\", "/").split("/")
            if len(parts) == 2 and parts[1]:
                folders.setdefault(parts[0], set()).add(parts[1])
        if not folders:
            problems.append(f"{path.name}: no wallpaper folders found")
        for folder, files in sorted(folders.items()):
            missing = REQUIRED - files
            if missing:
                problems.append(f"{path.name}:{folder}: missing {sorted(missing)}")
            for jf in ("LivelyInfo.json", "LivelyProperties.json"):
                entry = next((n for n in zf.namelist()
                              if n.replace("\\", "/") == f"{folder}/{jf}"), None)
                if entry is None:
                    continue
                try:
                    data = json.loads(zf.read(entry).decode("utf-8-sig"))
                except Exception as e:
                    problems.append(f"{path.name}:{folder}/{jf}: invalid JSON: {e}")
                    continue
                if jf == "LivelyInfo.json":
                    for key in ("Title", "Author", "Desc"):
                        if not data.get(key):
                            problems.append(f"{path.name}:{folder}/{jf}: missing {key}")
    return problems

def main(argv):
    root = Path(argv[1]) if len(argv) > 1 else Path("src/Lively/Lively/Bundle/wallpapers")
    bundles = sorted(root.glob("*.zip"))
    if not bundles:
        print(f"no bundles found in {root}"); return 1
    problems = []
    for b in bundles:
        problems += validate_bundle(b)
    if problems:
        print("\n".join(problems)); return 1
    print(f"OK: {len(bundles)} bundle(s) valid in {root}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main(sys.argv))

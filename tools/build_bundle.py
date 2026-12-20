#!/usr/bin/env python3
"""Build the next Wicked Essentials wallpaper bundle from wallpapers-src/.

The app installs Bundle/wallpapers/<n>.zip files whose number is greater
than the user's installed bundle version, so a new pack must use the next
number (never reuse or renumber an old one). Each wallpaper folder in
wallpapers-src/ must contain index.html, app.js, LivelyInfo.json,
LivelyProperties.json and preview.png (or preview.png.b64, text-encoded
so the sources can live in Git without binary files). Entries use the standard
zip "/" separator on Python 3.15+ (older Windows-style bundles used "\"); both
work with Lively's extractor.

Usage:
    python tools/build_bundle.py            # build next numbered bundle
    python tools/build_bundle.py --number 3 # build a specific bundle
    python tools/build_bundle.py --check    # validate sources only

Stdlib only. Exit 1 on any problem.
"""
import argparse
import base64
import json
import sys
import zipfile
from pathlib import Path

REQUIRED = ("index.html", "app.js",
            "LivelyInfo.json", "LivelyProperties.json")
# preview.png may be stored as preview.png.b64 so sources stay text-only in Git.
PREVIEW = "preview.png"
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "wallpapers-src"
BUNDLE_DIR = ROOT / "src/Lively/Lively/Bundle/wallpapers"


def check_sources(src=SRC):
    """Return (folders, problems): wallpaper folder names and any issues."""
    problems = []
    folders = sorted(p for p in src.iterdir() if p.is_dir()) if src.is_dir() else []
    if not folders:
        problems.append(f"no wallpaper folders found in {src}")
    for folder in folders:
        for name in REQUIRED:
            if not (folder / name).is_file():
                problems.append(f"{folder.name}: missing {name}")
        if not (folder / PREVIEW).is_file() and not (folder / (PREVIEW + ".b64")).is_file():
            problems.append(f"{folder.name}: missing {PREVIEW} (or {PREVIEW}.b64)")
        for jf in ("LivelyInfo.json", "LivelyProperties.json"):
            path = folder / jf
            if not path.is_file():
                continue
            try:
                data = json.loads(path.read_text(encoding="utf-8-sig"))
            except Exception as e:  # noqa: BLE001 - report any parse failure
                problems.append(f"{folder.name}/{jf}: invalid JSON: {e}")
                continue
            if jf == "LivelyInfo.json":
                for key in ("Title", "Author", "Desc"):
                    if not data.get(key):
                        problems.append(f"{folder.name}/{jf}: missing {key}")
    return [f.name for f in folders], problems


def next_number(bundle_dir=BUNDLE_DIR):
    numbers = [int(p.stem) for p in bundle_dir.glob("*.zip") if p.stem.isdigit()]
    return max(numbers, default=0) + 1


def build(number, src=SRC, bundle_dir=BUNDLE_DIR):
    folders, problems = check_sources(src)
    if problems:
        return None, problems
    bundle_dir.mkdir(parents=True, exist_ok=True)
    out = bundle_dir / f"{number}.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for name in folders:
            for file in REQUIRED:
                # Standard zip "/" separator (Python 3.15 normalizes "\" here
                # anyway); matches bundles 1.zip / 2.zip contents.
                zf.write(src / name / file, arcname=f"{name}\\{file}")
            preview = src / name / PREVIEW
            if preview.is_file():
                zf.write(preview, arcname=f"{name}\\{PREVIEW}")
            else:
                data = base64.b64decode((src / name / (PREVIEW + ".b64")).read_text())
                zf.writestr(f"{name}\\{PREVIEW}", data)
    return out, []


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--number", type=int, default=None,
                        help="bundle number to write (default: next free)")
    parser.add_argument("--check", action="store_true",
                        help="validate sources without building")
    parser.add_argument("--src-dir", default=None,
                        help="source folder (default: wallpapers-src/)")
    args = parser.parse_args(argv)

    if args.check:
        folders, problems = check_sources(Path(args.src_dir) if args.src_dir else SRC)
        if problems:
            print("\n".join(problems))
            return 1
        print(f"OK: {len(folders)} wallpaper source(s) valid: {', '.join(folders)}")
        return 0

    number = args.number if args.number is not None else next_number()
    out, problems = build(number, Path(args.src_dir) if args.src_dir else SRC)
    if problems:
        print("\n".join(problems))
        return 1
    print(f"Built {out} ({out.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

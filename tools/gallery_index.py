#!/usr/bin/env python3
"""Generate docs/GALLERY.md: every bundled Wicked wallpaper, by pack.

Reads LivelyInfo.json from wallpapers-src (pack 3), desktop-suite-src
(packs 4/5) and wallpapers6-src (pack 6) so the gallery can never drift
from what actually ships.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKS = [
    ("Pack 3 — Wicked Essentials (24)", "wallpapers-src"),
    ("Desktop Suite (packs 4-5)", "desktop-suite-src"),
    ("Pack 6 (8)", "wallpapers6-src"),
    ("Pack 8 (6)", "wallpapers8-src"),
    ("Pack 9 — Anime Nights (8)", "wallpapers9-src"),
]


def collect(src_dir: Path):
    entries = []
    for folder in sorted(p for p in src_dir.iterdir() if p.is_dir()):
        info_path = folder / "LivelyInfo.json"
        if not info_path.is_file():
            continue
        info = json.loads(info_path.read_text(encoding="utf-8-sig"))
        props = {}
        props_path = folder / "LivelyProperties.json"
        if props_path.is_file():
            props = json.loads(props_path.read_text(encoding="utf-8-sig"))
        entries.append({
            "title": info.get("Title", folder.name),
            "desc": info.get("Desc", ""),
            "tags": info.get("Tags", []),
            "sound": "ambientSound" in props,
            "folder": folder.name,
        })
    return entries


def main() -> int:
    lines = ["# Wicked Wallpaper Gallery", "",
             "Every bundled wallpaper, generated from the shipped sources "
             "by `tools/gallery_index.py`. All original, CC0.", ""]
    total = 0
    for heading, src in PACKS:
        entries = collect(ROOT / src)
        total += len(entries)
        lines += [f"## {heading}", ""]
        for e in entries:
            sound = " · ambient sound" if e["sound"] else ""
            tags = ", ".join(e["tags"])
            lines.append(f"- **{e['title']}** (`{e['folder']}`){sound} — {e['desc']} "
                         f"Tags: {tags}.")
        lines.append("")
    lines.append(f"**{total} bundled wallpapers/layers** plus packs 1-2 "
                 "(6 originals) = " + str(total + 6) + " total.")
    out = ROOT / "docs" / "GALLERY.md"
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {out} ({total} entries)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

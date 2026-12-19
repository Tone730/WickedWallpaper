#!/usr/bin/env python3
"""Wicked wallpaper safety scanner.

Statically scans wallpaper folders (web wallpapers especially) and reports
permission-style badges and risk findings before you run someone else's
wallpaper:

  NETWORK   - makes network requests (fetch/XHR/WebSocket/remote URLs)
  AUDIO     - plays or captures audio
  FILES     - touches file APIs / downloads
  EVAL      - eval / Function constructor / innerHTML injection sinks
  MINER     - crypto-miner fingerprints
  TRACKING  - analytics / fingerprinting fingerprints

Usage:
  python tools/wallpaper_safety.py <wallpaper-folder> [more folders...]
  python tools/wallpaper_safety.py --library <library-wallpapers-dir>
  python tools/wallpaper_safety.py --json <folder>

Exit code 0 = no high-risk findings, 2 = high-risk findings present.
This is a static heuristic scan, not a guarantee: it reads files as text
and never executes wallpaper code.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

TEXT_SUFFIXES = {".html", ".htm", ".js", ".mjs", ".css", ".json", ".txt", ".svg"}
MAX_FILE_BYTES = 2_000_000

RULES = [
    # (badge, severity, pattern, description)
    ("NETWORK", "info", r"\bfetch\s*\(", "fetch() network request"),
    ("NETWORK", "info", r"XMLHttpRequest", "XMLHttpRequest network request"),
    ("NETWORK", "info", r"\bWebSocket\s*\(", "WebSocket connection"),
    ("NETWORK", "info", r"https?://(?!www\.w3\.org)[^\s\"'<>]+", "remote URL"),
    ("NETWORK", "medium", r"navigator\.sendBeacon", "sendBeacon (silent data send)"),
    ("AUDIO", "info", r"AudioContext|webkitAudioContext", "WebAudio playback/synthesis"),
    ("AUDIO", "high", r"getUserMedia", "microphone/camera capture request"),
    ("FILES", "medium", r"showOpenFilePicker|showSaveFilePicker|showDirectoryPicker",
     "file picker access"),
    ("FILES", "medium", r"createWritable|FileSystemWritableFileStream", "file writing"),
    ("FILES", "info", r"localStorage|sessionStorage|indexedDB", "local storage"),
    ("EVAL", "high", r"\beval\s*\(", "eval() code execution"),
    ("EVAL", "high", r"new\s+Function\s*\(", "Function constructor code execution"),
    ("EVAL", "medium", r"\.innerHTML\s*=", "innerHTML injection sink"),
    ("EVAL", "medium", r"document\.write\s*\(", "document.write"),
    ("MINER", "high", r"coinhive|cryptonight|coinimp|crypto-loot|webmine|miner\.start",
     "crypto-miner fingerprint"),
    ("TRACKING", "medium", r"google-analytics|googletagmanager|gtag\s*\(|mixpanel|amplitude|hotjar|fullstory",
     "analytics/tracking fingerprint"),
    ("TRACKING", "medium", r"canvas\.toDataURL.*fingerprint|fingerprintjs", "fingerprinting"),
    ("NETWORK", "high", r"eval\s*\(\s*await|eval\s*\(\s*atob", "download-and-eval pattern"),
]

COMPILED = [(badge, sev, re.compile(pat, re.IGNORECASE), desc)
            for badge, sev, pat, desc in RULES]
SEVERITY_ORDER = {"info": 0, "medium": 1, "high": 2}


def scan_folder(folder: Path) -> dict:
    findings = []
    badges = set()
    files_scanned = 0
    for path in sorted(folder.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in TEXT_SUFFIXES:
            continue
        if path.name in ("LivelyInfo.json", "LivelyProperties.json"):
            continue  # metadata (contact links etc.), not executable code
            continue
        try:
            if path.stat().st_size > MAX_FILE_BYTES:
                continue
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        files_scanned += 1
        for badge, severity, pattern, desc in COMPILED:
            for match in pattern.finditer(text):
                badges.add(badge)
                findings.append({
                    "badge": badge,
                    "severity": severity,
                    "file": str(path.relative_to(folder)),
                    "description": desc,
                    "evidence": match.group(0)[:80],
                })
                break  # one finding per rule per file is enough signal
    worst = max((SEVERITY_ORDER[f["severity"]] for f in findings), default=-1)
    verdict = {2: "HIGH RISK", 1: "REVIEW", 0: "OK (info only)", -1: "CLEAN"}[worst]
    return {
        "folder": str(folder),
        "name": folder.name,
        "files_scanned": files_scanned,
        "badges": sorted(badges),
        "verdict": verdict,
        "findings": findings,
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("folders", nargs="*", help="wallpaper folder(s) to scan")
    parser.add_argument("--library", help="scan every wallpaper folder in a library dir")
    parser.add_argument("--json", action="store_true", help="machine-readable output")
    args = parser.parse_args(argv)

    targets = [Path(f) for f in args.folders]
    if args.library:
        lib = Path(args.library)
        targets += [p for p in sorted(lib.iterdir()) if p.is_dir()]
    if not targets:
        parser.error("give at least one wallpaper folder or --library")

    results = [scan_folder(t) for t in targets if t.is_dir()]
    if args.json:
        print(json.dumps(results, indent=2))
    else:
        for r in results:
            badges = " ".join("[" + b + "]" for b in r["badges"]) or "[no badges]"
            print(f"{r['name']}: {r['verdict']}  {badges}  ({r['files_scanned']} files scanned)")
            for f in r["findings"]:
                if f["severity"] != "info":
                    print(f"  {f['severity'].upper():6} {f['file']}: {f['description']} ({f['evidence']})")
    return 2 if any(r["verdict"] == "HIGH RISK" for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())

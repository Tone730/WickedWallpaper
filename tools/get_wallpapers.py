#!/usr/bin/env python3
"""Download wallpapers from the Wicked Wallpaper gallery and optionally install
them straight into the app's library.

Examples:
    python tools/get_wallpapers.py list
    python tools/get_wallpapers.py list --search snow
    python tools/get_wallpapers.py list --kind video
    python tools/get_wallpapers.py get --slug kanbara-evening-snow
    python tools/get_wallpapers.py get --search "Hiroshige" --limit 5
    python tools/get_wallpapers.py get --provider "Wikimedia Commons" --install
    python tools/get_wallpapers.py get --kind video-sound --install
    python tools/get_wallpapers.py get --all --install
"""
from __future__ import annotations

import argparse
import io
import json
import os
import shutil
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = Path(__file__).resolve().parent
if str(TOOLS) not in sys.path:
    sys.path.insert(0, str(TOOLS))

import community_lib as lib  # noqa: E402

SITE_URL = "https://tone730.github.io/WickedWallpaper/"
GALLERY_URL = SITE_URL + "gallery.json"
USER_AGENT = "WickedWallpaper/1.0 (+https://github.com/Tone730/WickedWallpaper)"
MAX_ZIP_BYTES = 80 * 1024 * 1024
MAX_UNCOMPRESSED_BYTES = 250 * 1024 * 1024
MAX_ZIP_ENTRIES = 80


class WallpaperDownloadError(RuntimeError):
    pass


def default_out_dir() -> Path:
    return Path.home() / "Downloads" / "WickedWallpapers"


def default_library_dir() -> Path:
    local = os.environ.get("LOCALAPPDATA")
    base = Path(local) if local else Path.home() / "AppData" / "Local"
    return base / "Wicked Wallpaper" / "Library" / "wallpapers"


def http_get_bytes(url: str, *, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        length = resp.headers.get("Content-Length")
        if length and length.isdigit() and int(length) > MAX_ZIP_BYTES:
            raise WallpaperDownloadError(f"file is too large ({length} bytes): {url}")
        data = resp.read(MAX_ZIP_BYTES + 1)
    if len(data) > MAX_ZIP_BYTES:
        raise WallpaperDownloadError(f"file is too large: {url}")
    return data


def fetch_catalog(url: str = GALLERY_URL, *, timeout: int = 30) -> list[dict]:
    """Fetch gallery.json from the public gallery and return its entries."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    entries = data.get("entries") if isinstance(data, dict) else None
    if not isinstance(entries, list):
        raise WallpaperDownloadError(f"unexpected gallery data from {url}")
    return [dict(e, zip_url=SITE_URL + f"packs/{e['slug']}.zip")
            for e in entries if isinstance(e, dict) and e.get("slug")]


def load_local_catalog(root: Path | None = None) -> list[dict]:
    root = Path(root or lib.COMMUNITY_DIR)
    return [dict(e, zip_url="") for e in lib.community_entries(root)
            if not lib.validate_folder(root / e["slug"])]


def load_catalog(*, offline: bool = False, root: Path | None = None,
                 source: str = "auto", log=print) -> tuple[list[dict], str]:
    """Return (entries, origin) where origin is 'online' or 'local'."""
    if source == "local" or offline:
        return load_local_catalog(root), "local"
    try:
        entries = fetch_catalog()
        return entries, "online"
    except Exception as exc:
        if source == "online":
            raise
        log(f"Could not reach the online gallery ({exc}); using local community-wallpapers/.")
        return load_local_catalog(root), "local"


def entry_kind_key(entry: dict) -> str:
    """Return 'picture', 'video' (silent live video) or 'video-sound'."""
    kind = str(entry.get("kind") or "").lower()
    if not kind:
        media = str(entry.get("media") or "").lower()
        tags = [str(t).lower() for t in (entry.get("tags") or [])]
        kind = "video" if media.endswith((".webm", ".mp4")) or "live" in tags else "image"
    if kind == "video":
        has_audio = entry.get("has_audio")
        if has_audio is None:
            src = entry.get("source") or {}
            has_audio = str(src.get("Audio") or "").lower() in ("yes", "true", "1")
        return "video-sound" if has_audio else "video"
    return "picture"


def filter_entries(entries: list[dict], *, slugs: list[str] | None = None,
                   search: str | None = None, tags: list[str] | None = None,
                   provider: str | None = None, kind: str | None = None,
                   limit: int | None = None) -> list[dict]:
    if slugs:
        wanted = []
        by_slug = {e["slug"]: e for e in entries}
        for slug in slugs:
            slug = slug.strip()
            if slug in by_slug:
                wanted.append(by_slug[slug])
        chosen = wanted
    else:
        chosen = list(entries)
    if search:
        terms = [t for t in search.lower().split() if t]
        def searchable(e):
            src = e.get("source") or {}
            return " ".join([
                str(e.get("title") or ""), str(e.get("author") or ""),
                str(e.get("desc") or ""), str(e.get("slug") or ""),
                str(src.get("Provider") or ""), str(src.get("Artist") or ""),
                str(src.get("Date") or ""), " ".join(e.get("tags") or []),
            ]).lower()
        chosen = [e for e in chosen if all(t in searchable(e) for t in terms)]
    if provider:
        p = provider.strip().lower()
        chosen = [e for e in chosen
                  if str((e.get("source") or {}).get("Provider") or "").lower() == p]
    if kind:
        k = kind.strip().lower()
        if k in ("video", "live"):
            chosen = [e for e in chosen if entry_kind_key(e) in ("video", "video-sound")]
        elif k in ("video-sound", "with-sound", "sound"):
            chosen = [e for e in chosen if entry_kind_key(e) == "video-sound"]
        elif k in ("picture", "image"):
            chosen = [e for e in chosen if entry_kind_key(e) == "picture"]
    if tags:
        for tag in tags:
            t = tag.strip().lower()
            chosen = [e for e in chosen if t in [str(x).lower() for x in (e.get("tags") or [])]]
    if limit is not None:
        chosen = chosen[:max(0, limit)]
    return chosen


def check_zip_bytes(data: bytes, name: str = "wallpaper.zip") -> None:
    if not data:
        raise WallpaperDownloadError(f"empty download: {name}")
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            infos = [i for i in zf.infolist() if not i.is_dir()]
            if len(infos) > MAX_ZIP_ENTRIES:
                raise WallpaperDownloadError(f"zip has too many files: {name}")
            total = sum(i.file_size for i in infos)
            if total > MAX_UNCOMPRESSED_BYTES:
                raise WallpaperDownloadError(f"zip unpacks too large: {name}")
    except zipfile.BadZipFile as exc:
        raise WallpaperDownloadError(f"not a valid zip file: {name}: {exc}") from exc


def extract_wallpaper_zip(data: bytes, dest: Path, slug: str) -> Path:
    """Safely extract a gallery zip into *dest* and return its wallpaper folder."""
    check_zip_bytes(data, slug)
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    tmp_zip = dest / f".{slug}.download.zip"
    tmp_zip.write_bytes(data)
    try:
        lib.extract_zip_safely(tmp_zip, dest)
    finally:
        try:
            tmp_zip.unlink()
        except OSError:
            pass
    if (dest / "LivelyInfo.json").is_file():
        folder = dest
    else:
        folders = [p for p in sorted(dest.iterdir())
                   if p.is_dir() and (p / "LivelyInfo.json").is_file()]
        if not folders:
            raise WallpaperDownloadError(f"zip does not contain a wallpaper (LivelyInfo.json): {slug}")
        folder = folders[0]
    problems = lib.validate_folder(folder)
    if problems:
        raise WallpaperDownloadError(
            f"downloaded wallpaper failed validation: {slug}: " + "; ".join(problems[:3]))
    return folder


def install_folder(folder: Path, library: Path, slug: str, *, replace: bool = False) -> bool:
    """Copy a validated wallpaper folder into the Lively library."""
    library = Path(library)
    target = library / slug
    if target.exists():
        if not replace:
            return False
        shutil.rmtree(target)
    library.mkdir(parents=True, exist_ok=True)
    lib.copy_wallpaper(folder, target)
    if not (target / "LivelyInfo.json").is_file() or not (target / "index.html").is_file():
        shutil.rmtree(target, ignore_errors=True)
        raise WallpaperDownloadError(f"installed wallpaper is incomplete: {slug}")
    return True


def download_entry(entry: dict, *, origin: str, out_dir: Path, library: Path | None = None,
                   extract: bool = False, replace: bool = False,
                   root: Path | None = None, log=print) -> dict:
    slug = entry["slug"]
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = out_dir / f"{slug}.zip"
    if origin == "online":
        data = http_get_bytes(entry.get("zip_url") or f"{SITE_URL}packs/{slug}.zip")
    else:
        folder = Path(root or lib.COMMUNITY_DIR) / slug
        with tempfile.TemporaryDirectory() as tmp:
            built = lib.build_zip(folder, Path(tmp) / f"{slug}.zip")
            data = built.read_bytes()
    check_zip_bytes(data, slug)
    zip_path.write_bytes(data)
    result = {"slug": slug, "zip": str(zip_path), "installed": False, "extracted": False}
    if extract or library is not None:
        with tempfile.TemporaryDirectory() as tmp:
            folder = extract_wallpaper_zip(data, Path(tmp), slug)
            if extract:
                dest = out_dir / slug
                if dest.exists():
                    shutil.rmtree(dest)
                lib.copy_wallpaper(folder, dest)
                result["extracted"] = True
            if library is not None:
                result["installed"] = install_folder(folder, library, slug, replace=replace)
    log(f"  saved {zip_path}")
    return result


def cmd_list(args) -> int:
    entries, origin = load_catalog(offline=args.offline, source=args.catalog,
                                   log=lambda m: print(m, file=sys.stderr))
    if args.slug or args.search or args.tag or args.provider or args.kind:
        chosen = filter_entries(entries, slugs=args.slug or None, search=args.search,
                                tags=args.tag or None, provider=args.provider,
                                kind=args.kind, limit=args.limit)
    else:
        chosen = entries[:args.limit] if args.limit else entries
    print(f"{len(chosen)} of {len(entries)} wallpaper(s) ({origin} catalog):")
    labels = {"video-sound": "live+sound", "video": "live", "picture": "picture"}
    for e in chosen:
        src = e.get("source") or {}
        provider = src.get("Provider") or "community"
        tags = ", ".join(e.get("tags") or [])
        label = labels[entry_kind_key(e)]
        print(f"  {e['slug']:<48} {label:<10} {e.get('title', '')[:40]:<42} "
              f"{provider[:22]:<24} {tags[:36]}")
    return 0


def cmd_get(args) -> int:
    entries, origin = load_catalog(offline=args.offline, source=args.catalog,
                                   log=lambda m: print(m, file=sys.stderr))
    has_filter = bool(args.slug or args.search or args.tag or args.provider or args.kind)
    if not has_filter and not args.all:
        print("Nothing selected. Use --all, --slug SLUG, --search TEXT, --tag TAG, "
              "--kind picture|video|video-sound or --provider NAME "
              "(see: python tools/get_wallpapers.py list).", file=sys.stderr)
        return 2
    chosen = filter_entries(entries, slugs=args.slug or None, search=args.search,
                            tags=args.tag or None, provider=args.provider,
                            kind=args.kind, limit=args.limit)
    if args.slug:
        found = {e["slug"] for e in chosen}
        for slug in args.slug:
            if slug.strip() not in found:
                print(f"Wallpaper not found in gallery: {slug}", file=sys.stderr)
    if not chosen:
        print("No matching wallpapers.")
        return 1
    out_dir = Path(args.out) if args.out else default_out_dir()
    library = Path(args.library) if args.library else default_library_dir()
    install = bool(args.install)
    print(f"Downloading {len(chosen)} wallpaper(s) from the {origin} catalog ...")
    if args.dry_run:
        for e in chosen:
            print(f"  would download {e['slug']}: {e.get('title', '')}")
        return 0
    downloaded = installed = skipped = failed = 0
    for e in chosen:
        try:
            res = download_entry(e, origin=origin, out_dir=out_dir,
                                 library=library if install else None,
                                 extract=args.extract, replace=args.replace,
                                 root=Path(args.root) if args.root else None)
        except Exception as exc:
            failed += 1
            print(f"  FAILED {e['slug']}: {exc}", file=sys.stderr)
            continue
        downloaded += 1
        if install:
            if res["installed"]:
                installed += 1
            else:
                skipped += 1
                print(f"  already installed: {e['slug']} (use --replace to reinstall)")
        print(f"  ok {e['slug']}")
    print(f"Done: {downloaded} downloaded to {out_dir}"
          + (f", {installed} installed to {library}" if install else "")
          + (f", {skipped} already installed" if skipped else "")
          + (f", {failed} failed" if failed else "") + ".")
    if install and installed:
        print("Restart Wicked Wallpaper (or refresh the library) to see the new wallpapers.")
    return 0 if failed == 0 else 1


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Download wallpapers from the Wicked Wallpaper gallery and optionally "
                    "install them directly into the app library.")
    sub = p.add_subparsers(dest="command", required=True)

    def add_common(sp):
        sp.add_argument("--catalog", choices=["auto", "online", "local"], default="auto",
                        help="where to read the wallpaper list from (default: online, local fallback)")
        sp.add_argument("--offline", action="store_true", help="use local community-wallpapers/ only")
        sp.add_argument("--root", default=None, help="community-wallpapers folder for local catalog")
        sp.add_argument("--slug", action="append", default=None, help="exact wallpaper slug (repeatable)")
        sp.add_argument("--search", default=None, help="match words in title/tags/author/provider")
        sp.add_argument("--tag", action="append", default=None, help="only wallpapers with this tag")
        sp.add_argument("--provider", default=None, help='source provider, e.g. "Wikimedia Commons"')
        sp.add_argument("--kind", default=None, choices=["picture", "video", "video-sound"],
                        help="filter by type: picture, live video (video) or live video with sound")
        sp.add_argument("--limit", type=int, default=None, help="maximum number to show/download")

    ls = sub.add_parser("list", help="list wallpapers available in the gallery")
    add_common(ls)
    ls.set_defaults(func=cmd_list)

    gt = sub.add_parser("get", help="download (and optionally install) wallpapers")
    add_common(gt)
    gt.add_argument("--all", action="store_true", help="select every wallpaper")
    gt.add_argument("--out", default=None,
                    help="folder for downloaded .zip files (default: Downloads/WickedWallpapers)")
    gt.add_argument("--install", action="store_true",
                    help="also install into the Wicked Wallpaper app library")
    gt.add_argument("--library", default=None,
                    help="app library folder (default: %%LOCALAPPDATA%%/Wicked Wallpaper/Library/wallpapers)")
    gt.add_argument("--extract", action="store_true", help="also unpack each wallpaper into --out")
    gt.add_argument("--replace", action="store_true", help="overwrite already installed wallpapers")
    gt.add_argument("--dry-run", action="store_true", help="show what would be downloaded")
    gt.set_defaults(func=cmd_get)
    return p


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())

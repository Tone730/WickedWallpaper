#!/usr/bin/env python3
"""Shared helpers for Wicked Wallpaper community submissions.

Community wallpapers live in ``community-wallpapers/<slug>/`` and use the
same self-contained Lively web-wallpaper layout as the bundled packs:

    index.html, app.js, LivelyInfo.json, LivelyProperties.json,
    preview.png (or preview.png.b64), plus any local media files.

The helpers here are deliberately conservative because they run on content
from other people. They only read files as data, never execute wallpaper
code, and they reject external network code, unsafe file types, oversized
archives and wallpapers that the safety scanner rates REVIEW or HIGH RISK.

Stdlib only (Pillow/ffmpeg are optional, used only to make previews).
"""
from __future__ import annotations

import base64
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
import zlib
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
ROOT = TOOLS_DIR.parent
COMMUNITY_DIR = ROOT / "community-wallpapers"
DOCS_DIR = ROOT / "docs"
PAGE_DIR = DOCS_DIR / "community"

sys.path.insert(0, str(TOOLS_DIR))
try:
    from wallpaper_safety import scan_folder as _safety_scan
except Exception:  # pragma: no cover - safety scanner should always exist
    _safety_scan = None

REQUIRED = ("index.html", "app.js", "LivelyInfo.json", "LivelyProperties.json")
PREVIEW_NAMES = ("preview.png", "preview.png.b64")
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,48}$")

MAX_FILES = 40
MAX_TEXT_BYTES = 2 * 1024 * 1024
MAX_MEDIA_BYTES = 25 * 1024 * 1024
MAX_TOTAL_BYTES = 40 * 1024 * 1024

TEXT_SUFFIXES = {".html", ".htm", ".js", ".mjs", ".css", ".json", ".txt", ".svg", ".b64"}
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".avif"}
VIDEO_SUFFIXES = {".mp4", ".webm"}
AUDIO_SUFFIXES = {".mp3", ".ogg", ".wav", ".m4a"}
ALLOWED_SUFFIXES = TEXT_SUFFIXES | IMAGE_SUFFIXES | VIDEO_SUFFIXES | AUDIO_SUFFIXES

LICENSES = (
    "CC0-1.0",
    "CC-BY-4.0",
    "CC-BY-SA-4.0",
    "MIT",
    "Apache-2.0",
    "Unlicense",
    "Public Domain",
)

# The validator rejects these because a community wallpaper must stay
# self-contained and must not load or run remote code.
UNSAFE_CODE = (
    (re.compile(r"\b(?:src|href)\s*=\s*[\"']https?://", re.I),
     "external script/style/image URL"),
    (re.compile(r"url\(\s*[\"']?https?://", re.I),
     "external CSS url()"),
    (re.compile(r"\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(", re.I),
     "network request API"),
    (re.compile(r"navigator\.sendBeacon", re.I),
     "network beacon API"),
    (re.compile(r"\beval\s*\(|\bnew\s+Function\s*\(", re.I),
     "dynamic code evaluation"),
    (re.compile(r"document\.write\s*\(", re.I),
     "document.write"),
    (re.compile(r"<iframe\b|<object\b|<embed\b", re.I),
     "embedded external document"),
)


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    slug = slug[:48].strip("-")
    return slug or "community-wallpaper"


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def _preview_bytes(folder: Path) -> bytes | None:
    png = folder / "preview.png"
    if png.is_file():
        return png.read_bytes()
    b64 = folder / "preview.png.b64"
    if b64.is_file():
        try:
            return base64.b64decode(b64.read_text(encoding="ascii"))
        except Exception:
            return None
    return None


def _is_png(data: bytes) -> bool:
    return data.startswith(b"\x89PNG\r\n\x1a\n")


def _files(folder: Path) -> list[Path]:
    return sorted(p for p in folder.iterdir() if p.is_file())


def _all_entries(folder: Path) -> list[Path]:
    return sorted(p for p in folder.rglob("*"))


def validate_folder(folder: Path, *, run_safety: bool = True) -> list[str]:
    """Return a list of human-readable problems (empty means valid)."""
    problems: list[str] = []
    if not folder.is_dir():
        return [f"{folder}: not a folder"]
    slug = folder.name
    if not SLUG_RE.match(slug):
        problems.append(
            f"{slug}: folder name must be lowercase letters, numbers and hyphens "
            "(2-49 chars, e.g. my-anime-scene)")

    nested = [p for p in _all_entries(folder) if p.is_dir()]
    if nested:
        problems.append(f"{slug}: subfolders are not allowed ({nested[0].name})")
    files = _files(folder)
    if not files:
        problems.append(f"{slug}: folder is empty")
        return problems
    if len(files) > MAX_FILES:
        problems.append(f"{slug}: too many files ({len(files)}; max {MAX_FILES})")

    names = {p.name for p in files}
    for name in REQUIRED:
        if name not in names:
            problems.append(f"{slug}: missing {name}")
    if not any(name in names for name in PREVIEW_NAMES):
        problems.append(f"{slug}: missing preview.png (or preview.png.b64)")

    total = 0
    for path in files:
        if path.is_symlink():
            problems.append(f"{slug}/{path.name}: symlinks are not allowed")
            continue
        suffix = path.suffix.lower()
        if path.name == "preview.png.b64":
            suffix = ".b64"
        if suffix not in ALLOWED_SUFFIXES:
            problems.append(f"{slug}/{path.name}: file type {suffix or '(none)'} is not allowed")
            continue
        try:
            size = path.stat().st_size
        except OSError as exc:
            problems.append(f"{slug}/{path.name}: cannot read ({exc})")
            continue
        total += size
        if suffix in IMAGE_SUFFIXES | VIDEO_SUFFIXES | AUDIO_SUFFIXES:
            if size > MAX_MEDIA_BYTES:
                problems.append(f"{slug}/{path.name}: media is too large "
                                f"({size / 1048576:.1f} MB; max {MAX_MEDIA_BYTES // 1048576} MB)")
        elif size > MAX_TEXT_BYTES:
            problems.append(f"{slug}/{path.name}: text file is too large "
                            f"({size / 1048576:.1f} MB; max {MAX_TEXT_BYTES // 1048576} MB)")
    if total > MAX_TOTAL_BYTES:
        problems.append(f"{slug}: folder is too large ({total / 1048576:.1f} MB; "
                        f"max {MAX_TOTAL_BYTES // 1048576} MB)")

    info = None
    info_path = folder / "LivelyInfo.json"
    if info_path.is_file():
        try:
            info = _read_json(info_path)
        except Exception as exc:
            problems.append(f"{slug}/LivelyInfo.json: invalid JSON: {exc}")
    if isinstance(info, dict):
        for key, limit in (("Title", 80), ("Author", 60), ("Desc", 400)):
            value = info.get(key)
            if not isinstance(value, str) or not value.strip():
                problems.append(f"{slug}/LivelyInfo.json: missing {key}")
            elif len(value) > limit:
                problems.append(f"{slug}/LivelyInfo.json: {key} is longer than {limit} characters")
        if info.get("Type") != "web":
            problems.append(f"{slug}/LivelyInfo.json: Type must be \"web\"")
        if info.get("FileName") != "index.html":
            problems.append(f"{slug}/LivelyInfo.json: FileName must be \"index.html\"")
        license_value = info.get("License")
        if license_value not in LICENSES:
            problems.append(f"{slug}/LivelyInfo.json: License must be one of "
                            + ", ".join(LICENSES))
        tags = info.get("Tags", [])
        if tags is not None:
            if not isinstance(tags, list) or not all(isinstance(t, str) for t in tags):
                problems.append(f"{slug}/LivelyInfo.json: Tags must be a list of strings")
            elif len(tags) > 12:
                problems.append(f"{slug}/LivelyInfo.json: at most 12 tags")
    elif info is not None:
        problems.append(f"{slug}/LivelyInfo.json: root must be an object")

    props_path = folder / "LivelyProperties.json"
    if props_path.is_file():
        try:
            props = _read_json(props_path)
        except Exception as exc:
            problems.append(f"{slug}/LivelyProperties.json: invalid JSON: {exc}")
            props = None
        if props is not None and not isinstance(props, dict):
            problems.append(f"{slug}/LivelyProperties.json: root must be an object")
        elif isinstance(props, dict):
            for sound_key in ("ambientSound", "sound"):
                sound = props.get(sound_key)
                if isinstance(sound, dict):
                    if sound.get("type") != "checkbox":
                        problems.append(
                            f"{slug}/LivelyProperties.json: {sound_key} must be a checkbox")
                    elif sound.get("value") is not False:
                        problems.append(
                            f"{slug}/LivelyProperties.json: {sound_key} must default to false")
            volume = props.get("volume")
            if isinstance(volume, dict):
                if volume.get("type") != "slider":
                    problems.append(f"{slug}/LivelyProperties.json: volume must be a slider")
                elif not (0 <= float(volume.get("min", 0)) <= float(volume.get("value", 0))
                          <= float(volume.get("max", 100)) <= 100):
                    problems.append(f"{slug}/LivelyProperties.json: volume must stay between 0 and 100")

    preview = _preview_bytes(folder)
    if preview is None:
        if any(name in names for name in PREVIEW_NAMES):
            problems.append(f"{slug}: preview.png is not valid base64 data")
    elif not _is_png(preview):
        problems.append(f"{slug}: preview must be a PNG image")

    for path in files:
        if path.suffix.lower() not in TEXT_SUFFIXES:
            continue
        if path.name in ("LivelyInfo.json", "LivelyProperties.json"):
            continue  # metadata may contain a contact URL
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for pattern, description in UNSAFE_CODE:
            if pattern.search(text):
                problems.append(f"{slug}/{path.name}: {description} is not allowed")
                break

    if run_safety and _safety_scan is not None:
        result = _safety_scan(folder)
        if result["verdict"] in ("HIGH RISK", "REVIEW"):
            details = ", ".join(sorted({f["description"] for f in result["findings"]
                                        if f["severity"] in ("high", "medium")}))
            problems.append(f"{slug}: safety scan says {result['verdict']}"
                            + (f" ({details})" if details else ""))
    return problems


def validate_root(root: Path = COMMUNITY_DIR, *, only: list[str] | None = None) -> dict:
    """Validate every wallpaper folder under *root* (or just *only*)."""
    root = Path(root)
    if not root.is_dir():
        return {"folders": [], "problems": [f"{root}: community folder not found"]}
    folders = sorted(p for p in root.iterdir()
                     if p.is_dir() and not p.name.startswith((".", "_")))
    if only is not None:
        wanted = set(only)
        folders = [p for p in folders if p.name in wanted]
        missing = wanted - {p.name for p in folders}
        problems = [f"{name}: folder not found under {root}" for name in sorted(missing)]
    else:
        problems = []
    for folder in folders:
        problems.extend(validate_folder(folder))
    return {"folders": [p.name for p in folders], "problems": problems}


def read_info(folder: Path) -> dict:
    return _read_json(Path(folder) / "LivelyInfo.json")


def preview_bytes(folder: Path) -> bytes:
    data = _preview_bytes(Path(folder))
    if data is None:
        raise ValueError(f"{folder}: no preview.png / preview.png.b64")
    return data


def build_zip(folder: Path, out_path: Path) -> Path:
    """Zip one wallpaper folder into a Lively-importable package."""
    folder = Path(folder)
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    files = _files(folder)
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in files:
            zf.write(path, arcname=f"{folder.name}\\{path.name}")
    return out_path


def copy_wallpaper(src: Path, dest: Path) -> None:
    """Copy only the allowed, flat files of a wallpaper folder."""
    src = Path(src)
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    for path in _files(src):
        if path.is_symlink() or path.suffix.lower() not in ALLOWED_SUFFIXES:
            continue
        shutil.copy2(path, dest / path.name)


def extract_zip_safely(zip_path: Path, dest: Path) -> None:
    """Extract a user-supplied zip without allowing path traversal."""
    zip_path = Path(zip_path)
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path) as zf:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/")
            if name.endswith("/"):
                continue
            parts = [p for p in name.split("/") if p not in ("", ".")]
            if not parts or any(p == ".." for p in parts) or name.startswith("/"):
                raise ValueError(f"unsafe path in zip: {info.filename}")
            target = dest.joinpath(*parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as out:
                shutil.copyfileobj(src, out)


WRAPPER_VERSION = "wicked-media-wrapper-2"
WRAPPER_VERSION_V1 = "wicked-media-wrapper-1"
WRAPPER_MEDIA_SUFFIXES = IMAGE_SUFFIXES | VIDEO_SUFFIXES

# ---------------------------------------------------------------------------
# Wrapping a picture or video into a Lively web wallpaper
# ---------------------------------------------------------------------------

WRAPPER_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>{title}</title>
  <style>
    :root {{ color-scheme: dark; }}
    * {{ box-sizing: border-box; }}
    html, body {{ width: 100%; height: 100%; margin: 0; overflow: hidden; background: #05060c; }}
    body {{ cursor: grab; user-select: none; }}
    body.dragging {{ cursor: grabbing; }}
    #scene {{ position: fixed; inset: 0; width: 100%; height: 100%; display: block; }}
    .hint {{ position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%);
      padding: 7px 14px; border-radius: 999px; background: rgba(5, 8, 18, .62);
      border: 1px solid rgba(255, 255, 255, .12); color: rgba(235, 242, 255, .72);
      font: 11px/1.2 "Segoe UI", sans-serif; letter-spacing: .08em; text-transform: uppercase;
      opacity: 0; animation: hint 1s ease 1.2s forwards, hintOut 1.2s ease 8s forwards;
      pointer-events: none; }}
    @keyframes hint {{ to {{ opacity: .9; }} }}
    @keyframes hintOut {{ to {{ opacity: 0; }} }}
  </style>
</head>
<body data-media="{media}">
  <canvas id="scene" aria-hidden="true"></canvas>
  <div class="hint">Drag to pan &middot; Scroll to zoom</div>
  <script src="app.js"></script>
</body>
</html>
"""

# Legacy version 1 wrapper script. Kept verbatim so wallpapers wrapped before
# sound support was added stay recognised as trusted media by the auto-merge
# check. New wallpapers use WRAPPER_JS below.
WRAPPER_JS_V1 = r"""(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MEDIA = document.body.getAttribute('data-media') || '';
  const IS_VIDEO = /\.(mp4|webm)$/i.test(MEDIA);
  const settings = { fit: 0, zoom: 100, panX: 0, panY: 0, rotate: 0 };
  let W = 0, H = 0, dpr = 1, media = null, ready = false, paused = false;
  let needsDraw = true, last = performance.now();
  let drag = null;

  function resize() {
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    needsDraw = true;
  }

  function loadMedia() {
    if (!MEDIA) return;
    if (IS_VIDEO) {
      const video = document.createElement('video');
      video.src = MEDIA;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.preload = 'auto';
      video.addEventListener('loadeddata', () => {
        media = video;
        ready = true;
        needsDraw = true;
        if (!paused) video.play().catch(() => {});
      });
      video.addEventListener('error', () => { ready = false; needsDraw = true; });
      video.load();
    } else {
      const image = new Image();
      image.decoding = 'async';
      image.addEventListener('load', () => {
        media = image;
        ready = true;
        needsDraw = true;
      });
      image.addEventListener('error', () => { ready = false; needsDraw = true; });
      image.src = MEDIA;
    }
  }

  function mediaSize() {
    if (!media) return [1, 1];
    if (IS_VIDEO) return [media.videoWidth || 1, media.videoHeight || 1];
    return [media.naturalWidth || 1, media.naturalHeight || 1];
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#05060c');
    bg.addColorStop(0.55, '#0b1020');
    bg.addColorStop(1, '#05060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    if (!ready || !media) {
      ctx.fillStyle = 'rgba(220, 232, 255, .55)';
      ctx.font = '600 14px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Loading wallpaper...', W / 2, H / 2);
      return;
    }

    const [nw, nh] = mediaSize();
    const rad = (settings.rotate * 90) * Math.PI / 180;
    const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    const rw = cos * nw + sin * nh;
    const rh = sin * nw + cos * nh;
    const zoom = Math.max(0.25, settings.zoom / 100);
    let sx, sy;
    if (settings.fit === 1) {          // Fit whole picture
      sx = sy = Math.min(W / rw, H / rh) * zoom;
    } else if (settings.fit === 2) {   // Stretch
      sx = (W / rw) * zoom;
      sy = (H / rh) * zoom;
    } else if (settings.fit === 3) {   // Original size
      sx = sy = zoom;
    } else {                           // Auto / fill screen
      sx = sy = Math.max(W / rw, H / rh) * zoom;
    }

    // Bounds after rotation + scale, used to clamp panning so the picture
    // can never be lost completely off-screen.
    const corners = [
      [-nw / 2, -nh / 2], [nw / 2, -nh / 2], [nw / 2, nh / 2], [-nw / 2, nh / 2]
    ].map(([x, y]) => [
      (x * Math.cos(rad) - y * Math.sin(rad)) * sx,
      (x * Math.sin(rad) + y * Math.cos(rad)) * sy
    ]);
    const minX = Math.min(...corners.map(c => c[0]));
    const maxX = Math.max(...corners.map(c => c[0]));
    const minY = Math.min(...corners.map(c => c[1]));
    const maxY = Math.max(...corners.map(c => c[1]));
    const contentW = maxX - minX, contentH = maxY - minY;
    const limitX = Math.abs(W - contentW) / 2;
    const limitY = Math.abs(H - contentH) / 2;
    const offX = Math.max(-limitX, Math.min(limitX, settings.panX / 100 * W));
    const offY = Math.max(-limitY, Math.min(limitY, settings.panY / 100 * H));

    ctx.save();
    ctx.translate(W / 2 + offX, H / 2 + offY);
    ctx.rotate(rad);
    ctx.scale(sx, sy);
    ctx.drawImage(media, -nw / 2, -nh / 2, nw, nh);
    ctx.restore();

    // A gentle vignette keeps the scene feeling like a wallpaper.
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35,
                                       W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) {
      if (IS_VIDEO && media && media.paused && ready) media.play().catch(() => {});
      if (IS_VIDEO || needsDraw) {
        draw();
        needsDraw = false;
      }
    }
    requestAnimationFrame(frame);
  }

  function apply(name, value) {
    if (name === 'fit') settings.fit = Math.max(0, Math.min(3, Number(value) || 0));
    else if (name === 'zoom') settings.zoom = Math.max(25, Math.min(400, Number(value) || 100));
    else if (name === 'panX') settings.panX = Math.max(-50, Math.min(50, Number(value) || 0));
    else if (name === 'panY') settings.panY = Math.max(-50, Math.min(50, Number(value) || 0));
    else if (name === 'rotate') settings.rotate = Math.max(0, Math.min(3, Number(value) || 0));
    else return;
    needsDraw = true;
  }

  window.livelyPropertyListener = (name, value) => apply(name, value);

  window.livelyWallpaperPlaybackChanged = data => {
    try {
      paused = !!(typeof data === 'string' ? JSON.parse(data) : data).IsPaused;
    } catch (e) { /* ignore */ }
    if (media && IS_VIDEO) {
      if (paused) media.pause();
      else media.play().catch(() => {});
    }
    last = performance.now();
    needsDraw = true;
  };

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (media && IS_VIDEO) {
      if (paused) media.pause();
      else media.play().catch(() => {});
    }
    last = performance.now();
  });

  canvas.addEventListener('pointerdown', event => {
    drag = { x: event.clientX, y: event.clientY, panX: settings.panX, panY: settings.panY };
    document.body.classList.add('dragging');
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    settings.panX = Math.max(-50, Math.min(50, drag.panX + (event.clientX - drag.x) / W * 100));
    settings.panY = Math.max(-50, Math.min(50, drag.panY + (event.clientY - drag.y) / H * 100));
    needsDraw = true;
  });
  const endDrag = () => { drag = null; document.body.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    settings.zoom = Math.max(100, Math.min(400, settings.zoom + (event.deltaY < 0 ? 10 : -10)));
    needsDraw = true;
  }, { passive: false });

  window.addEventListener('resize', resize);
  resize();
  loadMedia();
  requestAnimationFrame(frame);
})();
"""


# Version 2 wrapper: same pan/zoom canvas renderer, plus optional sound for
# live video wallpapers. Sound always defaults to off; when enabled, the
# wrapper tries to unmute and falls back to muted playback if the browser
# blocks audible autoplay, then unlocks the sound on the next click/tap.
WRAPPER_JS = r"""(() => {
  'use strict';

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MEDIA = document.body.getAttribute('data-media') || '';
  const IS_VIDEO = /\.(mp4|webm)$/i.test(MEDIA);
  const settings = { fit: 0, zoom: 100, panX: 0, panY: 0, rotate: 0, sound: false, volume: 60 };
  let W = 0, H = 0, dpr = 1, media = null, ready = false, paused = false;
  let needsDraw = true, last = performance.now();
  let drag = null;
  let soundBlocked = false;

  function resize() {
    W = Math.max(320, window.innerWidth);
    H = Math.max(240, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    needsDraw = true;
  }

  function clampVolume(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : settings.volume;
  }

  function playVideo() {
    if (!IS_VIDEO || !media || paused) return;
    const wantsSound = settings.sound && !soundBlocked;
    media.volume = clampVolume(settings.volume) / 100;
    media.muted = !wantsSound;
    const attempt = media.play();
    if (!attempt || typeof attempt.catch !== 'function') return;
    attempt.catch(() => {
      if (!wantsSound) return;
      // Browser blocked audible autoplay: keep moving silently and let the
      // first click/tap unlock the sound again.
      soundBlocked = true;
      media.muted = true;
      const silent = media.play();
      if (silent && typeof silent.catch === 'function') silent.catch(() => {});
    });
  }

  function applyAudio() {
    if (!IS_VIDEO || !media) return;
    media.volume = clampVolume(settings.volume) / 100;
    if (!settings.sound) {
      soundBlocked = false;
      media.muted = true;
      return;
    }
    if (soundBlocked) return;
    media.muted = false;
    if (media.paused && !paused) playVideo();
  }

  function unlockSound() {
    if (!IS_VIDEO || !media || !settings.sound || !soundBlocked) return;
    media.volume = clampVolume(settings.volume) / 100;
    media.muted = false;
    const attempt = media.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => { soundBlocked = false; }).catch(() => { media.muted = true; });
    } else {
      soundBlocked = false;
    }
  }

  function loadMedia() {
    if (!MEDIA) return;
    if (IS_VIDEO) {
      const video = document.createElement('video');
      video.src = MEDIA;
      video.loop = true;
      video.muted = !settings.sound;
      video.volume = clampVolume(settings.volume) / 100;
      video.playsInline = true;
      video.autoplay = true;
      video.preload = 'auto';
      video.addEventListener('loadeddata', () => {
        media = video;
        ready = true;
        needsDraw = true;
        if (!paused) playVideo();
      });
      video.addEventListener('error', () => { ready = false; needsDraw = true; });
      video.load();
    } else {
      const image = new Image();
      image.decoding = 'async';
      image.addEventListener('load', () => {
        media = image;
        ready = true;
        needsDraw = true;
      });
      image.addEventListener('error', () => { ready = false; needsDraw = true; });
      image.src = MEDIA;
    }
  }

  function mediaSize() {
    if (!media) return [1, 1];
    if (IS_VIDEO) return [media.videoWidth || 1, media.videoHeight || 1];
    return [media.naturalWidth || 1, media.naturalHeight || 1];
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#05060c');
    bg.addColorStop(0.55, '#0b1020');
    bg.addColorStop(1, '#05060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    if (!ready || !media) {
      ctx.fillStyle = 'rgba(220, 232, 255, .55)';
      ctx.font = '600 14px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Loading wallpaper...', W / 2, H / 2);
      return;
    }

    const [nw, nh] = mediaSize();
    const rad = (settings.rotate * 90) * Math.PI / 180;
    const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    const rw = cos * nw + sin * nh;
    const rh = sin * nw + cos * nh;
    const zoom = Math.max(0.25, settings.zoom / 100);
    let sx, sy;
    if (settings.fit === 1) {          // Fit whole picture
      sx = sy = Math.min(W / rw, H / rh) * zoom;
    } else if (settings.fit === 2) {   // Stretch
      sx = (W / rw) * zoom;
      sy = (H / rh) * zoom;
    } else if (settings.fit === 3) {   // Original size
      sx = sy = zoom;
    } else {                           // Auto / fill screen
      sx = sy = Math.max(W / rw, H / rh) * zoom;
    }

    // Bounds after rotation + scale, used to clamp panning so the picture
    // can never be lost completely off-screen.
    const corners = [
      [-nw / 2, -nh / 2], [nw / 2, -nh / 2], [nw / 2, nh / 2], [-nw / 2, nh / 2]
    ].map(([x, y]) => [
      (x * Math.cos(rad) - y * Math.sin(rad)) * sx,
      (x * Math.sin(rad) + y * Math.cos(rad)) * sy
    ]);
    const minX = Math.min(...corners.map(c => c[0]));
    const maxX = Math.max(...corners.map(c => c[0]));
    const minY = Math.min(...corners.map(c => c[1]));
    const maxY = Math.max(...corners.map(c => c[1]));
    const contentW = maxX - minX, contentH = maxY - minY;
    const limitX = Math.abs(W - contentW) / 2;
    const limitY = Math.abs(H - contentH) / 2;
    const offX = Math.max(-limitX, Math.min(limitX, settings.panX / 100 * W));
    const offY = Math.max(-limitY, Math.min(limitY, settings.panY / 100 * H));

    ctx.save();
    ctx.translate(W / 2 + offX, H / 2 + offY);
    ctx.rotate(rad);
    ctx.scale(sx, sy);
    ctx.drawImage(media, -nw / 2, -nh / 2, nw, nh);
    ctx.restore();

    // A gentle vignette keeps the scene feeling like a wallpaper.
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35,
                                       W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) {
      if (IS_VIDEO && media && media.paused && ready) playVideo();
      if (IS_VIDEO || needsDraw) {
        draw();
        needsDraw = false;
      }
    }
    requestAnimationFrame(frame);
  }

  function apply(name, value) {
    if (name === 'fit') settings.fit = Math.max(0, Math.min(3, Number(value) || 0));
    else if (name === 'zoom') settings.zoom = Math.max(25, Math.min(400, Number(value) || 100));
    else if (name === 'panX') settings.panX = Math.max(-50, Math.min(50, Number(value) || 0));
    else if (name === 'panY') settings.panY = Math.max(-50, Math.min(50, Number(value) || 0));
    else if (name === 'rotate') settings.rotate = Math.max(0, Math.min(3, Number(value) || 0));
    else if (name === 'sound') {
      settings.sound = value === true || value === 'true' || value === 1 || value === '1';
      applyAudio();
    } else if (name === 'volume') {
      settings.volume = clampVolume(value);
      applyAudio();
    } else return;
    needsDraw = true;
  }

  window.livelyPropertyListener = (name, value) => apply(name, value);

  window.livelyWallpaperPlaybackChanged = data => {
    try {
      paused = !!(typeof data === 'string' ? JSON.parse(data) : data).IsPaused;
    } catch (e) { /* ignore */ }
    if (media && IS_VIDEO) {
      if (paused) media.pause();
      else playVideo();
    }
    last = performance.now();
    needsDraw = true;
  };

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (media && IS_VIDEO) {
      if (paused) media.pause();
      else playVideo();
    }
    last = performance.now();
  });

  canvas.addEventListener('pointerdown', event => {
    unlockSound();
    drag = { x: event.clientX, y: event.clientY, panX: settings.panX, panY: settings.panY };
    document.body.classList.add('dragging');
    canvas.setPointerCapture(event.pointerId);
  });
  window.addEventListener('keydown', unlockSound);
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    settings.panX = Math.max(-50, Math.min(50, drag.panX + (event.clientX - drag.x) / W * 100));
    settings.panY = Math.max(-50, Math.min(50, drag.panY + (event.clientY - drag.y) / H * 100));
    needsDraw = true;
  });
  const endDrag = () => { drag = null; document.body.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    settings.zoom = Math.max(100, Math.min(400, settings.zoom + (event.deltaY < 0 ? 10 : -10)));
    needsDraw = true;
  }, { passive: false });

  window.addEventListener('resize', resize);
  resize();
  loadMedia();
  requestAnimationFrame(frame);
})();
"""


def _wrapper_base_props() -> dict:
    return {
        "fit": {"text": "Choose a fit", "type": "dropdown", "value": 0,
                "items": ["Auto (fill screen)", "Fit whole picture", "Stretch", "Original size"]},
        "zoom": {"text": "Zoom %", "type": "slider", "value": 100,
                 "min": 25, "max": 400, "step": 5},
        "panX": {"text": "Pan left/right", "type": "slider", "value": 0,
                 "min": -50, "max": 50, "step": 1},
        "panY": {"text": "Pan up/down", "type": "slider", "value": 0,
                 "min": -50, "max": 50, "step": 1},
        "rotate": {"text": "Rotate", "type": "dropdown", "value": 0,
                   "items": ["0 degrees", "90 degrees", "180 degrees", "270 degrees"]},
    }


def _wrapper_props(*, video: bool = False) -> dict:
    props = _wrapper_base_props()
    if video:
        props["sound"] = {"text": "Play sound", "type": "checkbox", "value": False}
        props["volume"] = {"text": "Volume %", "type": "slider", "value": 60,
                           "min": 0, "max": 100, "step": 5}
    return props


def _wrapper_props_v1() -> dict:
    return _wrapper_base_props()


def _placeholder_png(title: str, width: int = 640, height: int = 360) -> bytes:
    """Tiny gradient PNG fallback that needs no third-party library."""
    def chunk(kind: bytes, payload: bytes) -> bytes:
        return (len(payload).to_bytes(4, "big") + kind + payload +
                zlib.crc32(kind + payload).to_bytes(4, "big"))

    rows = []
    for y in range(height):
        k = y / max(1, height - 1)
        r = int(6 + 26 * k)
        g = int(8 + 18 * k)
        b = int(22 + 46 * k)
        rows.append(b"\x00" + bytes((r, g, b)) * width)
    raw = b"".join(rows)
    return (b"\x89PNG\r\n\x1a\n" +
            chunk(b"IHDR", width.to_bytes(4, "big") + height.to_bytes(4, "big") +
                  bytes((8, 2, 0, 0, 0))) +
            chunk(b"IDAT", zlib.compress(raw, 9)) +
            chunk(b"IEND", b""))


def make_preview(source: Path, dest: Path, title: str) -> None:
    """Create a 640x360 preview. Uses Pillow/ffmpeg when available."""
    source = Path(source)
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    suffix = source.suffix.lower()
    if suffix in IMAGE_SUFFIXES:
        try:
            from PIL import Image, ImageOps
            with Image.open(source) as img:
                img.seek(0)
                frame = img.convert("RGB")
                ImageOps.fit(frame, (640, 360), method=Image.Resampling.LANCZOS).save(
                    dest, format="PNG", optimize=True)
            return
        except Exception:
            pass
    if suffix in VIDEO_SUFFIXES and shutil.which("ffmpeg"):
        for offset in ("00:00:02", "00:00:00.5", "00:00:00"):
            try:
                subprocess.run(
                    ["ffmpeg", "-y", "-loglevel", "error", "-ss", offset,
                     "-i", str(source), "-frames:v", "1",
                     "-vf", "scale=640:360:force_original_aspect_ratio=increase,crop=640:360",
                     str(dest)],
                    check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                if dest.is_file() and _is_png(dest.read_bytes()):
                    return
            except Exception:
                continue
    dest.write_bytes(_placeholder_png(title))


def probe_media(source: Path) -> dict | None:
    """Inspect a video with ffprobe. Returns None when ffprobe is unavailable."""
    source = Path(source)
    if not shutil.which("ffprobe"):
        return None
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries",
             "stream=codec_type,codec_name,width,height,channels:format=duration,size",
             "-of", "json", str(source)],
            capture_output=True, text=True, timeout=90)
        if result.returncode != 0:
            return None
        data = json.loads(result.stdout or "{}")
    except Exception:
        return None
    streams = data.get("streams") or []
    video = next((s for s in streams if s.get("codec_type") == "video"), {})
    audio = next((s for s in streams if s.get("codec_type") == "audio"), {})
    fmt = data.get("format") or {}
    try:
        duration = float(fmt.get("duration") or 0)
    except (TypeError, ValueError):
        duration = 0.0
    try:
        size = int(fmt.get("size") or 0)
    except (TypeError, ValueError):
        size = 0
    return {
        "width": int(video.get("width") or 0),
        "height": int(video.get("height") or 0),
        "video_codec": str(video.get("codec_name") or ""),
        "audio_codec": str(audio.get("codec_name") or ""),
        "has_audio": bool(audio),
        "channels": int(audio.get("channels") or 0),
        "duration": duration,
        "size": size,
    }


def audio_volumes(source: Path) -> tuple[float | None, float | None]:
    """Return (mean_dB, max_dB) for a video's audio track, or (None, None)."""
    if not shutil.which("ffmpeg"):
        return None, None
    try:
        result = subprocess.run(
            ["ffmpeg", "-hide_banner", "-nostats", "-i", str(source),
             "-af", "volumedetect", "-vn", "-f", "null", os.devnull],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=120)
    except Exception:
        return None, None
    text = (result.stderr or "") + (result.stdout or "")
    mean = re.search(r"mean_volume:\s*(-?[\d.]+)\s*dB", text)
    peak = re.search(r"max_volume:\s*(-?[\d.]+)\s*dB", text)
    return (float(mean.group(1)) if mean else None,
            float(peak.group(1)) if peak else None)


def media_has_audible_sound(source: Path) -> bool | None:
    """True when a video has an audio track with audible (not silent) sound.

    Returns None when ffprobe is not available to inspect the video.
    """
    info = probe_media(source)
    if info is None:
        return None
    if not info.get("has_audio"):
        return False
    mean, peak = audio_volumes(source)
    if mean is None and peak is None:
        return True  # audio stream exists but levels could not be measured
    level_peak = peak if peak is not None else mean
    level_mean = mean if mean is not None else peak
    return bool(level_peak > -45.0 and level_mean > -65.0)


def wrap_media(source: Path, dest: Path, *, title: str, author: str, desc: str,
               tags: list[str] | None = None, license: str = "CC0-1.0",
               contact: str = "https://github.com/Tone730/WickedWallpaper",
               preview_source: Path | None = None,
               extra_info: dict | None = None,
               has_audio: bool | None = None) -> Path:
    """Turn one picture/video into a complete Lively web wallpaper folder."""
    source = Path(source)
    dest = Path(dest)
    suffix = source.suffix.lower()
    if suffix not in IMAGE_SUFFIXES | VIDEO_SUFFIXES:
        raise ValueError(f"{source}: expected an image or video file")
    is_video = suffix in VIDEO_SUFFIXES
    dest.mkdir(parents=True, exist_ok=True)
    media_name = "media" + suffix
    shutil.copy2(source, dest / media_name)
    (dest / "index.html").write_text(
        WRAPPER_HTML.format(title=html.escape(title), media=media_name), encoding="utf-8")
    (dest / "app.js").write_text(WRAPPER_JS, encoding="utf-8")
    (dest / "LivelyProperties.json").write_text(
        json.dumps(_wrapper_props(video=is_video), indent=2) + "\n", encoding="utf-8")
    marker = {
        "Kind": "media",
        "Generator": WRAPPER_VERSION,
        "Media": media_name,
    }
    if is_video:
        if has_audio is None:
            has_audio = media_has_audible_sound(source)
        marker["Audio"] = bool(has_audio) if has_audio is not None else False
    info = {
        "AppVersion": "2.2.1.5",
        "Title": title,
        "Thumbnail": "preview.png",
        "Preview": "preview.png",
        "Desc": desc,
        "Author": author,
        "License": license,
        "Contact": contact,
        "Type": "web",
        "FileName": "index.html",
        "Arguments": None,
        "IsAbsolutePath": False,
        "Id": None,
        "Tags": (tags or ["community", "live" if is_video else "picture"]),
        "Version": 1,
        # Marker used by the auto-merge workflow to recognise media wrapped by
        # this trusted helper (as opposed to hand-written wallpaper code).
        "Community": marker,
    }
    if extra_info:
        # Optional attribution metadata (for example {"Source": {...}} from the
        # wallpaper scanner). Never allow it to replace trusted-wrapper fields.
        for key, value in extra_info.items():
            if not isinstance(key, str) or key in info:
                continue
            info[key] = value
    (dest / "LivelyInfo.json").write_text(
        json.dumps(info, indent=2) + "\n", encoding="utf-8")
    make_preview(preview_source or source, dest / "preview.png", title)
    return dest


def is_trusted_media_submission(folder: Path) -> bool:
    """True when *folder* is exactly what wrap_media() produces for a picture/video.

    The auto-merge workflow only fast-tracks folders that pass this check, so
    a contributor cannot sneak custom JavaScript into a "picture" submission.
    """
    folder = Path(folder)
    try:
        info = _read_json(folder / "LivelyInfo.json")
        props = _read_json(folder / "LivelyProperties.json")
    except Exception:
        return False
    if not isinstance(info, dict) or not isinstance(props, dict):
        return False
    marker = info.get("Community")
    if not isinstance(marker, dict):
        return False
    generator = marker.get("Generator")
    if marker.get("Kind") != "media" or generator not in (WRAPPER_VERSION, WRAPPER_VERSION_V1):
        return False
    media_name = marker.get("Media")
    if not isinstance(media_name, str):
        return False
    if not media_name.startswith("media"):
        return False
    if Path(media_name).suffix.lower() not in WRAPPER_MEDIA_SUFFIXES:
        return False
    if not (folder / media_name).is_file():
        return False
    allowed = {"index.html", "app.js", "LivelyInfo.json", "LivelyProperties.json",
               "preview.png", "preview.png.b64", media_name}
    names = {p.name for p in _files(folder)}
    if not names or not names <= allowed:
        return False
    if "index.html" not in names or "app.js" not in names:
        return False
    expected_html = WRAPPER_HTML.format(
        title=html.escape(str(info.get("Title") or "")), media=html.escape(media_name))
    actual_html = (folder / "index.html").read_text(encoding="utf-8", errors="replace")
    if actual_html.replace("\r\n", "\n") != expected_html.replace("\r\n", "\n"):
        return False
    is_video = Path(media_name).suffix.lower() in VIDEO_SUFFIXES
    if generator == WRAPPER_VERSION:
        expected_js = WRAPPER_JS
        expected_props = _wrapper_props(video=is_video)
    else:
        expected_js = WRAPPER_JS_V1
        expected_props = _wrapper_props_v1()
    actual_js = (folder / "app.js").read_text(encoding="utf-8", errors="replace")
    if actual_js.replace("\r\n", "\n") != expected_js.replace("\r\n", "\n"):
        return False
    if props != expected_props:
        return False
    preview = _preview_bytes(folder)
    if preview is None or not _is_png(preview) or len(preview) > 4 * 1024 * 1024:
        return False
    return True


def normalize_tags(value) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        parts = re.split(r"[,\s]+", value)
    else:
        parts = list(value)
    return [p.strip().lower() for p in parts if p and p.strip()][:12]


def community_entries(root: Path = COMMUNITY_DIR) -> list[dict]:
    """Read all community folders as plain dicts (no validation side effects)."""
    root = Path(root)
    entries = []
    if not root.is_dir():
        return entries
    for folder in sorted(p for p in root.iterdir()
                         if p.is_dir() and not p.name.startswith((".", "_"))):
        info_path = folder / "LivelyInfo.json"
        if not info_path.is_file():
            continue
        try:
            info = _read_json(info_path)
        except Exception:
            continue
        source = info.get("Source")
        if not isinstance(source, dict):
            source = {}
        else:
            source = {str(k): v for k, v in source.items()
                      if isinstance(v, (str, int, float))}
        marker = info.get("Community")
        if not isinstance(marker, dict):
            marker = {}
        media = str(marker.get("Media") or "")
        kind = "video" if Path(media).suffix.lower() in VIDEO_SUFFIXES else "image"
        has_audio = bool(marker.get("Audio")) if kind == "video" else False
        if kind == "video" and not has_audio:
            audio_value = source.get("Audio")
            has_audio = audio_value in (True, 1, "yes", "true", "True")
        entries.append({
            "slug": folder.name,
            "title": str(info.get("Title") or folder.name),
            "author": str(info.get("Author") or "Community"),
            "desc": str(info.get("Desc") or ""),
            "tags": [str(t) for t in info.get("Tags", []) if isinstance(t, str)][:12],
            "license": str(info.get("License") or ""),
            "source": source,
            "kind": kind,
            "media": media,
            "has_audio": has_audio,
            "folder": f"community-wallpapers/{folder.name}",
            "preview": f"previews/{folder.name}.png",
            "download": f"packs/{folder.name}.zip",
        })
    return entries


def escape(value) -> str:
    return html.escape(str(value), quote=True)

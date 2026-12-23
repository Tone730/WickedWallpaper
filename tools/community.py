#!/usr/bin/env python3
"""Community wallpaper tools for Wicked Wallpaper.

Everyone can add wallpapers under ``community-wallpapers/<slug>/``. This
script validates submissions, wraps plain pictures/videos into self-contained
Lively web wallpapers, builds the public gallery site, and is also used by the
GitHub Actions workflow that validates and auto-merges community pull
requests.

Examples
--------
    python tools/community.py validate
    python tools/community.py wrap my-picture.png --title "Night Sky" --author "Me"
    python tools/community.py submit my-picture.png --title "Night Sky" --author "Me"
    python tools/community.py submit my-wallpaper-folder/
    python tools/community.py build-site --out _site --markdown docs/COMMUNITY.md
    python tools/community.py check-pr --root pr/community-wallpapers --pr 12

Stdlib only. Exit code 1 on problems.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
ROOT = TOOLS_DIR.parent
sys.path.insert(0, str(TOOLS_DIR))

import community_lib as lib  # noqa: E402

DEFAULT_REPO = os.environ.get("GITHUB_REPOSITORY") or "Tone730/WickedWallpaper"
DEFAULT_BRANCH = "wicked-wallpaper"
DEFAULT_SITE_URL = "https://tone730.github.io/WickedWallpaper/"


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def _run(cmd: list[str], *, cwd: Path | None = None, check: bool = False):
    try:
        result = subprocess.run(
            cmd, cwd=str(cwd) if cwd else None, text=True, capture_output=True)
    except FileNotFoundError:
        return 127, "", f"{cmd[0]} not found"
    if check and result.returncode != 0:
        raise RuntimeError((result.stderr or result.stdout).strip() or f"{cmd[0]} failed")
    return result.returncode, (result.stdout or "").strip(), (result.stderr or "").strip()


def _prettify(text: str) -> str:
    value = re.sub(r"[-_]+", " ", text).strip()
    value = re.sub(r"\s+", " ", value)
    return value.title() if value else "Community Wallpaper"


def _git_config(key: str) -> str:
    code, out, _ = _run(["git", "config", "--get", key], cwd=ROOT)
    return out if code == 0 else ""


def _write_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _md_cell(value) -> str:
    return str(value).replace("|", "\\|").replace("\n", " ").strip()


# ---------------------------------------------------------------------------
# site generation
# ---------------------------------------------------------------------------

SITE_TEMPLATE = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Wicked Wallpaper - Community Gallery</title>
  <style>
    :root { color-scheme: dark; --bg: #05060c; --panel: #0e1326; --line: #1f2a4a;
      --text: #e8eeff; --muted: #93a0c4; --accent: #8b5cf6; --accent2: #22d3ee; }
    * { box-sizing: border-box; }
    body { margin: 0; background: radial-gradient(circle at top, #121a3a 0, var(--bg) 55%);
      color: var(--text); font: 15px/1.55 "Segoe UI", system-ui, sans-serif; min-height: 100vh; }
    a { color: var(--accent2); }
    header { max-width: 1180px; margin: 0 auto; padding: 44px 22px 18px; }
    h1 { margin: 0 0 6px; font-size: clamp(28px, 4vw, 44px); letter-spacing: .02em;
      background: linear-gradient(90deg, #a78bfa, #22d3ee); -webkit-background-clip: text;
      background-clip: text; color: transparent; }
    .sub { color: var(--muted); max-width: 760px; margin: 0 0 18px; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    input[type=search] { flex: 1 1 280px; max-width: 460px; padding: 11px 14px; border-radius: 12px;
      border: 1px solid var(--line); background: #0a0f20; color: var(--text); font: inherit; }
    input[type=search]:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    select { padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line);
      background: #0a0f20; color: var(--text); font: inherit; }
    select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    .count { color: var(--muted); font-size: 13px; }
    .btn { display: inline-block; padding: 9px 14px; border-radius: 10px; border: 1px solid var(--line);
      background: #101731; color: var(--text); text-decoration: none; font-size: 13px; cursor: pointer; }
    .btn.primary { background: linear-gradient(135deg, var(--accent), #4f46e5); border-color: transparent; }
    main { max-width: 1180px; margin: 0 auto; padding: 8px 22px 60px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 20px; }
    .card { background: linear-gradient(180deg, #101731, #0a0f20); border: 1px solid var(--line);
      border-radius: 18px; overflow: hidden; display: flex; flex-direction: column;
      box-shadow: 0 18px 40px rgba(0, 0, 0, .35); }
    .card.pick { outline: 3px solid var(--accent2); outline-offset: 3px; }
    .thumb { aspect-ratio: 16 / 9; background: #05060c; display: block; width: 100%; object-fit: cover; }
    .body { padding: 15px 16px 16px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
    .title { margin: 0; font-size: 18px; }
    .by { color: var(--muted); font-size: 12.5px; }
    .desc { color: #c6d1ee; font-size: 13.5px; margin: 0; flex: 1; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; }
    .tag { font-size: 11px; padding: 3px 8px; border-radius: 999px; background: #152046;
      border: 1px solid #24366e; color: #b9c8f5; cursor: pointer; }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; }
    .badge { font-size: 10.5px; letter-spacing: .05em; text-transform: uppercase; font-weight: 600;
      padding: 3px 8px; border-radius: 999px; border: 1px solid #24366e; background: #101731;
      color: #b9c8f5; }
    .badge.live { color: #7dd3fc; border-color: #1d4e6e; background: #0b2233; }
    .badge.sound { color: #86efac; border-color: #14532d; background: #052e16; }
    .badge.silent { color: #cbd5e1; border-color: #334155; background: #0f172a; }
    .actions { display: flex; gap: 8px; margin-top: 4px; }
    .empty { border: 1px dashed var(--line); border-radius: 18px; padding: 42px 24px;
      text-align: center; color: var(--muted); }
    footer { max-width: 1180px; margin: 0 auto; padding: 0 22px 50px; color: var(--muted); font-size: 13px; }
    footer code { color: #d6def7; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <header>
    <h1>Wicked Wallpaper - Community Gallery</h1>
    <p class="sub">Original wallpapers shared by the Wicked Wallpaper community, plus real
      public-domain artwork, CC0 photographs and public-domain live videos found by the
      wallpaper scanner. Download a <code>.zip</code> and add it in the app with
      <b>Add Wallpaper -&gt; Browse</b>, or pull a whole batch straight into your library with
      <code>python tools/get_wallpapers.py get --all --install</code>.
      Want yours here? Submit a picture, video or wallpaper folder - validated uploads merge automatically.</p>
    <div class="toolbar">
      <input id="search" type="search" placeholder="Search title, author, tag..." aria-label="Search community wallpapers">
      <select id="kind" aria-label="Filter by type">__KIND_OPTIONS__</select>
      <select id="source" aria-label="Filter by source">__SOURCE_OPTIONS__</select>
      <button id="random" type="button" class="btn">Random wallpaper</button>
      <span class="count" id="count">__COUNT__ wallpaper(s)</span>
      <a class="btn" href="__REPO_URL__">GitHub repository</a>
    </div>
  </header>
  <main>
    <div class="grid" id="grid">
__CARDS__
    </div>
  </main>
  <footer>
    <p>Add yours: run <code>python tools/community.py submit my-picture.png --title "My Scene" --author "Me"</code>
      or open a pull request adding a folder to <code>community-wallpapers/</code>.
      Pictures and videos are wrapped by the trusted helper and auto-merged after checks pass.
      See <a href="__REPO_URL__/blob/__BRANCH__/docs/ADD_ANIME_WALLPAPERS.md">docs/ADD_ANIME_WALLPAPERS.md</a>.</p>
    <p>All wallpapers are provided by their authors under the license shown on each card. Only upload work you own or have permission to share.</p>
  </footer>
  <script>
  (() => {
    const input = document.getElementById('search');
    const source = document.getElementById('source');
    const kind = document.getElementById('kind');
    const random = document.getElementById('random');
    const cards = Array.from(document.querySelectorAll('.card'));
    const count = document.getElementById('count');
    function visibleCards() {
      return cards.filter(card => !card.classList.contains('hidden'));
    }
    function apply() {
      const q = (input.value || '').trim().toLowerCase();
      const provider = source ? source.value : '';
      const kindValue = kind ? kind.value : '';
      let shown = 0;
      for (const card of cards) {
        const match = (!q || card.dataset.search.includes(q)) &&
          (!provider || card.dataset.provider === provider) &&
          (!kindValue || card.dataset.kind === kindValue);
        card.classList.toggle('hidden', !match);
        if (match) shown++;
      }
      count.textContent = shown + ' wallpaper' + (shown === 1 ? '' : 's') +
        (shown === cards.length ? '' : ' (of ' + cards.length + ')');
    }
    input.addEventListener('input', apply);
    if (source) source.addEventListener('change', apply);
    if (kind) kind.addEventListener('change', apply);
    document.querySelectorAll('.tag').forEach(tag => {
      tag.addEventListener('click', () => {
        if (source) source.value = '';
        if (kind) kind.value = '';
        input.value = tag.dataset.tag || tag.textContent;
        apply();
      });
    });
    if (random) random.addEventListener('click', () => {
      const shown = visibleCards();
      if (!shown.length) return;
      cards.forEach(card => card.classList.remove('pick'));
      const pick = shown[Math.floor(Math.random() * shown.length)];
      pick.classList.add('pick');
      pick.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  })();
  </script>
</body>
</html>
"""

EMPTY_CARDS = """      <div class="empty">No community wallpapers yet. Be the first - see docs/ADD_ANIME_WALLPAPERS.md!</div>"""


def _card_html(entry: dict, repo: str, branch: str) -> str:
    e = lib.escape
    tags = "".join(
        f'<button type="button" class="tag" data-tag="{e(tag)}">{e(tag)}</button>'
        for tag in entry["tags"])
    src = entry.get("source") or {}
    provider = str(src.get("Provider") or "")
    origin = str(src.get("Url") or "")
    date = str(src.get("Date") or "")
    artist = str(src.get("Artist") or "")
    search = " ".join([entry["title"], entry["author"], entry["desc"],
                       provider, artist, date,
                       " ".join(entry["tags"]), entry["slug"]]).lower()
    source_url = f"https://github.com/{repo}/tree/{branch}/community-wallpapers/{entry['slug']}"
    by_extra = f" &middot; {e(provider)}" if provider else ""
    origin_link = ""
    if origin.startswith("https://"):
        origin_link = (f'\n            <a class="btn" href="{e(origin)}" '
                       f'rel="noopener noreferrer">Original artwork</a>')
    is_video = entry.get("kind") == "video"
    has_audio = bool(entry.get("has_audio"))
    kind_key = ("video-sound" if has_audio else "video") if is_video else "picture"
    badges = ""
    if is_video:
        badges = '<div class="badges"><span class="badge live">Live video</span>'
        badges += ('<span class="badge sound">With sound</span>'
                   if has_audio else '<span class="badge silent">Silent</span>')
        badges += "</div>"
    return f"""      <article class="card" data-search="{e(search)}" data-provider="{e(provider)}" data-kind="{kind_key}">
        <img class="thumb" src="previews/{e(entry['slug'])}.png" alt="Preview of {e(entry['title'])}" loading="lazy">
        <div class="body">
          {badges}
          <h2 class="title">{e(entry['title'])}</h2>
          <div class="by">by {e(entry['author'])} &middot; {e(entry['license'] or 'See source')}{by_extra}</div>
          <p class="desc">{e(entry['desc'])}</p>
          <div class="tags">{tags}</div>
          <div class="actions">
            <a class="btn primary" href="packs/{e(entry['slug'])}.zip" download>Download .zip</a>
            <a class="btn" href="{e(source_url)}">Source</a>{origin_link}
          </div>
        </div>
      </article>"""


def build_site(root: Path, out: Path, *, repo: str = DEFAULT_REPO,
               branch: str = DEFAULT_BRANCH, markdown: Path | None = None) -> dict:
    """Build the static community gallery into *out*. Returns a summary dict."""
    root = Path(root)
    out = Path(out)
    if out.exists():
        shutil.rmtree(out)
    (out / "previews").mkdir(parents=True)
    (out / "packs").mkdir(parents=True)

    entries = []
    skipped = {}
    for entry in lib.community_entries(root):
        folder = root / entry["slug"]
        problems = lib.validate_folder(folder)
        if problems:
            skipped[entry["slug"]] = problems
            continue
        try:
            preview = lib.preview_bytes(folder)
        except Exception as exc:  # pragma: no cover - validated above
            skipped[entry["slug"]] = [str(exc)]
            continue
        (out / "previews" / f"{entry['slug']}.png").write_bytes(preview)
        lib.build_zip(folder, out / "packs" / f"{entry['slug']}.zip")
        entries.append(entry)

    cards = "\n".join(_card_html(e, repo, branch) for e in entries) or EMPTY_CARDS
    providers = sorted({str((e.get("source") or {}).get("Provider") or "") for e in entries} - {""})
    options = '<option value="">All sources</option>' + "".join(
        f'<option value="{lib.escape(p)}">{lib.escape(p)}</option>' for p in providers)
    kind_options = ('<option value="">All wallpapers</option>'
                    '<option value="picture">Pictures</option>'
                    '<option value="video">Live video</option>'
                    '<option value="video-sound">Live video with sound</option>')
    repo_url = f"https://github.com/{repo}"
    html_text = (SITE_TEMPLATE
                 .replace("__CARDS__", cards)
                 .replace("__KIND_OPTIONS__", kind_options)
                 .replace("__SOURCE_OPTIONS__", options)
                 .replace("__COUNT__", f"{len(entries)} wallpaper" + ("" if len(entries) == 1 else "s"))
                 .replace("__REPO_URL__", repo_url)
                 .replace("__BRANCH__", branch))
    (out / "index.html").write_text(html_text, encoding="utf-8")
    _write_json(out / "gallery.json", {
        "count": len(entries),
        "repo": repo,
        "branch": branch,
        "entries": entries,
    })

    if markdown is not None:
        lines = [
            "# Community Wallpapers",
            "",
            "Auto-generated by `tools/community.py build-site`. Do not edit by hand;",
            "the community workflow refreshes this file after each accepted submission.",
            "",
            f"Public gallery: {DEFAULT_SITE_URL}",
            "",
        ]
        if entries:
            has_source = any(e.get("source", {}).get("Provider") or e.get("source", {}).get("Url")
                             for e in entries)
            if has_source:
                lines += [
                    f"{len(entries)} community wallpaper(s):",
                    "",
                    "| Wallpaper | Type | Author | License | Tags | Original source | Folder | Download |",
                    "| --- | --- | --- | --- | --- | --- | --- | --- |",
                ]
            else:
                lines += [
                    f"{len(entries)} community wallpaper(s):",
                    "",
                    "| Wallpaper | Type | Author | License | Tags | Folder | Download |",
                    "| --- | --- | --- | --- | --- | --- | --- |",
                ]
            for e in entries:
                slug = e["slug"]
                dl = f"{DEFAULT_SITE_URL}packs/{slug}.zip"
                if e.get("kind") == "video":
                    kind_cell = "Live video, sound" if e.get("has_audio") else "Live video, silent"
                else:
                    kind_cell = "Picture"
                if has_source:
                    src = e.get("source") or {}
                    origin = src.get("Url") or ""
                    provider = src.get("Provider") or ""
                    if origin:
                        origin_cell = f"[{_md_cell(provider or 'Original')}]({origin})"
                    else:
                        origin_cell = _md_cell(provider or "-")
                    lines.append(
                        f"| {_md_cell(e['title'])} | {kind_cell} | {_md_cell(e['author'])} | "
                        f"{_md_cell(e['license'])} | {_md_cell(', '.join(e['tags']))} | "
                        f"{origin_cell} | `community-wallpapers/{slug}` | [zip]({dl}) |")
                else:
                    lines.append(
                        f"| {_md_cell(e['title'])} | {kind_cell} | {_md_cell(e['author'])} | "
                        f"{_md_cell(e['license'])} | {_md_cell(', '.join(e['tags']))} | "
                        f"`community-wallpapers/{slug}` | [zip]({dl}) |")
        else:
            lines.append("No community wallpapers have been submitted yet.")
            lines.append("")
            lines.append("Want yours here? See `docs/ADD_ANIME_WALLPAPERS.md`.")
        lines += [
            "",
            "Want yours here? See `docs/ADD_ANIME_WALLPAPERS.md`.",
            "Pictures and videos submitted with `python tools/community.py submit` are",
            "wrapped by the trusted wrapper and auto-merged once checks pass; custom",
            "code wallpapers wait for a maintainer review.",
            "",
        ]
        markdown = Path(markdown)
        markdown.parent.mkdir(parents=True, exist_ok=True)
        markdown.write_text("\n".join(lines), encoding="utf-8")

    return {"entries": entries, "skipped": skipped, "out": str(out)}


# ---------------------------------------------------------------------------
# commands
# ---------------------------------------------------------------------------

def cmd_validate(args) -> int:
    result = lib.validate_root(Path(args.root), only=args.only)
    if result["problems"]:
        print(f"FAILED: {len(result['problems'])} problem(s):")
        for problem in result["problems"]:
            print(f"  - {problem}")
        return 1
    print(f"OK: {len(result['folders'])} community wallpaper(s) valid"
          + (f": {', '.join(result['folders'])}" if result["folders"] else ""))
    return 0


def cmd_wrap(args) -> int:
    source = Path(args.source)
    if not source.is_file():
        print(f"ERROR: {source}: file not found")
        return 1
    title = args.title or _prettify(source.stem)
    author = args.author or _git_config("user.name") or "Community"
    desc = args.desc or f"Community wallpaper shared by {author}."
    slug = args.slug or lib.slugify(title)
    dest = Path(args.out or lib.COMMUNITY_DIR) / slug
    if dest.exists() and not args.replace:
        print(f"ERROR: {dest} already exists (use --replace to overwrite)")
        return 1
    if dest.exists():
        shutil.rmtree(dest)
    try:
        lib.wrap_media(source, dest, title=title, author=author, desc=desc,
                       tags=lib.normalize_tags(args.tags) or ["community"],
                       license=args.license or "CC0-1.0",
                       contact=args.contact or f"https://github.com/{DEFAULT_REPO}")
    except Exception as exc:
        print(f"ERROR: {exc}")
        return 1
    problems = lib.validate_folder(dest)
    if problems:
        print("FAILED:")
        for problem in problems:
            print(f"  - {problem}")
        return 1
    print(f"Wrapped {source.name} -> {dest}")
    print("Next: run `python tools/community.py submit` on it, or commit and open a PR.")
    return 0


def _find_wallpaper_folder(extracted: Path) -> Path | None:
    if (extracted / "LivelyInfo.json").is_file():
        return extracted
    candidates = [p.parent for p in extracted.rglob("LivelyInfo.json")]
    for folder in candidates:
        if (folder / "index.html").is_file():
            return folder
    for p in extracted.rglob("index.html"):
        return p.parent
    return None


def _apply_overrides(folder: Path, args, title_default: str) -> None:
    info_path = folder / "LivelyInfo.json"
    try:
        info = json.loads(info_path.read_text(encoding="utf-8-sig"))
    except Exception:
        info = {}
    if not isinstance(info, dict):
        info = {}
    if not info.get("Title"):
        info["Title"] = args.title or title_default
    if not info.get("Author"):
        info["Author"] = args.author or _git_config("user.name") or "Community"
    if not info.get("Desc"):
        info["Desc"] = args.desc or f"Community wallpaper shared by {info['Author']}."
    if not info.get("License"):
        info["License"] = args.license or "CC0-1.0"
    if not info.get("Type"):
        info["Type"] = "web"
    if not info.get("FileName"):
        info["FileName"] = "index.html"
    if args.title:
        info["Title"] = args.title
    if args.author:
        info["Author"] = args.author
    if args.desc:
        info["Desc"] = args.desc
    if args.license:
        info["License"] = args.license
    if args.tags is not None:
        info["Tags"] = lib.normalize_tags(args.tags)[:12]
    if not info.get("Tags"):
        info["Tags"] = ["community"]
    if not info.get("Thumbnail"):
        info["Thumbnail"] = "preview.png"
    if not info.get("Preview"):
        info["Preview"] = "preview.png"
    _write_json(info_path, info)


def _prepare_submission(src: Path, args, staging: Path) -> tuple[Path, bool]:
    """Copy/wrap *src* into staging/<slug>. Returns (folder, should_move_files)."""
    title_default = _prettify(src.stem if src.is_file() else src.name)
    title = args.title or _prettify(src.stem) if src.is_file() else (args.title or "")
    if src.is_dir():
        if not (src / "LivelyInfo.json").is_file() and not (src / "index.html").is_file():
            raise ValueError(f"{src}: not a wallpaper folder (no LivelyInfo.json or index.html)")
        if args.title:
            title = args.title
        else:
            try:
                title = json.loads((src / "LivelyInfo.json").read_text(encoding="utf-8-sig")).get("Title") or title_default
            except Exception:
                title = title_default
    folder_name = args.slug or lib.slugify(title or title_default)
    dest = staging / folder_name

    if src.is_file() and src.suffix.lower() in lib.IMAGE_SUFFIXES | lib.VIDEO_SUFFIXES:
        author = args.author or _git_config("user.name") or "Community"
        desc = args.desc or f"Community wallpaper shared by {author}."
        lib.wrap_media(src, dest, title=title or title_default, author=author, desc=desc,
                       tags=lib.normalize_tags(args.tags) or ["community"],
                       license=args.license or "CC0-1.0",
                       contact=args.contact or f"https://github.com/{DEFAULT_REPO}",
                       preview_source=src)
        return dest, True

    if src.is_file() and src.suffix.lower() == ".zip":
        extracted = staging / "_extracted"
        lib.extract_zip_safely(src, extracted)
        found = _find_wallpaper_folder(extracted)
        if found is None:
            raise ValueError(f"{src}: zip does not contain a wallpaper folder")
        lib.copy_wallpaper(found, dest)
    elif src.is_dir():
        lib.copy_wallpaper(src, dest)
    else:
        raise ValueError(f"{src}: expected a picture, video, .zip or wallpaper folder")

    if not dest.is_dir():
        raise ValueError(f"{src}: no wallpaper files found")
    # The wallpaper must have a shell/index.html and app.js; autogenerate a
    # friendly preview if one was not supplied.
    if not (dest / "index.html").is_file():
        raise ValueError(f"{src}: missing index.html")
    if not (dest / "preview.png").is_file() and not (dest / "preview.png.b64").is_file():
        (dest / "preview.png").write_bytes(lib._placeholder_png(title or title_default))
    _apply_overrides(dest, args, title or title_default)
    return dest, False


def cmd_submit(args) -> int:
    src = Path(args.path).expanduser()
    if not src.exists():
        print(f"ERROR: {src}: not found")
        return 1
    staging = Path(tempfile.mkdtemp(prefix="wicked-community-"))
    try:
        try:
            staged, is_wrapped = _prepare_submission(src, args, staging)
        except Exception as exc:
            print(f"ERROR: {exc}")
            return 1
        slug = staged.name
        root = Path(args.root)
        root.mkdir(parents=True, exist_ok=True)
        dest = root / slug
        if dest.exists() and not args.replace:
            print(f"ERROR: community-wallpapers/{slug} already exists "
                  "(pick another --title/--slug or pass --replace)")
            return 1
        problems = lib.validate_folder(staged)
        if problems:
            print("FAILED: submission is not valid:")
            for problem in problems:
                print(f"  - {problem}")
            return 1
        if dest.exists():
            shutil.rmtree(dest)
        lib.copy_wallpaper(staged, dest)
        media = lib.is_trusted_media_submission(dest)
        title = lib.read_info(dest).get("Title", slug)
        print(f"Added community wallpaper '{title}' -> {dest}")
        print("Auto-merge eligible (trusted media wrapper): " + ("yes" if media else "no (custom code needs review)"))

        # Build the gallery locally if this is the real community folder.
        if root.resolve() == lib.COMMUNITY_DIR.resolve() and not args.no_site:
            site_out = Path(args.out) if args.out else ROOT / "_site"
            summary = build_site(root, site_out, repo=args.repo, branch=args.branch,
                                 markdown=Path(args.markdown) if args.markdown else None)
            print(f"Built local gallery preview: {site_out / 'index.html'}"
                  f" ({len(summary['entries'])} entry/entries)")

        if args.no_push or args.no_git:
            print("Skipped git/PR steps (--no-push). Folder is ready to commit.")
            return 0

        if not (ROOT / ".git").exists():
            print("Not a git checkout; folder is ready to commit and open a PR manually.")
            return 0

        branch = args.branch_name or f"community/{slug}"
        commit_msg = f"Add community wallpaper: {title}"
        body = (
            f"Adds community wallpaper **{title}** (`community-wallpapers/{slug}`).\n\n"
            f"- Auto-merge eligible: {'yes (trusted picture/video wrapper)' if media else 'no (custom code needs maintainer review)'}\n"
            "- Validated with `python tools/community.py validate`.\n\n"
            "Submitted with `tools/community.py submit`."
        )
        rel_folder = f"community-wallpapers/{slug}"
        if root.resolve() != lib.COMMUNITY_DIR.resolve():
            try:
                rel_folder = str(dest.resolve().relative_to(ROOT.resolve())).replace("\\", "/")
            except ValueError:
                rel_folder = str(dest)
        steps = [
            ["git", "checkout", "-B", branch],
            ["git", "add", "--", rel_folder],
            ["git", "commit", "-m", commit_msg],
        ]
        for cmd in steps:
            code, out, err = _run(cmd, cwd=ROOT)
            if code != 0:
                print(f"Git step failed: {' '.join(cmd)}")
                print(err or out)
                print("The wallpaper folder is saved; commit and open a PR manually.")
                return 1
        code, out, err = _run(["git", "push", "-u", "origin", branch], cwd=ROOT)
        if code != 0:
            print("Push failed (do you have write access? fork the repo and push there):")
            print(err or out)
            return 1
        print(f"Pushed branch {branch}.")
        gh_code, _, _ = _run(["gh", "--version"], cwd=ROOT)
        if gh_code == 0:
            code, out, err = _run([
                "gh", "pr", "create", "--repo", args.repo, "--base", args.branch,
                "--head", branch, "--title", commit_msg, "--body", body,
            ], cwd=ROOT)
            if code == 0:
                print(f"Opened pull request: {out}")
                print("The GitHub workflow will validate it and auto-merge trusted media uploads.")
                return 0
            print("Could not create PR with gh:", err or out)
        print(f"Open a pull request: https://github.com/{args.repo}/compare/{args.branch}...{branch}?expand=1")
        return 0
    finally:
        shutil.rmtree(staging, ignore_errors=True)


def cmd_build_site(args) -> int:
    root = Path(args.root)
    summary = build_site(root, Path(args.out), repo=args.repo, branch=args.branch,
                         markdown=Path(args.markdown) if args.markdown else None)
    for slug, problems in summary["skipped"].items():
        print(f"WARNING: skipped invalid folder {slug}:")
        for problem in problems:
            print(f"  - {problem}")
    print(f"Built community gallery at {summary['out']} with {len(summary['entries'])} wallpaper(s)")
    if args.markdown:
        print(f"Wrote {args.markdown}")
    if summary["skipped"] and args.strict:
        return 1
    return 0


def _gh_pr_files(repo: str, pr: int) -> tuple[list[tuple[str, str]], str]:
    code, out, err = _run([
        "gh", "api", "--paginate", f"repos/{repo}/pulls/{pr}/files",
        "--jq", '.[] | .status + "\\t" + .filename',
    ])
    if code != 0:
        raise RuntimeError(f"gh api failed: {err or out}")
    files = []
    for line in out.splitlines():
        if not line.strip():
            continue
        parts = line.split("\t", 1)
        if len(parts) != 2:
            raise RuntimeError(f"unexpected gh api output: {line!r}")
        files.append((parts[0].strip(), parts[1].strip()))
    return files, out


def cmd_check_pr(args) -> int:
    """Validate a pull request that only touches community-wallpapers/<slug>/.

    Used by the auto-merge workflow. It reads the PR file list through the
    GitHub API, treats the checked-out PR files as data only, and never runs
    contributor-supplied scripts.
    """
    root = Path(args.root)
    base_root = Path(args.base_root) if args.base_root else None
    report_lines: list[str] = []
    problems: list[str] = []
    slugs: list[str] = []
    statuses: dict[str, str] = {}
    mode = "invalid"

    try:
        files, _ = _gh_pr_files(args.repo, args.pr)
    except Exception as exc:
        problems.append(f"could not read pull request files: {exc}")
        files = []

    if not files:
        problems.append("pull request changes no files")
    for status, filename in files:
        if status not in ("added", "modified"):
            problems.append(f"{filename}: {status} files are not accepted "
                            "(upload a new wallpaper instead of deleting/renaming)")
            continue
        parts = filename.split("/")
        if len(parts) != 3 or parts[0] != "community-wallpapers":
            problems.append(f"{filename}: changes must stay inside "
                            "community-wallpapers/<slug>/<file>")
            continue
        slug, name = parts[1], parts[2]
        if not lib.SLUG_RE.match(slug):
            problems.append(f"{filename}: folder name must be lowercase letters, "
                            "numbers and hyphens (2-49 chars)")
            continue
        if slug not in slugs:
            slugs.append(slug)
        statuses[slug] = "updated" if status == "modified" else statuses.get(slug, "added")

    if not problems and not slugs:
        problems.append("no wallpaper folders found in the pull request")

    changed_existing = []
    for slug in slugs:
        folder = root / slug
        if not folder.is_dir():
            problems.append(f"community-wallpapers/{slug}: folder not found in the pull request")
            continue
        problems.extend(lib.validate_folder(folder))
        if base_root is not None and (base_root / slug).is_dir():
            changed_existing.append(slug)

    if problems:
        mode = "invalid"
        report_lines = [
            "### Community wallpaper check failed",
            "",
            "This pull request cannot be merged yet:",
            "",
        ] + [f"- {p}" for p in problems] + [
            "",
            "Fix the items above and push again, or see "
            "`docs/ADD_ANIME_WALLPAPERS.md` for the expected format.",
        ]
    else:
        trusted = all(lib.is_trusted_media_submission(root / slug) for slug in slugs)
        if trusted and not changed_existing:
            mode = "media"
            report_lines = [
                "### Community wallpaper check passed - auto-merging",
                "",
                "Validated wallpaper folder(s): " + ", ".join(f"`{s}`" for s in slugs),
                "",
                "Trusted picture/video wrapper verified; merging automatically and "
                "republishing the community gallery.",
            ]
        else:
            mode = "review"
            reasons = []
            if not trusted:
                reasons.append("it contains custom wallpaper code (HTML/JS) or files "
                               "not produced by the trusted media wrapper")
            if changed_existing:
                reasons.append("it modifies existing wallpaper folder(s): "
                               + ", ".join(f"`{s}`" for s in changed_existing))
            report_lines = [
                "### Community wallpaper check passed - manual review needed",
                "",
                "Validated wallpaper folder(s): " + ", ".join(f"`{s}`" for s in slugs),
                "",
                "Not auto-merged because " + "; ".join(reasons) + ".",
                "Pictures and videos uploaded with `python tools/community.py submit` "
                "are auto-merged after this check; custom code needs a maintainer review.",
            ]
        report_lines += ["", f"Changed folder(s): {', '.join(slugs)}"]

    report = "\n".join(report_lines) + "\n"
    print(report, end="")
    if args.report:
        Path(args.report).parent.mkdir(parents=True, exist_ok=True)
        Path(args.report).write_text(report, encoding="utf-8")
    gh_output = os.environ.get("GITHUB_OUTPUT")
    if gh_output:
        try:
            with open(gh_output, "a", encoding="utf-8") as fh:
                fh.write(f"mode={mode}\n")
                fh.write(f"slugs={','.join(slugs)}\n")
        except OSError:
            pass
    return 0 if mode in ("media", "review") else 1


def cmd_list(args) -> int:
    result = lib.validate_root(Path(args.root))
    folders = result["folders"]
    if not folders:
        print("No community wallpapers yet.")
        return 0
    for entry in lib.community_entries(Path(args.root)):
        print(f"- {entry['title']} ({entry['slug']}) by {entry['author']} "
              f"[{entry['license']}] {'valid' if not lib.validate_folder(Path(args.root)/entry['slug']) else 'INVALID'}")
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate, wrap, submit and publish Wicked community wallpapers.",
        formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("validate", help="validate community-wallpapers/ folders")
    p.add_argument("--root", default=str(lib.COMMUNITY_DIR))
    p.add_argument("--only", nargs="*", default=None)
    p.set_defaults(func=cmd_validate)

    p = sub.add_parser("wrap", help="wrap a picture or video into a wallpaper folder")
    p.add_argument("source")
    p.add_argument("--title")
    p.add_argument("--author")
    p.add_argument("--desc")
    p.add_argument("--tags", nargs="*")
    p.add_argument("--slug")
    p.add_argument("--license", default=None)
    p.add_argument("--contact", default=None)
    p.add_argument("--out", default=None, help="parent folder (default: community-wallpapers/)")
    p.add_argument("--replace", action="store_true")
    p.set_defaults(func=cmd_wrap)

    p = sub.add_parser("submit", help="add a picture/video/zip/folder and open a PR")
    p.add_argument("path", help="picture, video, .zip or wallpaper folder")
    p.add_argument("--title")
    p.add_argument("--author")
    p.add_argument("--desc")
    p.add_argument("--tags", nargs="*", default=None)
    p.add_argument("--slug")
    p.add_argument("--license", default=None)
    p.add_argument("--contact", default=None)
    p.add_argument("--root", default=str(lib.COMMUNITY_DIR))
    p.add_argument("--replace", action="store_true")
    p.add_argument("--repo", default=DEFAULT_REPO)
    p.add_argument("--branch", default=DEFAULT_BRANCH)
    p.add_argument("--branch-name", default=None,
                   help="git branch to create/push (default: community/<slug>)")
    p.add_argument("--markdown", default=None,
                   help="also refresh this markdown file from local build")
    p.add_argument("--out", default=None, help="also build the gallery site here")
    p.add_argument("--no-site", action="store_true")
    p.add_argument("--no-git", action="store_true")
    p.add_argument("--no-push", action="store_true")
    p.set_defaults(func=cmd_submit)

    p = sub.add_parser("build-site", help="build the public community gallery site")
    p.add_argument("--root", default=str(lib.COMMUNITY_DIR))
    p.add_argument("--out", default=str(ROOT / "_site"))
    p.add_argument("--markdown", default=None)
    p.add_argument("--repo", default=DEFAULT_REPO)
    p.add_argument("--branch", default=DEFAULT_BRANCH)
    p.add_argument("--strict", action="store_true", help="fail if any folder is invalid")
    p.set_defaults(func=cmd_build_site)

    p = sub.add_parser("check-pr", help="validate a pull request (used by CI)")
    p.add_argument("--root", required=True, help="checked-out PR community-wallpapers/")
    p.add_argument("--base-root", default=None, help="base branch community-wallpapers/")
    p.add_argument("--pr", type=int, required=True)
    p.add_argument("--repo", default=DEFAULT_REPO)
    p.add_argument("--report", default=None, help="write a markdown report here")
    p.set_defaults(func=cmd_check_pr)

    p = sub.add_parser("list", help="list community wallpapers")
    p.add_argument("--root", default=str(lib.COMMUNITY_DIR))
    p.set_defaults(func=cmd_list)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())

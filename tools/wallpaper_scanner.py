#!/usr/bin/env python3
"""Find and add real public-domain wallpapers from open museum APIs.

This is the "wallpaper scanner" for Wicked Wallpaper. It searches open-access
collections for genuine artwork (classic Japanese woodblock prints, public
domain paintings and CC0 photographs), checks the license and resolution,
downloads the picture, wraps it in the trusted Lively wallpaper wrapper and
adds it to ``community-wallpapers/<slug>/`` so the whole community can see
and download it from the public gallery.

Supported sources (all free, no API key needed):

* ``artic``     - Art Institute of Chicago (public-domain CC0 artwork)
* ``openverse`` - Openverse CC0 / Public Domain Mark images
* ``commons``   - Wikimedia Commons (Public domain / CC0 files only)

Examples
--------
    python tools/wallpaper_scanner.py sources
    python tools/wallpaper_scanner.py scan --source artic --query Hiroshige
    python tools/wallpaper_scanner.py add --source artic --query Hiroshige --count 3
    python tools/wallpaper_scanner.py auto --count 3
    python tools/wallpaper_scanner.py auto --source all --count 4 --dry-run

The first ``auto`` run adds curated highlights; later runs keep discovering
new artwork because everything ever added (or rejected) is remembered in
``community-wallpapers/scanner-state.json``. The scheduled GitHub Action
``.github/workflows/scanner.yml`` runs ``auto`` automatically.

Stdlib only (Pillow is used when available to verify images and build real
previews; it is installed in the scanner workflow).
"""
from __future__ import annotations

import argparse
import hashlib
import html
import io
import json
import os
import re
import shutil
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
ROOT = TOOLS_DIR.parent
sys.path.insert(0, str(TOOLS_DIR))

import community  # noqa: E402
import community_lib as lib  # noqa: E402

REPO_URL = "https://github.com/Tone730/WickedWallpaper"
USER_AGENT = f"WickedWallpaperScanner/1.0 (+{REPO_URL})"
AIC_HEADERS = {"User-Agent": USER_AGENT, "AIC-User-Agent": USER_AGENT}

ARTIC_SEARCH = "https://api.artic.edu/api/v1/artworks/search"
ARTIC_ARTWORK = "https://api.artic.edu/api/v1/artworks/{id}"
ARTIC_IIIF = "https://www.artic.edu/iiif/2/{image_id}"
ARTIC_FIELDS = (
    "id,title,image_id,artist_display,date_display,place_of_origin,"
    "is_public_domain,thumbnail,artwork_type_title,classification_titles,"
    "subject_titles,short_description,medium_display"
)
OPENVERSE_SEARCH = "https://api.openverse.org/v1/images/"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"

MAX_DOWNLOAD_BYTES = lib.MAX_MEDIA_BYTES
DEFAULT_MIN_WIDTH = 1600
DEFAULT_MIN_ASPECT = 1.22
MAX_ASPECT = 3.6
MAX_IMAGE_WIDTH = 3000

# ---------------------------------------------------------------------------
# Curated search profiles. Each run takes the best unseen artwork from these
# (round-robin) so the gallery grows with a varied, high quality mix.
# ---------------------------------------------------------------------------

ARTIC_PROFILES = [
    {"name": "artic-hiroshige", "source": "artic", "query": "Hiroshige",
     "place": "Japan", "types": ["Print"]},
    {"name": "artic-hokusai", "source": "artic", "query": "Hokusai",
     "place": "Japan", "types": ["Print"]},
    {"name": "artic-woodblock-landscape", "source": "artic",
     "query": "Japanese woodblock print landscape", "place": "Japan", "types": ["Print"]},
    {"name": "artic-ukiyoe-landscape", "source": "artic",
     "query": "ukiyo-e landscape", "place": "Japan", "types": ["Print"]},
    {"name": "artic-japan-snow", "source": "artic", "query": "Japan snow",
     "place": "Japan", "types": ["Print"]},
    {"name": "artic-japan-moon", "source": "artic", "query": "Japan moon",
     "place": "Japan", "types": ["Print"]},
]

OPENVERSE_PROFILES = [
    {"name": "openverse-japan-night", "source": "openverse", "query": "japan night street"},
    {"name": "openverse-japan-temple", "source": "openverse", "query": "japan temple"},
    {"name": "openverse-mount-fuji", "source": "openverse", "query": "mount fuji"},
    {"name": "openverse-japan-snow", "source": "openverse", "query": "japan snow"},
    {"name": "openverse-japan-garden", "source": "openverse", "query": "japanese garden"},
]

COMMONS_PROFILES = [
    {"name": "commons-mount-fuji", "source": "commons",
     "query": "Mount Fuji landscape filetype:bitmap"},
    {"name": "commons-kyoto-night", "source": "commons",
     "query": "Kyoto temple night filetype:bitmap"},
    {"name": "commons-japan-snow", "source": "commons",
     "query": "Japan snow village filetype:bitmap"},
    {"name": "commons-ukiyoe", "source": "commons",
     "query": "ukiyo-e landscape filetype:bitmap"},
]

SOURCE_PROFILES = {
    "artic": ARTIC_PROFILES,
    "openverse": OPENVERSE_PROFILES,
    "commons": COMMONS_PROFILES,
}

SOURCE_LABELS = {
    "artic": "Art Institute of Chicago (CC0 public-domain art)",
    "openverse": "Openverse (CC0 / Public Domain Mark images)",
    "commons": "Wikimedia Commons (public domain / CC0 files)",
}


def source_names(source: str) -> list[str]:
    if source in ("all", "any"):
        return ["artic", "openverse", "commons"]
    if source not in SOURCE_PROFILES:
        raise SystemExit(f"unknown source: {source} (choose artic, openverse, commons or all)")
    return [source]


def profiles_for(source: str, query: str | None = None) -> list[dict]:
    names = source_names(source)
    if query:
        out = []
        for name in names:
            out.append({"name": f"{name}-{lib.slugify(query)}", "source": name,
                        "query": query})
        return out
    if len(names) == 1:
        return [dict(p) for p in SOURCE_PROFILES[names[0]]]
    # Round-robin across sources so an auto run gets a mix of museum prints
    # and public-domain photographs instead of always draining one source.
    lists = [SOURCE_PROFILES[name] for name in names]
    out = []
    index = 0
    while any(index < len(items) for items in lists):
        for items in lists:
            if index < len(items):
                out.append(dict(items[index]))
        index += 1
    return out


# ---------------------------------------------------------------------------
# Candidate metadata and scoring
# ---------------------------------------------------------------------------

@dataclass
class Candidate:
    source: str
    source_id: str
    title: str
    artist: str
    date: str
    license: str
    license_url: str
    source_page: str
    image_url: str
    width: int
    height: int
    tags: list[str] = field(default_factory=list)
    provider: str = ""
    description: str = ""
    image_id: str = ""
    query: str = ""

    @property
    def key(self) -> str:
        return f"{self.source}:{self.source_id}"

    def to_dict(self) -> dict:
        data = asdict(self)
        data["key"] = self.key
        data["score"] = score_candidate(self)
        return data


GOOD_WORDS = {
    "snow": 6, "moon": 6, "moonlight": 6, "night": 5, "evening": 5,
    "twilight": 5, "sunset": 5, "sunrise": 4, "dusk": 5, "dawn": 4,
    "morning": 3, "mist": 4, "rain": 4, "shower": 4, "storm": 3,
    "sea": 4, "ocean": 4, "wave": 4, "coast": 4, "shore": 3, "bay": 4,
    "harbor": 4, "ferry": 4, "ferryboat": 4, "bridge": 4, "river": 4,
    "stream": 3, "lake": 4, "pond": 3, "waterfall": 5, "mountain": 4,
    "fuji": 5, "peak": 3, "valley": 3, "forest": 3, "pine": 3,
    "shrine": 5, "temple": 4, "gate": 3, "torii": 5, "garden": 4,
    "plum": 4, "cherry": 4, "blossom": 3, "wisteria": 4, "autumn": 4,
    "spring": 2, "winter": 4, "fireflies": 6, "firefly": 6, "lantern": 5,
    "festival": 4, "firework": 5, "fireworks": 5, "village": 3,
    "aurora": 6, "northern lights": 6, "starry": 4, "milky way": 5,
    "geese": 4, "crane": 3, "cuckoo": 3, "plum": 4, "kiso": 3,
    "mild breeze": 4, "fine day": 3, "koishikawa": 3, "asuka": 3,
    "benza": 3, "mimeguri": 3, "ryogoku": 3, "tama": 3, "miidera": 3,
    "kanazawa": 3, "ishiyama": 3, "katakura": 2, "tagonoura": 3,
    "satta": 3, "arashiyama": 4, "togetsu": 4, "mishima": 2,
    "kanbara": 3, "hamamatsu": 2, "maisaka": 3, "imagiri": 3,
    "shinobazu": 3, "inokashira": 3, "akabane": 3, "shiba": 2,
    "kasuga": 2, "hoshi": 2, "mountainous": 3,
}

BAD_WORDS = {
    "nude": 40, "nudes": 40, "erotic": 40, "shunga": 50, "brothel": 40,
    "courtesan": 30, "courtesans": 30, "prostitute": 40, "pleasure quarter": 30,
    "pleasure district": 30, "dalliance": 40, "skull": 30, "skulls": 30,
    "ghost": 20, "ghosts": 20, "demon": 20, "battle": 20, "war": 12,
    "warrior": 15, "blood": 30, "death": 15, "corpse": 30, "massacre": 40,
    "beheading": 40, "decapitation": 40, "seppuku": 40, "crucifixion": 40,
    "adoration": 30, "actor": 20, "actors": 20, "kabuki": 20, "portrait": 20,
    "self-portrait": 30, "beauties": 25, "beauty": 10, "courtesan": 30,
    "women": 8, "woman": 8, "girls": 10, "girl": 8, "dancer": 10,
    "night attack": 40, "sexual": 40, "sex": 30, "naked": 40,
    "still life": 15, "vase": 10, "textile": 15, "teapot": 10,
    "doll": 15, "toys": 10, "game": 10, "cartoon": 10, "advertisement": 15,
    "logo": 20, "poster": 10, "map": 20, "diagram": 20, "nude": 40,
    "byobu": 40, "byōbu": 40, "folding screen": 40, "hanging scroll": 40,
    "handscroll": 40, "calligraphy": 40,
}

# Words that are only mildly negative (a small penalty rather than rejection).
MEH_WORDS = {
    "station": 1, "no.": 0.5, "from the series": 0, "province": 0,
}


def _text_of(cand: Candidate) -> str:
    return " ".join([cand.title, cand.artist, cand.description, " ".join(cand.tags)]).lower()


def is_excluded(cand: Candidate) -> bool:
    text = _text_of(cand)
    for word, weight in BAD_WORDS.items():
        if weight >= 30 and re.search(rf"(?<![a-z]){re.escape(word)}(?![a-z])", text):
            return True
    return False


def _has_word(text: str, word: str, *, plural: bool = True) -> bool:
    """Whole-word keyword match so 'shore' does not fire on 'Shoren-in'."""
    tail = r"s?(?![a-z])" if plural else r"(?![a-z])"
    return re.search(rf"(?<![a-z]){re.escape(word)}{tail}", text) is not None


def score_candidate(cand: Candidate) -> float:
    text = _text_of(cand)
    score = 0.0
    for word, weight in GOOD_WORDS.items():
        if _has_word(text, word):
            score += weight
    for word, weight in BAD_WORDS.items():
        if weight < 30 and _has_word(text, word):
            score -= weight
    if cand.width and cand.height:
        aspect = cand.width / cand.height
        if 1.5 <= aspect <= 2.4:
            score += 3
        elif 1.3 <= aspect < 1.5:
            score += 1
        if cand.width >= 2800:
            score += 1
    if cand.source == "artic" and cand.provider == "Art Institute of Chicago":
        score += 1
    return round(score, 2)


def is_suitable(cand: Candidate, *, min_width: int = DEFAULT_MIN_WIDTH,
                min_aspect: float = DEFAULT_MIN_ASPECT) -> bool:
    if not cand.image_url and not cand.image_id:
        return False
    if not cand.title or not re.search(r"[A-Za-z]", cand.title) or cand.license not in lib.LICENSES:
        return False
    if not cand.width or not cand.height:
        return False
    if cand.width < min_width:
        return False
    aspect = cand.width / cand.height
    if aspect < min_aspect or aspect > MAX_ASPECT:
        return False
    if cand.height < 600:
        return False
    if is_excluded(cand):
        return False
    return True


# ---------------------------------------------------------------------------
# Text cleanup
# ---------------------------------------------------------------------------

_HTML_TAG = re.compile(r"<[^>]+>")
_WS = re.compile(r"\s+")


def _strip_html(value: str) -> str:
    value = html.unescape(_HTML_TAG.sub(" ", value or ""))
    return _WS.sub(" ", value).strip()


def clean_title(raw: str) -> str:
    text = _WS.sub(" ", raw or "").strip()
    text = re.sub(r"^File:", "", text, flags=re.I)
    text = re.sub(r"\.(?:jpe?g|png|webp|tiff?|gif)$", "", text, flags=re.I)
    text = text.replace("_", " ")
    text = re.split(
        r",?\s+(?:from the series|from an untitled|from the album|from the set|"
        r"also known as|from a group of|from the picture book)\b",
        text, maxsplit=1, flags=re.I)[0]
    text = re.split(r"\s+[—–-]\s*No\.\s*\d+", text, maxsplit=1)[0]
    text = re.split(r",\s+(?:No\.\s*\d+|from\b)", text, maxsplit=1)[0]
    no_paren = re.sub(r"\s*\([^)]*\)", "", text).strip()
    if len(no_paren) >= 8:
        text = no_paren
    text = text.strip(" ,;:-—–")
    text = _WS.sub(" ", text)
    if len(text) > 76:
        text = text[:73].rstrip(" ,;:-") + "..."
    return text or "Untitled Artwork"


def clean_artist(raw: str) -> str:
    first = (raw or "").strip().splitlines()[0] if (raw or "").strip() else ""
    # Drop CJK / Japanese name variants and birth-death parentheses.
    first = re.split(r"\s*[\u3000-\u9fff\uac00-\ud7af]", first)[0]
    first = re.sub(r"\s*\([^)]*\)", "", first)
    first = _WS.sub(" ", first).strip(" ,;:-")
    if len(first) > 58:
        first = first[:55].rstrip() + "..."
    return first or "Unknown artist"


def normalize_title_key(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()


# ---------------------------------------------------------------------------
# HTTP helpers
# ---------------------------------------------------------------------------

class ScanError(RuntimeError):
    pass


def http_get(url: str, *, timeout: int = 45, max_bytes: int | None = None,
             headers: dict | None = None, retries: int = 3,
             sleep: float = 1.5) -> bytes:
    merged = {"User-Agent": USER_AGENT, "Accept": "*/*"}
    if headers:
        merged.update(headers)
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=merged)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                length = resp.headers.get("Content-Length")
                if max_bytes and length and int(length) > max_bytes:
                    raise ScanError(f"file is too large ({int(length)} bytes)")
                chunks = []
                total = 0
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    total += len(chunk)
                    if max_bytes and total > max_bytes:
                        raise ScanError(f"download exceeded {max_bytes} bytes")
                    chunks.append(chunk)
                return b"".join(chunks)
        except urllib.error.HTTPError as exc:
            last_error = exc
            if exc.code in (429, 500, 502, 503, 504) and attempt + 1 < retries:
                delay = sleep * (attempt + 1)
                if exc.code == 429:
                    try:
                        delay = max(delay, min(float(exc.headers.get("Retry-After") or 0), 12.0))
                    except (TypeError, ValueError):
                        delay = max(delay, 4.0)
                time.sleep(delay)
                continue
            raise ScanError(f"HTTP {exc.code} for {url}") from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = exc
            if attempt + 1 < retries:
                time.sleep(sleep * (attempt + 1))
                continue
            raise ScanError(f"network error for {url}: {exc}") from exc
    raise ScanError(f"request failed for {url}: {last_error}")


def http_json(url: str, *, headers: dict | None = None, retries: int = 3,
              timeout: int = 45, sleep: float = 1.5):
    raw = http_get(url, headers=headers, retries=retries, timeout=timeout, sleep=sleep)
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception as exc:
        raise ScanError(f"invalid JSON from {url}: {exc}") from exc


# ---------------------------------------------------------------------------
# Source: Art Institute of Chicago
# ---------------------------------------------------------------------------

_IIIF_CACHE: dict[str, dict] = {}


def _aic_search(profile: dict, page: int, limit: int = 100) -> list[Candidate]:
    query = profile.get("query") or ""
    params = {
        "q": query,
        "query[term][is_public_domain]": "true",
        "fields": ARTIC_FIELDS,
        "limit": min(max(limit, 1), 100),
        "page": max(1, page),
    }
    url = ARTIC_SEARCH + "?" + urllib.parse.urlencode(params)
    data = http_json(url, headers=AIC_HEADERS)
    out: list[Candidate] = []
    for a in data.get("data", []) or []:
        if not a.get("is_public_domain") or not a.get("image_id"):
            continue
        if profile.get("place") and a.get("place_of_origin") != profile["place"]:
            continue
        types = profile.get("types")
        if types and a.get("artwork_type_title") not in types:
            continue
        thumb = a.get("thumbnail") or {}
        width = int(thumb.get("width") or 0)
        height = int(thumb.get("height") or 0)
        title = clean_title(a.get("title") or "")
        artist = clean_artist(a.get("artist_display") or "")
        desc_bits = [b for b in (a.get("medium_display"), a.get("short_description")) if b]
        description = " ".join(_strip_html(str(b)) for b in desc_bits)[:300]
        tags = _derived_tags(title, artist, [a.get("place_of_origin") or "",
                                              a.get("artwork_type_title") or "",
                                              "public-domain", "museum-art"])
        out.append(Candidate(
            source="artic",
            source_id=str(a.get("id")),
            title=title,
            artist=artist,
            date=_WS.sub(" ", str(a.get("date_display") or "")).strip()[:48],
            license="CC0-1.0",
            license_url="https://creativecommons.org/publicdomain/zero/1.0/",
            source_page=f"https://www.artic.edu/artworks/{a.get('id')}",
            image_url="",
            width=width,
            height=height,
            tags=tags,
            provider="Art Institute of Chicago",
            description=description,
            image_id=str(a.get("image_id") or ""),
            query=query,
        ))
    return out


def _resolve_aic_image(candidate: Candidate, min_width: int = 1200) -> str:
    image_id = candidate.image_id
    if not image_id:
        raise ScanError("Art Institute artwork has no image id")
    # The museum's IIIF server only serves a handful of exact full/{w} sizes and
    # some listed widths silently return an 843px preview. The IIIF "best fit"
    # form reliably returns the image up to 3000px (or its original size if
    # smaller). prepare_image() re-checks the real downloaded dimensions.
    box = MAX_IMAGE_WIDTH
    return f"{ARTIC_IIIF.format(image_id=image_id)}/full/!{box},{box}/0/default.jpg"


# ---------------------------------------------------------------------------
# Source: Openverse
# ---------------------------------------------------------------------------

_OPENVERSE_SKIP_SOURCES = {"rawpixel"}  # API url is a 1024px preview, not full size


def _openverse_search(profile: dict, page: int, limit: int = 20) -> list[Candidate]:
    query = profile.get("query") or ""
    params = {
        "q": query,
        "license": "cc0,pdm",
        "page_size": min(max(limit, 1), 20),
        "page": max(1, page),
        "aspect_ratio": "wide",
        "size": "large",
        "mature": "false",
    }
    url = OPENVERSE_SEARCH + "?" + urllib.parse.urlencode(params)
    data = http_json(url)
    out: list[Candidate] = []
    for r in data.get("results", []) or []:
        lic = (r.get("license") or "").lower()
        if lic not in ("cc0", "pdm"):
            continue
        source = (r.get("source") or "").lower()
        if source in _OPENVERSE_SKIP_SOURCES:
            continue
        image_url = r.get("url") or ""
        if not image_url.startswith("https://"):
            continue
        # Skip obvious preview URLs that are only 1024px wide.
        if "editor_1024" in image_url or "/thumb/" in image_url:
            continue
        title_raw = r.get("title") or ""
        title = clean_title(title_raw or "Untitled Artwork")
        if title == "Untitled Artwork" and not title_raw:
            title = "Untitled Photo"
        artist = clean_artist(r.get("creator") or "") or "Unknown artist"
        license_name = "CC0-1.0" if lic == "cc0" else "Public Domain"
        width = int(r.get("width") or 0)
        height = int(r.get("height") or 0)
        tag_names = []
        for tag in (r.get("tags") or [])[:8]:
            if isinstance(tag, dict) and tag.get("name"):
                tag_names.append(str(tag["name"]))
        desc = _strip_html(r.get("attribution") or "")
        out.append(Candidate(
            source="openverse",
            source_id=str(r.get("id") or hashlib.sha1(image_url.encode()).hexdigest()[:16]),
            title=title,
            artist=artist,
            date="",
            license=license_name,
            license_url=str(r.get("license_url") or ""),
            source_page=str(r.get("foreign_landing_url") or image_url),
            image_url=image_url,
            width=width,
            height=height,
            tags=_derived_tags(title, artist, tag_names + [source, "public-domain", "photo"]),
            provider="Openverse" + (f" / {r.get('source')}" if r.get("source") else ""),
            description=desc[:300],
            query=query,
        ))
    return out


# ---------------------------------------------------------------------------
# Source: Wikimedia Commons
# ---------------------------------------------------------------------------

_PD_LICENSE_RE = re.compile(r"(public domain|\bcc0\b|\bpd\b|pd-|pdm)", re.I)


def _commons_api(params: dict) -> list[dict]:
    """Call the Commons action API and return ``query.pages``, retrying errors."""
    base = {"action": "query", "format": "json", "formatversion": "2"}
    url = COMMONS_API + "?" + urllib.parse.urlencode({**base, **params})
    last_error = "unknown error"
    for attempt in range(3):
        data = http_json(url)
        if isinstance(data, dict) and data.get("error"):
            err = data["error"]
            last_error = str(err.get("info") or err.get("code") or "API error")
            if "too busy" in last_error.lower() or "rate" in last_error.lower():
                time.sleep(2.0 * (attempt + 1))
                continue
            raise ScanError(f"Wikimedia Commons API error: {last_error}")
        return (data.get("query") or {}).get("pages") or []
    raise ScanError(f"Wikimedia Commons API is busy: {last_error}")


def _commons_search(profile: dict, page: int, limit: int = 20) -> list[Candidate]:
    query = profile.get("query") or ""
    offset = max(0, (max(1, page) - 1) * min(max(limit, 1), 50))
    pages = _commons_api({
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": str(min(max(limit, 1), 50)),
        "gsroffset": str(offset),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": "2400",
    })
    return _commons_candidates(pages, query=query)


def _commons_by_ids(pageids: list[str]) -> list[Candidate]:
    ids = [str(x).strip() for x in pageids if str(x).strip().isdigit()]
    if not ids:
        return []
    pages = _commons_api({
        "pageids": "|".join(ids),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": "2400",
    })
    return _commons_candidates(pages, query="commons-id")


def _commons_candidates(pages: list[dict], *, query: str = "") -> list[Candidate]:
    out: list[Candidate] = []
    for p in pages:
        ii = (p.get("imageinfo") or [{}])[0]
        mime = str(ii.get("mime") or "")
        if mime not in ("image/jpeg", "image/png", "image/webp"):
            continue
        width = int(ii.get("width") or 0)
        height = int(ii.get("height") or 0)
        meta = ii.get("extmetadata") or {}
        lic_raw = _strip_html(str((meta.get("LicenseShortName") or {}).get("value") or ""))
        if not _PD_LICENSE_RE.search(lic_raw):
            continue
        lic = "CC0-1.0" if re.search(r"cc0", lic_raw, re.I) else "Public Domain"
        title_raw = _WS.sub(" ", str(p.get("title") or "")).strip()
        artist = clean_artist(_strip_html(str((meta.get("Artist") or {}).get("value") or "")))
        title = clean_title(title_raw)
        if artist and title.lower().endswith(" - " + artist.lower()):
            title = title[: -len(artist) - 3].rstrip(" ,;:-")
        title = re.sub(r"\s*-\s*[A-Za-z]+\d+(?=\s|$)", "", title)
        title = re.sub(r"\s+(?:19|20)\d{2}-\d{1,2}-\d{1,2}$", "", title).strip()
        date = _strip_html(str((meta.get("DateTimeOriginal") or {}).get("value") or ""))
        date = re.sub(r"\s*date\s+QS:P.*$", "", date, flags=re.I)
        date = re.sub(r"^(?:Taken on|before)\s+", "", date, flags=re.I).strip()
        if len(date) > 48:
            date = date[:45].rstrip() + "..."
        image_url = str(ii.get("thumburl") or ii.get("url") or "")
        if not image_url.startswith("https://"):
            continue
        # Use the scaled thumb only if it is not upscaled beyond the original.
        if width and width <= 2400 and ii.get("url"):
            image_url = str(ii.get("url"))
        desc = _strip_html(str((meta.get("ImageDescription") or {}).get("value") or ""))[:300]
        out.append(Candidate(
            source="commons",
            source_id=str(p.get("pageid") or hashlib.sha1(title_raw.encode()).hexdigest()[:16]),
            title=title,
            artist=artist,
            date=date,
            license=lic,
            license_url="https://creativecommons.org/publicdomain/zero/1.0/"
            if lic == "CC0-1.0" else "https://creativecommons.org/publicdomain/mark/1.0/",
            source_page=str(ii.get("descriptionurl") or ""),
            image_url=image_url,
            width=width,
            height=height,
            tags=_derived_tags(title, artist, ["public-domain", "photograph", "wikimedia"]),
            provider="Wikimedia Commons",
            description=desc,
            query=query,
        ))
    return out


# ---------------------------------------------------------------------------
# Helpers for tags / searching / resolving
# ---------------------------------------------------------------------------

TAG_KEYWORDS = {
    "snow": ("snow", "winter", "snowy"),
    "moon": ("moon", "moonlight", "twilight"),
    "night": ("night", "evening", "dusk", "midnight"),
    "sunset": ("sunset", "sunrise", "dawn", "evening"),
    "rain": ("rain", "shower", "storm", "mist"),
    "sea": ("sea", "ocean", "wave", "coast", "shore", "bay", "harbor", "ferry", "boat"),
    "mountain": ("mountain", "fuji", "peak", "valley", "hill"),
    "river": ("river", "stream", "lake", "pond", "waterfall", "bridge"),
    "shrine": ("shrine", "temple", "torii", "gate"),
    "garden": ("garden", "plum", "cherry", "blossom", "wisteria", "flower", "pine", "forest"),
    "autumn": ("autumn", "fall", "maple"),
    "festival": ("festival", "lantern", "firework", "fireworks"),
    "ukiyo-e": ("hiroshige", "hokusai", "ukiyo", "woodblock", "print"),
    "japan": ("japan", "japanese", "edo", "kyoto", "tokyo", "fuji", "hiroshige", "hokusai"),
}


def _derived_tags(title: str, artist: str, extra: list[str]) -> list[str]:
    text = " ".join([title, artist] + [str(x) for x in extra]).lower()
    tags = ["community", "public-domain"]
    for tag, words in TAG_KEYWORDS.items():
        if any(_has_word(text, w) for w in words):
            tags.append(tag)
    for raw in extra:
        tag = lib.slugify(str(raw))[:24].strip("-")
        if tag and tag not in ("public-domain", "community"):
            tags.append(tag)
    return lib.normalize_tags(list(dict.fromkeys(tags)))[:12]


def search_source(profile: dict, page: int = 1, limit: int = 60) -> list[Candidate]:
    source = profile["source"]
    if source == "artic":
        return _aic_search(profile, page, limit=100)
    if source == "openverse":
        return _openverse_search(profile, page, limit=20)
    if source == "commons":
        return _commons_search(profile, page, limit=30)
    raise ScanError(f"unknown source: {source}")


def resolve_image_url(candidate: Candidate, min_width: int = 1200) -> str:
    if candidate.image_url:
        return candidate.image_url
    if candidate.source == "artic":
        return _resolve_aic_image(candidate, min_width=min_width)
    raise ScanError(f"no image URL for {candidate.key}")


def mime_suffix(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return ".gif"
    return None


def image_dimensions(data: bytes) -> tuple[int, int] | None:
    """Read image dimensions without requiring Pillow (JPEG/PNG/WebP/GIF)."""
    if data.startswith(b"\x89PNG\r\n\x1a\n") and len(data) >= 24:
        return (int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big"))
    if data[:6] in (b"GIF87a", b"GIF89a") and len(data) >= 10:
        return (int.from_bytes(data[6:8], "little"), int.from_bytes(data[8:10], "little"))
    if data.startswith(b"\xff\xd8"):
        i = 2
        n = len(data)
        while i + 9 < n:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xD8, 0xD9, 0x01) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            length = int.from_bytes(data[i + 2:i + 4], "big")
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h = int.from_bytes(data[i + 5:i + 7], "big")
                w = int.from_bytes(data[i + 7:i + 9], "big")
                return (w, h)
            if length < 2:
                break
            i += 2 + length
        return None
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP" and len(data) >= 30:
        chunk = data[12:16]
        try:
            if chunk == b"VP8X":
                w = 1 + int.from_bytes(data[24:27], "little")
                h = 1 + int.from_bytes(data[27:30], "little")
                return (w, h)
            if chunk == b"VP8 " and data[23:26] == b"\x9d\x01\x2a":
                w = int.from_bytes(data[26:28], "little") & 0x3FFF
                h = int.from_bytes(data[28:30], "little") & 0x3FFF
                return (w, h)
            if chunk == b"VP8L" and data[20] == 0x2F:
                bits = int.from_bytes(data[21:25], "little")
                return ((bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1)
        except Exception:
            return None
    return None


def _has_pillow() -> bool:
    try:
        import PIL  # noqa: F401
        return True
    except Exception:
        return False


def prepare_image(data: bytes, min_width: int, min_aspect: float,
                  dest: Path) -> tuple[int, int, str]:
    """Validate downloaded bytes and write a wallpaper-friendly image file.

    Returns (width, height, suffix). Non-JPEG or oversized files are
    re-encoded as JPEG so wallpapers stay small and predictable.
    """
    suffix = mime_suffix(data)
    if suffix is None:
        raise ScanError("download is not a JPEG/PNG/WebP/GIF image")
    dims = image_dimensions(data)
    if dims is None:
        raise ScanError("could not read image dimensions")
    width, height = dims
    if width <= 0 or height <= 0:
        raise ScanError("image has no size")
    aspect = width / height
    if width < min_width:
        raise ScanError(f"image is only {width}px wide (need {min_width}px)")
    if aspect < min_aspect or aspect > MAX_ASPECT:
        raise ScanError(f"image aspect {aspect:.2f} is not wallpaper-shaped")
    if len(data) < 8000:
        raise ScanError("image file is suspiciously small")

    reencode = suffix != ".jpg" or len(data) > 8 * 1024 * 1024 or width > 4000
    if not reencode:
        dest.write_bytes(data)
        return width, height, ".jpg"

    if not _has_pillow():
        raise ScanError("Pillow is required to convert this image to JPEG (pip install pillow)")
    from PIL import Image
    with Image.open(io.BytesIO(data)) as img:
        img.load()
        frame = img.convert("RGB")
        if frame.width > MAX_IMAGE_WIDTH:
            ratio = MAX_IMAGE_WIDTH / frame.width
            frame = frame.resize((MAX_IMAGE_WIDTH, max(1, round(frame.height * ratio))),
                                 Image.Resampling.LANCZOS)
        dest.parent.mkdir(parents=True, exist_ok=True)
        frame.save(dest, format="JPEG", quality=90, optimize=True, progressive=True)
        return frame.width, frame.height, ".jpg"


# ---------------------------------------------------------------------------
# State file
# ---------------------------------------------------------------------------

def load_state(path: Path) -> dict:
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("seen", {})
                data.setdefault("titles", {})
                data.setdefault("cursors", {})
                data.setdefault("version", 1)
                return data
        except Exception:
            pass
    return {"version": 1, "seen": {}, "titles": {}, "cursors": {}}


def save_state(path: Path, state: dict) -> None:
    state["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(state, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
                    encoding="utf-8")


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


# ---------------------------------------------------------------------------
# Adding a candidate
# ---------------------------------------------------------------------------

def _unique_slug(title: str, cand: Candidate, root: Path, state: dict) -> str:
    base = lib.slugify(title)
    if len(base) < 2:
        base = f"art-{cand.source_id}"
    if len(base) > 44:
        cut = base[:46]
        base = cut.rsplit("-", 1)[0] if "-" in cut else base[:44]
    base = base.strip("-") or f"art-{cand.source_id}"
    used = {p.name for p in root.iterdir() if p.is_dir()} if root.is_dir() else set()
    title_key = normalize_title_key(title)
    if base not in used and title_key not in state.get("titles", {}):
        return base
    suffix = re.sub(r"[^a-z0-9]+", "-", cand.source_id.lower()).strip("-")[:10] or "art"
    candidate = f"{base[:40]}-{suffix}".strip("-")
    n = 2
    while candidate in used or normalize_title_key(candidate) in state.get("titles", {}):
        candidate = f"{base[:36]}-{suffix}-{n}"
        n += 1
    return candidate


def add_candidate(cand: Candidate, *, root: Path, state: dict,
                  min_width: int, min_aspect: float, dry_run: bool = False,
                  timeout: int = 90, log=print) -> dict | None:
    """Download, validate, wrap and store one candidate. Returns an info dict."""
    key = cand.key
    if key in state.get("seen", {}):
        return None
    title_key = normalize_title_key(cand.title)
    if title_key in state.get("titles", {}):
        state["seen"][key] = {"slug": None, "title": cand.title, "status": "duplicate-title",
                              "added": _now()}
        return None
    if not is_suitable(cand, min_width=min_width, min_aspect=min_aspect):
        state["seen"][key] = {"slug": None, "title": cand.title, "status": "unsuitable",
                              "added": _now()}
        return None

    slug = _unique_slug(cand.title, cand, root, state)
    if dry_run:
        log(f"[dry-run] would add {slug}: {cand.title} - {cand.artist} "
            f"({cand.width}x{cand.height}, {cand.license})")
        return {"slug": slug, "candidate": cand.to_dict(), "dry_run": True}

    if not _has_pillow():
        raise ScanError("Pillow is required to make real wallpaper previews: pip install pillow")

    tmp_dir = Path(tempfile.mkdtemp(prefix="wicked-scan-"))
    try:
        url = resolve_image_url(cand, min_width=min_width)
        log(f"  downloading {cand.title} [{cand.source}:{cand.source_id}] ...")
        data = http_get(url, timeout=timeout, max_bytes=MAX_DOWNLOAD_BYTES,
                        headers=AIC_HEADERS if cand.source == "artic" else None)
        raw_path = tmp_dir / "download.bin"
        raw_path.write_bytes(data)
        image_path = tmp_dir / "image.jpg"
        width, height, suffix = prepare_image(data, min_width, min_aspect, image_path)
        if suffix != ".jpg":
            image_path = tmp_dir / ("image" + suffix)

        area = width * height
        artist = clean_artist(cand.artist)
        date_bit = f" ({cand.date})" if cand.date else ""
        desc = (f"{cand.title} by {artist}{date_bit}. Real public-domain artwork from "
                f"{cand.provider}, shared under {cand.license}.")
        tags = list(cand.tags)
        if cand.source == "artic":
            for t in ("museum-art", "woodblock" if "print" in " ".join(tags) else "fine-art"):
                if t not in tags:
                    tags.append(t)
        tags = lib.normalize_tags(tags)[:12]
        source_info = {
            "Provider": cand.provider,
            "Title": cand.title,
            "Artist": artist,
            "Date": cand.date,
            "Id": cand.source_id,
            "Url": cand.source_page,
            "Image": url,
            "License": cand.license,
            "LicenseUrl": cand.license_url,
            "FoundWith": cand.query,
            "Width": width,
            "Height": height,
        }
        dest = root / slug
        if dest.exists():
            raise ScanError(f"{dest} already exists")
        lib.wrap_media(
            image_path, dest,
            title=cand.title[:80],
            author=artist[:60],
            desc=desc[:400],
            tags=tags or ["community", "public-domain"],
            license=cand.license,
            contact=cand.source_page or REPO_URL,
            preview_source=image_path,
            extra_info={"Source": source_info},
        )
        problems = lib.validate_folder(dest)
        if problems:
            shutil.rmtree(dest, ignore_errors=True)
            raise ScanError("validation failed: " + "; ".join(problems))
        if not lib.is_trusted_media_submission(dest):
            shutil.rmtree(dest, ignore_errors=True)
            raise ScanError("wrapped wallpaper is not recognised as trusted media")
        state["seen"][key] = {
            "slug": slug, "title": cand.title, "status": "added",
            "added": _now(), "source": cand.source, "source_id": cand.source_id,
            "license": cand.license, "width": width, "height": height,
        }
        state["titles"][title_key] = slug
        log(f"  added {slug} ({width}x{height}, {area / 1e6:.1f} MP)")
        return {"slug": slug, "candidate": cand.to_dict(), "width": width, "height": height}
    except Exception as exc:
        state["seen"][key] = {
            "slug": None, "title": cand.title, "status": "failed",
            "error": str(exc)[:200], "added": _now(), "source": cand.source,
            "source_id": cand.source_id,
        }
        log(f"  skipped {cand.key}: {exc}")
        return None
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


# ---------------------------------------------------------------------------
# Discovery runs
# ---------------------------------------------------------------------------

def _ranked_eligible(candidates: list[Candidate], *, seen: dict, titles: dict,
                     min_width: int, min_aspect: float,
                     min_score: float = 0.0) -> list[Candidate]:
    out = []
    for c in candidates:
        if c.key in seen:
            continue
        if normalize_title_key(c.title) in titles:
            continue
        if not is_suitable(c, min_width=min_width, min_aspect=min_aspect):
            continue
        if score_candidate(c) < min_score:
            continue
        out.append(c)
    # Sort by score descending, then keep original API relevance order for ties.
    indexed = list(enumerate(out))
    indexed.sort(key=lambda pair: (-score_candidate(pair[1]), pair[0]))
    return [c for _, c in indexed]


def _profile_delay(profile: dict) -> float:
    # Openverse's anonymous API allows only a small number of requests per minute.
    return {"artic": 0.25, "openverse": 1.5, "commons": 0.5}.get(profile.get("source", ""), 0.5)


def _fetch_profile_pool(profile: dict, start_page: int, pages: int,
                        log=print) -> tuple[list[Candidate], int]:
    pool: list[Candidate] = []
    last_page = start_page
    for page in range(start_page, start_page + pages):
        try:
            raw = search_source(profile, page)
        except Exception as exc:
            log(f"  search failed for {profile['name']} page {page}: {exc}")
            break
        last_page = page
        pool.extend(raw)
        if len(raw) < 15:
            break
        time.sleep(_profile_delay(profile))
    return pool, last_page


def discover(profiles: list[dict], *, count: int, root: Path, state: dict,
             min_width: int, min_aspect: float, dry_run: bool = False,
             pages_per_round: int = 2, min_score: float = 0.0,
             log=print) -> list[dict]:
    """Add up to *count* unseen wallpapers, round-robin across *profiles*."""
    added: list[dict] = []
    if count <= 0:
        return added
    # Pools and cursors are local to this run; state cursors persist page progress.
    pools: dict[str, list[Candidate]] = {}
    cursors: dict[str, int] = {}
    used_keys = set(state.get("seen", {}))

    def fill(profile: dict):
        name = profile["name"]
        page = int(state.get("cursors", {}).get(name, 1))
        cursors[name] = page
        pool, last = _fetch_profile_pool(profile, page, pages_per_round, log=log)
        pools[name] = pool

    for profile in profiles:
        fill(profile)

    rounds_without_progress = 0
    while len(added) < count and rounds_without_progress < 4:
        progressed = False
        for profile in profiles:
            if len(added) >= count:
                break
            name = profile["name"]
            pool = pools.get(name, [])
            eligible = _ranked_eligible(pool, seen=used_keys, titles=state.get("titles", {}),
                                        min_width=min_width, min_aspect=min_aspect,
                                        min_score=min_score)
            if not eligible:
                # Advance this profile to the next page(s) once and refetch.
                if cursors.get(name, 1) < 40:
                    old = cursors.get(name, 1)
                    new = old + pages_per_round
                    state.setdefault("cursors", {})[name] = new
                    pool, last = _fetch_profile_pool(profile, new, pages_per_round, log=log)
                    pools[name] = pool
                    cursors[name] = new
                    eligible = _ranked_eligible(pool, seen=used_keys,
                                                titles=state.get("titles", {}),
                                                min_width=min_width,
                                                min_aspect=min_aspect,
                                                min_score=min_score)
                if not eligible:
                    continue
            cand = eligible[0]
            used_keys.add(cand.key)
            result = add_candidate(cand, root=root, state=state, min_width=min_width,
                                   min_aspect=min_aspect, dry_run=dry_run, log=log)
            if result:
                added.append(result)
                progressed = True
            else:
                # Even a failed candidate counts as progress through the pool.
                if state.get("seen", {}).get(cand.key):
                    progressed = True
            # Check whether this profile's current page range still has unseen picks
            # for the next run; if not, move its cursor ahead.
            remaining = _ranked_eligible(pool, seen=used_keys, titles=state.get("titles", {}),
                                         min_width=min_width, min_aspect=min_aspect,
                                         min_score=min_score)
            if not remaining and not dry_run:
                state.setdefault("cursors", {})[name] = min(
                    cursors.get(name, 1) + pages_per_round, 60)
        if not progressed:
            rounds_without_progress += 1
            if rounds_without_progress >= 2:
                # Try one more page for every profile.
                for profile in profiles:
                    name = profile["name"]
                    old = cursors.get(name, 1)
                    if old < 40:
                        state.setdefault("cursors", {})[name] = old + pages_per_round
                        pool, _ = _fetch_profile_pool(profile, old + pages_per_round,
                                                      pages_per_round, log=log)
                        pools[name] = pool
                        cursors[name] = old + pages_per_round
        else:
            rounds_without_progress = 0
    return added


# ---------------------------------------------------------------------------
# Site refresh
# ---------------------------------------------------------------------------

def refresh_site(root: Path, *, out: Path | None = None, markdown: Path | None = None,
                 strict: bool = False) -> dict:
    out = out or (ROOT / "_site")
    summary = community.build_site(root, out, markdown=markdown)
    for slug, problems in summary["skipped"].items():
        print(f"WARNING: skipped invalid folder {slug}:")
        for problem in problems:
            print(f"  - {problem}")
    return summary


def _maybe_refresh_site(args, added_count: int) -> None:
    if getattr(args, "no_site", False):
        return
    root = Path(args.root)
    if root.resolve() != lib.COMMUNITY_DIR.resolve():
        return
    out = Path(args.out) if getattr(args, "out", None) else ROOT / "_site"
    md = Path(args.markdown) if getattr(args, "markdown", None) else ROOT / "docs" / "COMMUNITY.md"
    summary = refresh_site(root, out=out, markdown=md, strict=False)
    print(f"Gallery refreshed at {out / 'index.html'} "
          f"({len(summary['entries'])} wallpaper(s)); wrote {md}")


# ---------------------------------------------------------------------------
# CLI commands
# ---------------------------------------------------------------------------

def cmd_sources(args) -> int:
    print("Available public-domain / CC0 wallpaper sources:\n")
    for name in ("artic", "openverse", "commons"):
        print(f"  {name:10s} {SOURCE_LABELS[name]}")
        for profile in SOURCE_PROFILES[name]:
            print(f"      - {profile['query']!r}")
    return 0


def cmd_scan(args) -> int:
    profiles = profiles_for(args.source, args.query)
    all_rows = []
    for profile in profiles:
        try:
            candidates = search_source(profile, page=args.page, limit=60)
        except Exception as exc:
            print(f"WARNING: {profile['name']}: {exc}", file=sys.stderr)
            continue
        for c in candidates:
            if is_suitable(c, min_width=args.min_width, min_aspect=args.min_aspect):
                all_rows.append((profile["name"], c))
        time.sleep(_profile_delay(profile))
    # De-duplicate by candidate key, keep highest score ordering.
    unique = {}
    for pname, c in all_rows:
        if c.key not in unique:
            unique[c.key] = (pname, c)
    rows = sorted(unique.values(), key=lambda pc: (-score_candidate(pc[1]), pc[1].key))
    # --limit only caps the report; each source already returns a full page.
    if args.limit:
        rows = rows[:args.limit]
    if args.json:
        print(json.dumps([dict(p.to_dict(), profile=name) for name, p in rows],
                         indent=2, ensure_ascii=False))
        return 0
    if not rows:
        print("No suitable public-domain wallpapers found.")
        return 0
    print(f"{'score':>6}  {'size':>10}  {'license':<12}  {'source':<18}  title / artist")
    for name, c in rows:
        size = f"{c.width}x{c.height}"
        print(f"{score_candidate(c):>6}  {size:>10}  {c.license:<12}  {c.key:<18}  "
              f"{c.title} - {c.artist}"
              + (f" ({c.date})" if c.date else ""))
    print(f"\n{len(rows)} suitable candidate(s). "
          f"Add some with: python tools/wallpaper_scanner.py add --source {args.source}"
          + (f" --query \"{args.query}\"" if args.query else "") + f" --count {min(3, len(rows))}")
    return 0


def cmd_add(args) -> int:
    root = Path(args.root)
    root.mkdir(parents=True, exist_ok=True)
    state_path = Path(args.state) if args.state else root / "scanner-state.json"
    state = load_state(state_path)
    if getattr(args, "id", None):
        if args.source not in ("commons", "all"):
            print("ERROR: --id is currently supported for Wikimedia Commons (--source commons)",
                  file=sys.stderr)
            return 2
        print("Fetching specific Wikimedia Commons file(s) ...")
        added = []
        for cid in args.id:
            for cand in _commons_by_ids([cid]):
                result = add_candidate(cand, root=root, state=state,
                                       min_width=args.min_width, min_aspect=args.min_aspect,
                                       dry_run=args.dry_run, log=print)
                if result:
                    added.append(result)
        if not args.dry_run:
            save_state(state_path, state)
        print(f"Done: {len(added)} wallpaper(s) "
              + ("would be added." if args.dry_run else "added."))
        if not args.dry_run:
            _maybe_refresh_site(args, len(added))
        return 0
    profiles = profiles_for(args.source, args.query)
    if args.name:
        profiles = [dict(p, name=args.name) for p in profiles]
    # Explicit add starts from page 1 unless the user asked for a specific page.
    if args.page and args.page > 1:
        for p in profiles:
            state.setdefault("cursors", {})[p["name"]] = args.page
    print(f"Scanning {', '.join(SOURCE_LABELS[p['source']] for p in profiles)} ...")
    added = discover(profiles, count=args.count, root=root, state=state,
                     min_width=args.min_width, min_aspect=args.min_aspect,
                     dry_run=args.dry_run, min_score=args.min_score, log=print)
    if not args.dry_run:
        save_state(state_path, state)
    print(f"Done: {len(added)} wallpaper(s) "
          + ("would be added." if args.dry_run else "added."))
    if not args.dry_run:
        _maybe_refresh_site(args, len(added))
    return 0


def cmd_auto(args) -> int:
    profiles = profiles_for(args.source, None)
    root = Path(args.root)
    root.mkdir(parents=True, exist_ok=True)
    state_path = Path(args.state) if args.state else root / "scanner-state.json"
    state = load_state(state_path)
    print(f"Auto scanner: {len(profiles)} search profile(s), looking for up to {args.count} "
          f"new public-domain wallpaper(s) ...")
    added = discover(profiles, count=args.count, root=root, state=state,
                     min_width=args.min_width, min_aspect=args.min_aspect,
                     dry_run=args.dry_run, min_score=args.min_score, log=print)
    if not args.dry_run:
        save_state(state_path, state)
    print(f"Done: {len(added)} new wallpaper(s) "
          + ("would be added." if args.dry_run else "added."))
    if added:
        print("New wallpaper(s):")
        for item in added:
            print(f"  - {item['slug']}: {item['candidate']['title']} "
                  f"({item['candidate']['provider']})")
    if not args.dry_run:
        _maybe_refresh_site(args, len(added))
    return 0


def cmd_refresh(args) -> int:
    summary = refresh_site(Path(args.root), out=Path(args.out),
                           markdown=Path(args.markdown) if args.markdown else None,
                           strict=args.strict)
    print(f"Built community gallery at {summary['out']} with "
          f"{len(summary['entries'])} wallpaper(s)")
    if summary["skipped"] and args.strict:
        return 1
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Scan, download and add real public-domain wallpapers to "
                    "Wicked Wallpaper's community gallery.",
        formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("sources", help="list supported sources and search profiles")
    p.set_defaults(func=cmd_sources)

    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--source", default="artic",
                        choices=["artic", "openverse", "commons", "all"])
    common.add_argument("--query", default=None, help="custom search query")
    common.add_argument("--min-width", type=int, default=DEFAULT_MIN_WIDTH,
                        help=f"minimum image width in pixels (default {DEFAULT_MIN_WIDTH})")
    common.add_argument("--min-aspect", type=float, default=DEFAULT_MIN_ASPECT,
                        help=f"minimum width/height ratio (default {DEFAULT_MIN_ASPECT})")

    p = sub.add_parser("scan", parents=[common],
                       help="list matching public-domain artworks without downloading")
    p.add_argument("--page", type=int, default=1)
    p.add_argument("--limit", type=int, default=None)
    p.add_argument("--json", action="store_true")
    p.set_defaults(func=cmd_scan)

    store = argparse.ArgumentParser(add_help=False)
    store.add_argument("--root", default=str(lib.COMMUNITY_DIR),
                       help="community-wallpapers folder (default: repo community-wallpapers/)")
    store.add_argument("--state", default=None,
                       help="scanner state JSON (default: <root>/scanner-state.json)")
    store.add_argument("--out", default=None, help="gallery site output folder (default: _site)")
    store.add_argument("--markdown", default=None,
                       help="gallery markdown (default: docs/COMMUNITY.md in the repo)")
    store.add_argument("--no-site", action="store_true",
                       help="do not rebuild the local gallery site")
    store.add_argument("--dry-run", action="store_true",
                       help="show what would be added without downloading")
    store.add_argument("--min-score", type=float, default=8.0,
                       help="minimum quality score for automatic picks (default 8; use 0 for any)")

    p = sub.add_parser("add", parents=[common, store],
                       help="download and add wallpapers for a query")
    p.add_argument("--count", type=int, default=3)
    p.add_argument("--page", type=int, default=1, help="start page for the search")
    p.add_argument("--name", default=None, help="profile name for saved cursor")
    p.add_argument("--id", action="append", default=None, metavar="PAGEID",
                   help="Wikimedia Commons page id to add directly (repeatable)")
    p.set_defaults(func=cmd_add)

    p = sub.add_parser("auto", parents=[common, store],
                       help="automatically discover new wallpapers using curated profiles")
    p.add_argument("--count", type=int, default=3)
    p.set_defaults(func=cmd_auto)

    p = sub.add_parser("refresh-site", help="rebuild the community gallery site and markdown")
    p.add_argument("--root", default=str(lib.COMMUNITY_DIR))
    p.add_argument("--out", default=str(ROOT / "_site"))
    p.add_argument("--markdown", default=str(ROOT / "docs" / "COMMUNITY.md"))
    p.add_argument("--strict", action="store_true")
    p.set_defaults(func=cmd_refresh)
    return parser


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())

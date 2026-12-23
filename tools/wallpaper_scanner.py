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
* ``live``      - Wikimedia Commons public-domain / CC0 live videos
                  (time-lapse / nature clips, 1080p WebM, with real sound
                  detected via ffprobe/ffmpeg when available)

Examples
--------
    python tools/wallpaper_scanner.py sources
    python tools/wallpaper_scanner.py scan --source artic --query Hiroshige
    python tools/wallpaper_scanner.py scan --source live
    python tools/wallpaper_scanner.py add --source artic --query Hiroshige --count 3
    python tools/wallpaper_scanner.py add --source live --count 1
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

# Live video limits. The trusted media wrapper caps one media file at 25 MB
# and a whole folder at 40 MB; stay comfortably below that so previews,
# properties and metadata always fit.
MIN_VIDEO_WIDTH = 1280
MIN_VIDEO_HEIGHT = 720
MIN_VIDEO_DURATION = 4.0
MAX_VIDEO_DURATION = 90.0
MAX_VIDEO_BYTES = 20 * 1024 * 1024
MIN_VIDEO_ASPECT = 1.2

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

# Public-domain / CC0 live videos on Wikimedia Commons. Each profile is one
# vetted nature / time-lapse category. Videos are ranked with a lower score
# threshold because a plain 1080p nature clip has fewer "keywords" than a
# museum print, and only PD/CC0 files with a reasonably sized 1080p WebM
# derivative are ever downloaded.
LIVE_MIN_SCORE = 5.0
LIVE_CATEGORIES = [
    ("live-waterfalls", "Videos of waterfalls"),
    ("live-sunsets", "Videos of sunsets"),
    ("live-storms", "Time-lapse videos of storms on Earth"),
    ("live-clouds", "Videos of clouds"),
    ("live-oceans", "Videos of oceans"),
    ("live-waters", "Drone videos of bodies of water"),
    ("live-snow", "Videos of snow"),
    ("live-forests", "Videos of forests"),
    ("live-deserts", "Videos of deserts"),
    ("live-volcanoes", "Videos of volcanic eruptions"),
    ("live-volcano-timelapse", "Time-lapse videos of volcanic activity"),
    ("live-winds", "Videos of winds"),
    ("live-ice", "Videos of ice"),
    ("live-rain", "Videos of rain"),
    ("live-beaches", "Videos of beaches"),
    ("live-rivers", "Videos of rivers"),
    ("live-lakes", "Videos of lakes"),
    ("live-fog", "Videos of fog"),
    ("live-glaciers", "Videos of glaciers"),
    ("live-water-timelapse", "Time-lapse videos of bodies of water"),
    ("live-sky-timelapse", "Time-lapse videos of sky"),
    ("live-cloud-timelapse", "Time-lapse videos of clouds"),
    ("live-mountains", "Videos of mountains"),
    ("live-seas", "Videos of seas"),
    ("live-lightning", "Videos of lightning"),
    ("live-sunset-timelapse", "Time-lapse videos of sunsets"),
    ("live-night", "Videos of night"),
    ("live-bodies-water", "Videos of bodies of water"),
    ("live-featured-timelapse", "Featured media of time-lapse videos"),
    ("live-kelowna", "Videos from Kelowna"),
    ("live-okanagan", "Videos from the Okanagan"),
]

# Bulk CC0 pool: Wikimedia Commons videos whose structured-data copyright
# licence is CC0 (P275 = Q6938433). Combined with scenic keywords this searches
# thousands of CC0 videos at once, and many recent nature clips include real
# ambient sound. Public-domain (non-CC0) clips are still covered by the
# category profiles above and by the scanner's license check.
CC0_VIDEO_FILTER = "haswbstatement:P275=Q6938433"
LIVE_SEARCHES = [
    ("live-cc0-sunset", "sunset"),
    ("live-cc0-sunrise", "sunrise"),
    ("live-cc0-waterfall", "waterfall"),
    ("live-cc0-rain", "rain"),
    ("live-cc0-snow", "snow"),
    ("live-cc0-forest", "forest"),
    ("live-cc0-clouds", "clouds timelapse"),
    ("live-cc0-storm", "storm"),
    ("live-cc0-aurora", "aurora"),
    ("live-cc0-night", "night sky"),
    ("live-cc0-lake", "lake"),
    ("live-cc0-ocean", "ocean"),
    ("live-cc0-beach", "beach"),
    ("live-cc0-river", "river"),
    ("live-cc0-stream", "stream"),
    ("live-cc0-creek", "creek"),
    ("live-cc0-fog", "fog"),
    ("live-cc0-mountain", "mountain"),
    ("live-cc0-desert", "desert"),
    ("live-cc0-volcano", "volcano"),
    ("live-cc0-canyon", "canyon"),
    ("live-cc0-aerial", "aerial"),
    ("live-cc0-flowers", "flowers"),
    ("live-cc0-moon", "moon"),
    ("live-cc0-wind", "wind"),
]


def _live_profiles() -> list[dict]:
    categories = [
        {"name": name, "source": "live", "category": category,
         "min_score": LIVE_MIN_SCORE}
        for name, category in LIVE_CATEGORIES
    ]
    searches = [
        {"name": name, "source": "live",
         "query": f"{CC0_VIDEO_FILTER} {keywords}",
         "min_score": LIVE_MIN_SCORE}
        for name, keywords in LIVE_SEARCHES
    ]
    # Interleave the vetted categories with the bulk CC0 searches so automatic
    # runs draw from both the curated categories and the much larger CC0 pool.
    profiles: list[dict] = []
    for index in range(max(len(categories), len(searches))):
        if index < len(categories):
            profiles.append(categories[index])
        if index < len(searches):
            profiles.append(searches[index])
    return profiles


LIVE_PROFILES = _live_profiles()

SOURCE_PROFILES = {
    "artic": ARTIC_PROFILES,
    "openverse": OPENVERSE_PROFILES,
    "commons": COMMONS_PROFILES,
    "live": LIVE_PROFILES,
}

SOURCE_LABELS = {
    "artic": "Art Institute of Chicago (CC0 public-domain art)",
    "openverse": "Openverse (CC0 / Public Domain Mark images)",
    "commons": "Wikimedia Commons (public domain / CC0 files)",
    "live": "Wikimedia Commons live videos (public domain / CC0, sound checked)",
}

# Round-robin order used when several sources are requested together. Live
# video sits before Openverse so a normal ``auto`` run always mixes in an
# animated wallpaper alongside artwork and photos.
ROUND_ROBIN_ORDER = ("artic", "commons", "live", "openverse")


def source_names(source: str) -> list[str]:
    if source in ("all", "any"):
        return ["artic", "openverse", "commons", "live"]
    if source not in SOURCE_PROFILES:
        raise SystemExit(
            f"unknown source: {source} (choose artic, openverse, commons, live or all)")
    return [source]


def profiles_for(source: str, query: str | None = None) -> list[dict]:
    names = source_names(source)
    if query:
        out = []
        for name in names:
            profile = {"name": f"{name}-{lib.slugify(query)}", "source": name,
                       "query": query}
            if name == "live":
                profile["min_score"] = LIVE_MIN_SCORE
            out.append(profile)
        return out
    if len(names) == 1:
        return [dict(p) for p in SOURCE_PROFILES[names[0]]]
    # Round-robin across sources so an auto run gets a mix of museum prints,
    # public-domain photographs and live videos instead of always draining
    # one source.
    ordered = [name for name in ROUND_ROBIN_ORDER if name in names]
    ordered += [name for name in names if name not in ordered]
    lists = [SOURCE_PROFILES[name] for name in ordered]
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
    kind: str = "image"
    duration: float = 0.0
    audio: bool | None = None

    @property
    def key(self) -> str:
        return f"{self.source}:{self.source_id}"

    @property
    def is_video(self) -> bool:
        return self.kind == "video"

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
    "falls": 4, "putous": 3, "cascade": 4, "glacier": 4, "iceberg": 4,
    "cloud": 4, "clouds": 4, "lightning": 5, "thunder": 4, "lava": 6,
    "eruption": 5, "geyser": 5, "snowfall": 5, "blizzard": 4, "beach": 4,
    "desert": 4, "dune": 3, "canyon": 4, "fog": 3,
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
    "masturbation": 40, "orgasm": 40, "nipple": 40, "porn": 40, "porno": 40,
    "byobu": 40, "byōbu": 40, "folding screen": 40, "hanging scroll": 40,
    "handscroll": 40, "calligraphy": 40,
}

# Subjects that are not scenic wallpapers even though a keyword search matched
# them (sports events, talking-head explainers, vehicles, adult content, ...).
VIDEO_BAD_WORDS = {
    "fifa", "soccer", "football", "basketball", "baseball", "tennis", "hockey",
    "olympics", "world cup", "ceremony", "victory", "parade", "protest",
    "rally", "racing", "motorsport", "nascar", "locomotive", "steam locomotive",
    "airport", "airplane", "aircraft", "ambulance", "hospital", "police",
    "fire truck", "press conference", "conference", "interview", "speech",
    "lecture", "presentation", "meeting", "wedding", "concert", "music video",
    "tutorial", "explainer", "animation", "animated", "simulation", "gameplay",
    "video game", "minecraft", "software", "codec test", "screencast",
    "screen recording", "webcam", "dashcam", "masturbation", "nipple",
    "orgasm", "porn", "porno", "xxx", "atv", "speedboat", "truck", "bus",
    "train", "subway", "tram",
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
    if cand.is_video:
        # 1080p landscape videos already earned the aspect bonus above; give
        # live clips a small boost so they are not drowned out by prints.
        score += 2
        if cand.audio:
            score += 1
    return round(score, 2)


def _video_ok(cand: Candidate, *, min_aspect: float = DEFAULT_MIN_ASPECT) -> bool:
    if not cand.image_url.startswith("https://"):
        return False
    if not cand.title or not re.search(r"[A-Za-z]", cand.title):
        return False
    if cand.license not in lib.LICENSES:
        return False
    if not cand.width or not cand.height:
        return False
    if cand.width < MIN_VIDEO_WIDTH or cand.height < MIN_VIDEO_HEIGHT:
        return False
    aspect = cand.width / cand.height
    if aspect < MIN_VIDEO_ASPECT or aspect > MAX_ASPECT:
        return False
    if not cand.duration or cand.duration < MIN_VIDEO_DURATION or cand.duration > MAX_VIDEO_DURATION:
        return False
    if is_excluded(cand):
        return False
    text = _text_of(cand)
    if any(_has_word(text, word) for word in VIDEO_BAD_WORDS):
        return False
    return True


def is_suitable(cand: Candidate, *, min_width: int = DEFAULT_MIN_WIDTH,
                min_aspect: float = DEFAULT_MIN_ASPECT) -> bool:
    if cand.is_video:
        return _video_ok(cand, min_aspect=min_aspect)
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
    text = re.sub(r"\.(?:jpe?g|png|webp|tiff?|gif|webm|ogv|ogm|mp4|mpe?g|mov|mkv|m4v)$",
                  "", text, flags=re.I)
    text = text.replace("_", " ")
    # Drop a leading CJK title when an English title follows it, e.g.
    # "冨嶽三十六景 東海道金谷の不二-Fuji Seen from Kanaya on the Tōkaidō".
    text = re.sub(r"^[\u3000-\u9fff\uac00-\ud7af][\u3000-\u9fff\uac00-\ud7af\s：:・、。．\-—]*"
                  r"(?=[A-Za-z])", "", text)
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
    if re.fullmatch(r"\[?\d+\]?", first):
        # Commons sometimes fills the Artist field with a bare reference marker.
        first = ""
    if len(first) > 58:
        first = first[:55].rstrip() + "..."
    return first or "Unknown artist"


def video_title(raw: str) -> str:
    """Turn a Commons video file name into a tidy wallpaper title."""
    text = re.sub(r"^File:", "", (raw or "").strip(), flags=re.I)
    text = re.sub(r"\.(?:webm|ogv|ogm|mp4|mpe?g|mov|mkv|m4v)$", "", text, flags=re.I)
    text = text.replace("_", " ")
    # Break CamelCase file names like FluffySnowfallByFence into words.
    text = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", text)
    text = _WS.sub(" ", text).strip()
    title = clean_title(text)
    # Drop trailing technical date / id suffixes.
    title = re.sub(r"\s*-\s*[A-Za-z]+\d+(?=\s|$)", "", title)
    title = re.sub(r"\s+(?:19|20)\d{2}-\d{1,2}-\d{1,2}$", "", title)
    title = re.sub(r"\s+(?=[A-Za-z0-9_-]{11}$)(?=.*[A-Z])(?=.*[a-z])(?=.*\d)[A-Za-z0-9_-]{11}$",
                   "", title)
    title = _WS.sub(" ", title).strip(" ,;:-")
    return title or "Untitled Video"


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


_COMMONS_MIN_INTERVAL = 0.4
_commons_last_call = 0.0


def _commons_api(params: dict) -> list[dict]:
    """Call the Commons action API and return ``query.pages``, retrying errors."""
    global _commons_last_call
    base = {"action": "query", "format": "json", "formatversion": "2"}
    url = COMMONS_API + "?" + urllib.parse.urlencode({**base, **params})
    last_error = "unknown error"
    for attempt in range(4):
        # Space calls out a little so CirrusSearch does not answer "too busy".
        wait = _COMMONS_MIN_INTERVAL - (time.monotonic() - _commons_last_call)
        if wait > 0:
            time.sleep(wait)
        data = http_json(url)
        _commons_last_call = time.monotonic()
        if isinstance(data, dict) and data.get("error"):
            err = data["error"]
            last_error = str(err.get("info") or err.get("code") or "API error")
            if "too busy" in last_error.lower() or "rate" in last_error.lower():
                time.sleep(2.5 * (attempt + 1))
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
# Source: Wikimedia Commons live videos (public domain / CC0)
# ---------------------------------------------------------------------------

def _pick_video_derivative(derivatives: list[dict] | None, duration: float, *,
                           max_bytes: int = MAX_VIDEO_BYTES) -> dict | None:
    """Pick the best browser-friendly VP9 WebM derivative that fits the size cap.

    Commons originals are often 70-250 MB, so live wallpapers always use a
    transcoded derivative. 1080p is preferred; the estimated size comes from
    the derivative's bandwidth and the clip duration.
    """
    best: dict | None = None
    best_rank: tuple | None = None
    for derivative in derivatives or []:
        if not isinstance(derivative, dict):
            continue
        src = str(derivative.get("src") or "")
        key = str(derivative.get("transcodekey") or "")
        mime = str(derivative.get("type") or "").lower()
        if not src.startswith("https://"):
            continue
        if not (key.lower().endswith(".vp9.webm")
                or (mime.startswith("video/webm") and src.lower().endswith(".webm"))):
            continue
        if "vp9" not in " ".join([key, mime, src]).lower():
            continue
        width = int(derivative.get("width") or 0)
        height = int(derivative.get("height") or 0)
        if width < MIN_VIDEO_WIDTH or height < MIN_VIDEO_HEIGHT or not height:
            continue
        aspect = width / height
        if aspect < MIN_VIDEO_ASPECT or aspect > MAX_ASPECT:
            continue
        try:
            bandwidth = float(derivative.get("bandwidth") or 0)
        except (TypeError, ValueError):
            bandwidth = 0.0
        estimate = bandwidth * duration / 8.0 if bandwidth > 0 and duration > 0 else 0.0
        if estimate > max_bytes:
            continue
        # Prefer streams at or below 1080p, then the widest, then the smallest.
        rank = (1 if width <= 1920 else 0,
                width if width <= 1920 else -width,
                -estimate)
        if best_rank is None or rank > best_rank:
            best_rank = rank
            best = {"src": src, "width": width, "height": height,
                    "bandwidth": bandwidth, "est_bytes": int(estimate),
                    "transcodekey": key}
    return best


def _commons_video_candidates(pages: list[dict], *, query: str = "") -> list[Candidate]:
    out: list[Candidate] = []
    for page in pages:
        info = page.get("videoinfo") or []
        if not info:
            continue
        vi = info[0]
        mime = str(vi.get("mime") or "")
        if not mime.startswith("video/"):
            continue
        meta = vi.get("extmetadata") or {}
        lic_raw = _strip_html(str((meta.get("LicenseShortName") or {}).get("value") or ""))
        if not _PD_LICENSE_RE.search(lic_raw):
            continue
        lic = "CC0-1.0" if re.search(r"cc0", lic_raw, re.I) else "Public Domain"
        try:
            duration = float(vi.get("duration") or 0)
        except (TypeError, ValueError):
            duration = 0.0
        if duration < MIN_VIDEO_DURATION or duration > MAX_VIDEO_DURATION:
            continue
        page_w = int(vi.get("width") or 0)
        page_h = int(vi.get("height") or 0)
        if page_w and page_h:
            aspect = page_w / page_h
            if aspect < MIN_VIDEO_ASPECT or aspect > MAX_ASPECT:
                continue
        derivative = _pick_video_derivative(vi.get("derivatives"), duration)
        if derivative is None:
            continue
        title_raw = _WS.sub(" ", str(page.get("title") or "")).strip()
        title = video_title(title_raw)
        artist = clean_artist(_strip_html(str((meta.get("Artist") or {}).get("value") or "")))
        if artist and title.lower().endswith(" - " + artist.lower()):
            title = title[: -len(artist) - 3].rstrip(" ,;:-")
        date = _strip_html(str((meta.get("DateTimeOriginal") or {}).get("value") or ""))
        date = re.sub(r"\s*date\s+QS:P.*$", "", date, flags=re.I)
        date = re.sub(r"^(?:Taken on|before)\s+", "", date, flags=re.I).strip()
        date = re.split(r",?\s+\d{1,2}:\d{2}", date)[0].strip(" ,")
        if len(date) > 48:
            date = date[:45].rstrip() + "..."
        desc = _strip_html(str((meta.get("ImageDescription") or {}).get("value") or ""))[:300]
        extra = ["public-domain", "live", "video", "wikimedia"]
        if "time-lapse" in title_raw.lower() or "timelapse" in title_raw.lower():
            extra.append("time-lapse")
        out.append(Candidate(
            source="live",
            source_id=str(page.get("pageid") or hashlib.sha1(title_raw.encode()).hexdigest()[:16]),
            title=title,
            artist=artist,
            date=date,
            license=lic,
            license_url="https://creativecommons.org/publicdomain/zero/1.0/"
            if lic == "CC0-1.0" else "https://creativecommons.org/publicdomain/mark/1.0/",
            source_page=str(vi.get("descriptionurl") or ""),
            image_url=str(derivative["src"]),
            width=int(derivative["width"]),
            height=int(derivative["height"]),
            tags=_derived_tags(title, artist, extra),
            provider="Wikimedia Commons",
            description=desc,
            query=query,
            kind="video",
            duration=duration,
        ))
    return out


_VIDEO_PROPS = "url|size|mime|extmetadata|derivatives|dimensions"


def _commons_video_category(profile: dict, page: int = 1, limit: int = 50) -> list[Candidate]:
    category = str(profile.get("category") or "").strip()
    if not category:
        category = str(profile.get("query") or "").strip()
    if not category:
        return []
    if not category.lower().startswith("category:"):
        category = "Category:" + category
    pages = _commons_api({
        "generator": "categorymembers",
        "gcmtitle": category,
        "gcmtype": "file",
        "gcmnamespace": "6",
        "gcmlimit": str(min(max(limit, 1), 50)),
        "prop": "videoinfo",
        "viprop": _VIDEO_PROPS,
    })
    return _commons_video_candidates(pages, query=category)


def _commons_video_search(profile: dict, page: int = 1, limit: int = 40) -> list[Candidate]:
    query = str(profile.get("query") or "").strip()
    if not query:
        return []
    offset = max(0, (max(1, page) - 1) * min(max(limit, 1), 50))
    pages = _commons_api({
        "generator": "search",
        "gsrsearch": query + " filetype:video",
        "gsrnamespace": "6",
        "gsrlimit": str(min(max(limit, 1), 50)),
        "gsroffset": str(offset),
        "prop": "videoinfo",
        "viprop": _VIDEO_PROPS,
    })
    return _commons_video_candidates(pages, query=query)


def _commons_video_by_ids(pageids: list[str]) -> list[Candidate]:
    ids = [str(x).strip() for x in pageids if str(x).strip().isdigit()]
    if not ids:
        return []
    pages = _commons_api({
        "pageids": "|".join(ids),
        "prop": "videoinfo",
        "viprop": _VIDEO_PROPS,
    })
    return _commons_video_candidates(pages, query="commons-video-id")


def _commons_video_by_titles(titles: list[str]) -> list[Candidate]:
    clean = []
    for title in titles:
        title = str(title).strip()
        if not title:
            continue
        if not title.lower().startswith("file:"):
            title = "File:" + title
        clean.append(title)
    if not clean:
        return []
    pages = _commons_api({
        "titles": "|".join(clean),
        "prop": "videoinfo",
        "viprop": _VIDEO_PROPS,
    })
    return _commons_video_candidates(pages, query="commons-video-title")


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
    "autumn": ("autumn", "maple"),
    "festival": ("festival", "lantern", "firework", "fireworks"),
    "ukiyo-e": ("hiroshige", "hokusai", "ukiyo", "woodblock", "print"),
    "japan": ("japan", "japanese", "edo", "kyoto", "tokyo", "fuji", "hiroshige", "hokusai"),
    "waterfall": ("waterfall", "waterfalls", "putous", "cascade"),
    "clouds": ("cloud", "clouds", "overcast", "sky"),
    "storm": ("storm", "storms", "lightning", "thunder", "thunderstorm", "tornado"),
    "volcano": ("volcano", "volcanic", "lava", "eruption", "erupting", "kilauea",
                "mauna loa", "old faithful", "geyser"),
    "desert": ("desert", "dune", "dunes"),
    "aurora": ("aurora", "borealis", "northern lights"),
    "beach": ("beach", "shore", "coast", "breakwater", "harbour", "harbor"),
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
    if source == "live":
        if profile.get("category"):
            return _commons_video_category(profile, page, limit=50)
        return _commons_video_search(profile, page, limit=40)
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


def video_suffix(data: bytes) -> str | None:
    """Return the container suffix for WebM/MP4 bytes, or None."""
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return ".webm"
    if len(data) >= 12 and data[4:8] == b"ftyp":
        return ".mp4"
    return None


def remote_audio_audible(url: str, *, timeout: int = 60,
                         probe_bytes: int = 2_300_000) -> bool | None:
    """Check a video URL for audible sound using only a byte-range sample.

    Returns True/False, or None when ffprobe/ffmpeg are unavailable or the
    sample could not be analysed (caller then falls back to the full check).
    """
    if not (shutil.which("ffprobe") and shutil.which("ffmpeg")):
        return None
    tmp_dir = Path(tempfile.mkdtemp(prefix="wicked-audio-"))
    try:
        try:
            data = http_get(url, timeout=timeout, max_bytes=probe_bytes,
                            headers={"Range": f"bytes=0-{probe_bytes - 1}"})
        except Exception:
            return None
        if not data:
            return None
        sample = tmp_dir / "sample.webm"
        sample.write_bytes(data)
        return lib.media_has_audible_sound(sample)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def prepare_video(data: bytes, candidate: Candidate, dest: Path) -> dict:
    """Validate downloaded live-video bytes and write them to *dest*.

    Uses ffprobe to read the real dimensions, duration and audio stream, then
    checks the audio track with ffmpeg for audible (non-silent) sound.
    """
    suffix = video_suffix(data)
    if suffix is None:
        raise ScanError("download is not a WebM/MP4 video")
    if len(data) > MAX_VIDEO_BYTES:
        raise ScanError(f"video is too large ({len(data) // (1024 * 1024)} MB)")
    if len(data) < 100_000:
        raise ScanError("video file is suspiciously small")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    info = lib.probe_media(dest)
    width = int((info or {}).get("width") or candidate.width or 0)
    height = int((info or {}).get("height") or candidate.height or 0)
    duration = float((info or {}).get("duration") or candidate.duration or 0.0)
    if width < MIN_VIDEO_WIDTH or height < MIN_VIDEO_HEIGHT:
        raise ScanError(f"video is only {width}x{height}")
    aspect = width / height if height else 0
    if aspect < MIN_VIDEO_ASPECT or aspect > MAX_ASPECT:
        raise ScanError(f"video aspect {aspect:.2f} is not wallpaper-shaped")
    if duration < MIN_VIDEO_DURATION or duration > MAX_VIDEO_DURATION:
        raise ScanError(f"video duration {duration:.1f}s is outside the allowed range")
    audible = lib.media_has_audible_sound(dest)
    audio = audible is True
    return {"width": width, "height": height, "duration": duration,
            "audio": audio, "audio_checked": audible is not None,
            "suffix": suffix, "size": len(data)}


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
                  timeout: int = 90, require_audio: bool = False,
                  log=print) -> dict | None:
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
        extra = f", {cand.duration:.1f}s live video" if cand.is_video else ""
        log(f"[dry-run] would add {slug}: {cand.title} - {cand.artist} "
            f"({cand.width}x{cand.height}{extra}, {cand.license})")
        return {"slug": slug, "candidate": cand.to_dict(), "dry_run": True}

    if require_audio and cand.is_video:
        # Cheap byte-range pre-check so silent clips are skipped without
        # downloading the whole video first.
        audible = remote_audio_audible(cand.image_url)
        if audible is False:
            state["seen"][key] = {"slug": None, "title": cand.title,
                                  "status": "rejected", "source": cand.source,
                                  "source_id": cand.source_id, "kind": "video",
                                  "note": "curated out: silent (require-audio)",
                                  "added": _now()}
            log(f"  skipped {cand.title}: no audible sound")
            return None

    if not _has_pillow():
        raise ScanError("Pillow is required to make real wallpaper previews: pip install pillow")

    tmp_dir = Path(tempfile.mkdtemp(prefix="wicked-scan-"))
    try:
        url = resolve_image_url(cand, min_width=min_width)
        log(f"  downloading {cand.title} [{cand.source}:{cand.source_id}] ...")
        artist = clean_artist(cand.artist)
        date_bit = f" ({cand.date})" if cand.date else ""
        audio = False
        duration = 0.0
        if cand.is_video:
            if cand.source != "live":
                raise ScanError(f"video candidate from unsupported source {cand.source}")
            data = http_get(url, timeout=max(timeout, 120), max_bytes=MAX_VIDEO_BYTES)
            video_path = tmp_dir / "video.bin"
            meta = prepare_video(data, cand, video_path)
            width, height = int(meta["width"]), int(meta["height"])
            duration = float(meta["duration"])
            audio = bool(meta["audio"])
            media_path = tmp_dir / ("video" + meta["suffix"])
            video_path.replace(media_path)
            if audio:
                sound_bits = ("Plays with real ambient sound: turn on 'Play sound' in "
                              "the wallpaper settings (loops silently until then).")
            else:
                sound_bits = "Loops silently (no audible sound track)."
            desc = (f"{cand.title} by {artist}{date_bit}. Real public-domain live video "
                    f"from {cand.provider}, shared under {cand.license}. {sound_bits}")
            tags = list(cand.tags) + ["live", "video",
                                      "with-sound" if audio else "silent"]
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
                "Kind": "video",
                "Duration": round(duration, 1),
                "Audio": "yes" if audio else "no",
            }
        else:
            data = http_get(url, timeout=timeout, max_bytes=MAX_DOWNLOAD_BYTES,
                            headers=AIC_HEADERS if cand.source == "artic" else None)
            raw_path = tmp_dir / "download.bin"
            raw_path.write_bytes(data)
            image_path = tmp_dir / "image.jpg"
            width, height, suffix = prepare_image(data, min_width, min_aspect, image_path)
            if suffix != ".jpg":
                image_path = tmp_dir / ("image" + suffix)
            media_path = image_path
            desc = (f"{cand.title} by {artist}{date_bit}. Real public-domain artwork from "
                    f"{cand.provider}, shared under {cand.license}.")
            tags = list(cand.tags)
            if cand.source == "artic":
                for t in ("museum-art", "woodblock" if "print" in " ".join(tags) else "fine-art"):
                    if t not in tags:
                        tags.append(t)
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

        area = width * height
        tags = list(dict.fromkeys(lib.normalize_tags(tags)))[:12]
        if cand.is_video:
            # Keep the live markers even if a noisy title filled the tag list.
            for marker in ("live", "video"):
                if marker not in tags:
                    tags = [marker] + tags[:-1]
        dest = root / slug
        if dest.exists():
            raise ScanError(f"{dest} already exists")
        wrap_kwargs = {"has_audio": audio} if cand.is_video else {}
        lib.wrap_media(
            media_path, dest,
            title=cand.title[:80],
            author=artist[:60],
            desc=desc[:400],
            tags=tags or ["community", "public-domain"],
            license=cand.license,
            contact=cand.source_page or REPO_URL,
            preview_source=media_path,
            extra_info={"Source": source_info},
            **wrap_kwargs,
        )
        problems = lib.validate_folder(dest)
        if problems:
            shutil.rmtree(dest, ignore_errors=True)
            raise ScanError("validation failed: " + "; ".join(problems))
        if not lib.is_trusted_media_submission(dest):
            shutil.rmtree(dest, ignore_errors=True)
            raise ScanError("wrapped wallpaper is not recognised as trusted media")
        seen_entry = {
            "slug": slug, "title": cand.title, "status": "added",
            "added": _now(), "source": cand.source, "source_id": cand.source_id,
            "license": cand.license, "width": width, "height": height,
        }
        if cand.is_video:
            seen_entry.update({"kind": "video", "duration": round(duration, 1),
                               "audio": audio})
        state["seen"][key] = seen_entry
        state["titles"][title_key] = slug
        if cand.is_video:
            log(f"  added {slug} ({width}x{height}, {duration:.1f}s, "
                f"{'with sound' if audio else 'silent'})")
        else:
            log(f"  added {slug} ({width}x{height}, {area / 1e6:.1f} MP)")
        result = {"slug": slug, "candidate": cand.to_dict(), "width": width, "height": height}
        if cand.is_video:
            result.update({"kind": "video", "duration": round(duration, 1), "audio": audio})
        return result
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
    return {"artic": 0.25, "openverse": 1.5, "commons": 0.5,
            "live": 0.5}.get(profile.get("source", ""), 0.5)


def _fetch_profile_pool(profile: dict, start_page: int, pages: int,
                        log=print) -> tuple[list[Candidate], int]:
    pool: list[Candidate] = []
    last_page = start_page
    if profile.get("source") == "live":
        # Live profiles are Commons categories with a single 50-file page.
        pages = 1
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
             require_audio: bool = False, log=print) -> list[dict]:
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
            profile_min_score = float(profile.get("min_score", min_score))
            eligible = _ranked_eligible(pool, seen=used_keys, titles=state.get("titles", {}),
                                        min_width=min_width, min_aspect=min_aspect,
                                        min_score=profile_min_score)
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
                                                min_score=profile_min_score)
                if not eligible:
                    continue
            cand = eligible[0]
            used_keys.add(cand.key)
            result = add_candidate(cand, root=root, state=state, min_width=min_width,
                                   min_aspect=min_aspect, dry_run=dry_run,
                                   require_audio=require_audio, log=log)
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
                                         min_score=profile_min_score)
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
    for name in ("artic", "openverse", "commons", "live"):
        print(f"  {name:10s} {SOURCE_LABELS[name]}")
        for profile in SOURCE_PROFILES[name]:
            label = profile.get("category") or profile.get("query")
            print(f"      - {label!r}")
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
        extra = f" [{c.duration:.0f}s live]" if c.is_video else ""
        print(f"{score_candidate(c):>6}  {size:>10}  {c.license:<12}  {c.key:<18}  "
              f"{c.title} - {c.artist}"
              + (f" ({c.date})" if c.date else "") + extra)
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
        if args.source not in ("commons", "live", "all"):
            print("ERROR: --id is supported for Wikimedia Commons (--source commons or "
                  "--source live for videos)", file=sys.stderr)
            return 2
        is_live = args.source == "live"
        print("Fetching specific Wikimedia Commons file(s) ...")
        added = []
        for cid in args.id:
            cid = str(cid).strip()
            if is_live:
                cands = (_commons_video_by_ids([cid]) if cid.isdigit()
                         else _commons_video_by_titles([cid]))
            else:
                cands = _commons_by_ids([cid])
            for cand in cands:
                result = add_candidate(cand, root=root, state=state,
                                       min_width=args.min_width, min_aspect=args.min_aspect,
                                       dry_run=args.dry_run,
                                       require_audio=bool(is_live and getattr(args, "require_audio", False)),
                                       log=print)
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
    require_audio = bool(getattr(args, "require_audio", False))
    if require_audio:
        profiles = [p for p in profiles if p.get("source") == "live"]
        if not profiles:
            print("ERROR: --require-audio only applies to live video sources (use --source live).",
                  file=sys.stderr)
            return 2
    if args.name:
        profiles = [dict(p, name=args.name) for p in profiles]
    # Explicit add starts from page 1 unless the user asked for a specific page.
    if args.page and args.page > 1:
        for p in profiles:
            state.setdefault("cursors", {})[p["name"]] = args.page
    print(f"Scanning {', '.join(SOURCE_LABELS[p['source']] for p in profiles)} ...")
    added = discover(profiles, count=args.count, root=root, state=state,
                     min_width=args.min_width, min_aspect=args.min_aspect,
                     dry_run=args.dry_run, min_score=args.min_score,
                     require_audio=require_audio, log=print)
    if not args.dry_run:
        save_state(state_path, state)
    print(f"Done: {len(added)} wallpaper(s) "
          + ("would be added." if args.dry_run else "added."))
    if not args.dry_run:
        _maybe_refresh_site(args, len(added))
    return 0


def cmd_auto(args) -> int:
    profiles = profiles_for(args.source, None)
    require_audio = bool(getattr(args, "require_audio", False))
    if require_audio:
        profiles = [p for p in profiles if p.get("source") == "live"]
        if not profiles:
            print("ERROR: --require-audio only applies to live video sources (use --source live).",
                  file=sys.stderr)
            return 2
    root = Path(args.root)
    root.mkdir(parents=True, exist_ok=True)
    state_path = Path(args.state) if args.state else root / "scanner-state.json"
    state = load_state(state_path)
    print(f"Auto scanner: {len(profiles)} search profile(s), looking for up to {args.count} "
          f"new public-domain wallpaper(s) ...")
    added = discover(profiles, count=args.count, root=root, state=state,
                     min_width=args.min_width, min_aspect=args.min_aspect,
                     dry_run=args.dry_run, min_score=args.min_score,
                     require_audio=require_audio, log=print)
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
                        choices=["artic", "openverse", "commons", "live", "all"])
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
    store.add_argument("--require-audio", action="store_true",
                       help="only add live videos with audible sound; silent clips are "
                            "skipped after a cheap byte-range audio check")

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

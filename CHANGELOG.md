# Changelog

## Unreleased

### Added
- Scanner `--require-audio` flag (for `auto`/`add` with live videos): checks a
  video's audio track from a 2.3 MB byte-range sample (`remote_audio_audible`)
  and skips silent clips without downloading them fully; silent candidates are
  recorded as `rejected` with a `require-audio` note. `--source all` narrows to
  live profiles when the flag is set. The scanner workflow accepts a
  `require_audio` input and scheduled runs also add one live video with sound.
- Bulk CC0 live-video pool: the `live` scanner source now searches Wikimedia
  Commons structured data for CC0 videos (`haswbstatement:P275=Q6938433`) across
  25 scenic keywords (sunset, sunrise, waterfall, rain, snow, forest, clouds,
  storm, aurora, night sky, lake, ocean, beach, river, stream, creek, fog,
  mountain, desert, volcano, canyon, aerial, flowers, moon, wind), interleaved
  with 31 vetted scenic categories (including `Videos of lightning`,
  `Time-lapse videos of sunsets`, `Videos of night`, `Videos from Kelowna` and
  `Videos from the Okanagan`). Non-scenic matches (sports, ceremonies,
  talking-head clips, vehicles, animations, adult content) are filtered out.
  Commons API calls are throttled and retried when CirrusSearch reports busy.
- 2 more curated live videos with sound from a `--require-audio` scan:
  Mojave Desert Sunset (letterbox bars cropped, ending fade trimmed, full
  1920x1080) and Morgenstimmung am Drachenberg 01. 4 non-scenic candidates
  (suburban street, NASA satellite animation with title card, dark night street
  with pedestrian, muddy pond macro) were curated out and marked `rejected`.
- 21 more curated live video wallpapers (20 with real sound, 1 silent):
  Glimpses of Lake Okanagan, Okanagan Lakeshore at Boyce-Gyro Beach, Southern
  view of Rattlesnake Island, Winter Maude Roxby Wetlands, Bigora Waterfall,
  Ocean in Sommaroy, Fern Canyon, River Eden Stream, Red Rock Canyon NCA,
  KLO Creek, Snow falls on evergreens, Fresh Powder at Gallagher's Canyon,
  Autumn Cattails at Sunset, Mule Deer foraging, Gulls on Sandbar, Dublin snow
  at Sean Heuston Bridge, Aerial freezing fog in the Okanagan Highlands,
  Okanagan Wila in freezing fog, Aerial Lake Okanagan snowfall, Cocoa Beach
  and Pier, and Blue Hour in Braeloch (silent). Fern Canyon's 3-second title
  card was trimmed. 11 non-scenic candidates (title-card intros, pillarboxed
  clip, crowded beaches, selfie framing, urban traffic, muddy creek) were
  curated out and recorded as `rejected` in `scanner-state.json`.
- Live video wallpapers (animated, with sound where available):
  `tools/wallpaper_scanner.py` gained a `live` source that finds public-domain /
  CC0 Wikimedia Commons videos in 31 scenic categories (waterfalls, sunsets,
  storms, clouds, oceans, snow, forests, deserts, volcanoes, rain, beaches,
  rivers, lakes, fog, glaciers, mountains, seas, lightning, night, Kelowna and
  the Okanagan), picks browser-friendly 1080p
  VP9 WebM derivatives under 20 MB, and verifies size/duration plus audible
  sound with ffprobe + ffmpeg `volumedetect`. Videos with sound are tagged
  `with-sound` and wrapped with a **Play sound** checkbox (default off) and
  volume slider; silent ones are tagged `silent`. Added 7 vetted live
  wallpapers: Athirapally Falls, Golden Sunset, Forster Breakwater and Beach,
  Fluffy Snowfall by Fence and Kullaojan Putous 7 (with sound), plus Aurora
  Borealis over Berlin and Mauna Loa Eruption time-lapse (silent).
- Wrapper v2 (`wicked-media-wrapper-2`) in `tools/community_lib.py`: canvas
  renderer now plays looping `<video>` wallpapers with optional sound
  (muted by default, unlocks sound on first click if autoplay is blocked).
  Legacy v1 picture folders remain trusted. Validator checks `sound` defaults
  to false and `volume` stays within 0-100. `community_entries` / `gallery.json`
  now include `kind` (`image`/`video`), `media` and `has_audio`.
- Community gallery: **Live video** / **With sound** / **Silent** badges,
  type filter (Pictures / Live video / Live video with sound), and a Type
  column in `docs/COMMUNITY.md`. Gallery downloader (`tools/get_wallpapers.py`)
  gained `--kind picture|video|video-sound` and live labels in `list`.
- Scanner workflow installs ffmpeg and accepts `source=live`.
  `scan-wallpapers.cmd`, `download-wallpapers.cmd`, `README.md`,
  `docs/ADD_ANIME_WALLPAPERS.md` and `community-wallpapers/README.md`
  document live video wallpapers and sound.
- Tests: wrapper v2 sound defaults/tamper rejection, legacy v1 trust, video
  gallery badges/filter, `--kind` filtering, scanner live suitability,
  derivative selection, Commons video metadata, audio detection and wrapped
  video add, bulk CC0 live profiles interleaving, non-scenic video
  rejection, Commons busy retry; full suite 107 passed, 7 subtests passed.
- Gallery downloader: `tools/get_wallpapers.py` + `download-wallpapers.cmd`
  list/search the gallery catalog, download `.zip` downloads, validate and
  install wallpapers straight into `%LOCALAPPDATA%\Wicked Wallpaper\Library\wallpapers`
  (`--install`), with `--all`, `--slug`, `--search`, `--tag`, `--provider`,
  `--limit`, `--extract`, `--replace`, `--dry-run` and `--offline` options.
- Community gallery: source/provider filter dropdown and a **Random wallpaper**
  button that jumps to a random visible pick. Tests in
  `tests/test_get_wallpapers.py`; full suite 91 passed, 7 subtests passed.
- Wallpaper scanner: `tools/wallpaper_scanner.py` + `scan-wallpapers.cmd`
  find and add real public-domain / CC0 wallpapers from the Art Institute of
  Chicago (Hiroshige/Hokusai prints), Wikimedia Commons and Openverse with
  quality scoring, resolution/aspect checks, title dedupe and
  `community-wallpapers/scanner-state.json`. Added wallpapers keep a `Source`
  attribution block in `LivelyInfo.json`, gallery cards show an **Original
  artwork** link, and `tools/community.py` exposes source metadata in
  `gallery.json` / `docs/COMMUNITY.md`.
- Scheduled auto-growth: `.github/workflows/scanner.yml` runs the scanner
  weekly (and on demand), validates, commits new wallpapers + state and
  redeploys GitHub Pages. Seeded `community-wallpapers/` with 22 curated real
  wallpapers (19 museum prints + CC0 photos of Kyoto, Mount Fuji and aurora).
- Tests: `tests/test_scanner.py` (offline scanner/source/metadata/gallery
  tests); full suite 83 passed, 7 subtests passed.
- Wallpaper pack 9 - Anime Nights (8 new, 55 bundled total): Lantern
  Festival, Moon Rabbit Garden, Rainy Ramen, Seaside Train, Kitsune Path,
  Starlit Library, Firefly River and Snowy Onsen. Original self-contained
  HTML/Canvas scenes with synthesized WebAudio ambience, off by default,
  packaged as `Bundle/wallpapers/9.zip` from `wallpapers9-src/`.
- Community wallpapers: `community-wallpapers/` folder, validator, trusted
  picture/video wrapper (Fit/Zoom/Pan/Rotate, never loses the picture
  off-screen), `tools/community.py` (`wrap`, `submit`, `validate`,
  `build-site`, `check-pr`), `upload-wallpaper.cmd`, public gallery site
  with searchable previews and downloadable zips, and
  `.github/workflows/community.yml` which validates pull requests, auto-
  merges trusted picture/video uploads, and publishes the gallery to GitHub
  Pages. Custom-code submissions get the `needs-review` label.
- Docs: `docs/ADD_ANIME_WALLPAPERS.md` (download/extract/add your own/share),
  `docs/COMMUNITY.md` (auto-generated community index),
  `community-wallpapers/README.md`.
- Repo setup: enabled GitHub Pages (Actions source), auto-merge, and a
  repository Actions policy allowing `pull_request_target` for the community
  workflow on public repos; PR checkout is data-only and guarded with
  `allow-unsafe-pr-checkout: true`.
- Build fix: `tools/build_bundle.ps1` trims quotes/whitespace/trailing
  slashes from `-OutDir`, and `Lively.csproj` passes trimmed output paths to
  all pack targets plus a new `BuildWallpaperPack9` target.
- No-Visual-Studio distribution: GitHub Actions build workflow
  (docs/github-workflow-build.yml) compiles the Windows app on GitHub
  and uploads a ready-to-run zip; tags publish it as a Release download.
  See docs/DOWNLOAD.md.
- Wallpaper pack 8 (6 new, 47 bundled total): Winter Village, Neon Rain
  City, Sakura River, Space Station, Desert Dunes, Code Waterfall —
  original scenes with synthesized ambience off by default and the
  performance governor in each.
- Setup sharing (tools/share_setup.py): export/import scheduler
  profiles, playlist picks/loop mode and governor settings as one small
  JSON file; paths and personal settings never included.
- Playlist multi-pick + loop modes: pick multiple wallpapers to rotate
  (`--playlist-add "Sakura Shrine,Neon Arcade"`, `--playlist-remove`,
  `--playlist-clear`) and loop forever, play once then stop, or ping-pong
  back/forth (tray Loop menu, `--playlist-loop`).
- Sizing/zoom expansion: Fit presets (fill screen, fit whole picture,
  stretch, original, cinematic 21:9, portrait center crop), Auto-fit
  correction (Auto always fills the full screen, no bars, leftover
  zoom/pan cleared), Overscan % slider, Sharpen slider, Scaling quality
  (bilinear/spline/lanczos). VLC player honors overscan too.
- Playlist rotation: cycle wallpapers every 5/15/30/60 minutes (or any
  1-1440 via CLI), shuffle or in-order, whole library or a chosen title
  list. Explicit toggle, off by default: tray Playlist Rotation menu,
  `--playlist true/false`, `--playlist-next`, `--playlist-interval N`.
- Creator Studio wallpapers now include a photosensitivity guard
  (caps speed/glow, honors prefers-reduced-motion), on by default.
- Widgets v2 (pack 7): Pomodoro timer, Countdown, Habits tracker and
  World Clock widgets, each toggleable in Customize, state saved locally.
- Creator Studio (tools/creator_studio.py): generate your own live
  wallpaper from 5 animated templates x 6 palettes in one command,
  governor included, safety-scanner clean.
- Gallery index (docs/GALLERY.md, tools/gallery_index.py): all 41
  bundled wallpapers/layers listed from the shipped sources.
- Wallpaper pack 6 (8 new, 38 bundled total): Weather Live (opt-in
  Open-Meteo, scene reacts to rain/snow/storm/fog), Now Playing
  (128-band visualizer + spinning disc), Train Window, Cyberpunk Alley,
  Dragon Sky, Hacker War Room, Aurora Lake, Neon Arcade — anime/hacker
  scenes with synthesized ambience, off by default.
- Performance governor: every pack 6 wallpaper has an FPS-cap slider and
  halve-on-battery toggle; app-level governor settings (toggle, off by
  default) with CLI `--fps 30` / `--fps off`.
- Settings backup/restore tool (tools/settings_backup.py): exports
  settings/app-rules/layout to one zip (never tokens), import keeps
  .pre-import copies and refuses foreign archives.
- Desktop Suite pack 5: taskbar magnification/auto-hide/icon size, quick
  settings, notification center, calendar popover, tray battery,
  pin/unpin + context menus, recent apps; 3D Files tools (largest,
  duplicates, bookmarks, type breakdown, report export, screenshot),
  minimap, type chips, age colors, ext:/newer:/older: search, fly-to.
- Wallpaper safety scanner (tools/wallpaper_safety.py): permission badges
  and risk verdicts for downloaded wallpapers.
- Scheduler toggle in the tray menu and CLI (--scheduler, --profile);
  off by default, never automatic.
- Scheduler + profiles: time-of-day rules (weekday Work, evening Chill,
  overnight Night Hacker, weekend Day), six built-in profiles pairing a
  wallpaper with volume/scaling/pause settings, and a low-battery
  override to Battery Saver. Off by default; evaluated every 30 seconds;
  only switches when the winning profile changes. See
  docs/SCHEDULER_PROFILES.md.
- Wicked Desktop Suite (pack 4, sources in `desktop-suite-src/`):
  Wicked Widgets (draggable glass clock/calendar/system/weather/notes/
  to-do/battery/visualizer), Wicked Desktop (custom icons + floating
  taskbar/dock with Start menu and search), Wicked 3D Files (interactive
  3D file city with hover-raise, search operators, city/orbit/galaxy
  layouts, read-only real-folder loading). Build tools generalized to
  multiple source packs; see docs/DESKTOP_SUITE.md.
- Sizing/zoom overhaul: fixed mpv scaler leaving the picture cropped when
  switching away from Uniform Fill; `Auto` now works and means crop-fill in
  every player (mpv, VLC, WMF, picture); fixed WMF receiving an invalid
  stretch value for Auto. New customize controls for video/GIF/picture
  wallpapers: Zoom, Pan left/right, Pan up/down, Align, Crop amount and
  Rotate. New controls now merge into existing saved wallpaper settings
  instead of only appearing for freshly added wallpapers.
- Wicked Essentials pack 3 (sources in `wallpapers-src/`, built into
  `Bundle/wallpapers/3.zip` at app build time): 12 new original wallpapers — Sakura Shrine, Neon City
  Rain, Galaxy Express, Lo-Fi Room (original anime-style scenes), Neon
  Horizon, Pulse Ring (audio visualizer), System Pulse (CPU/GPU/RAM/network),
  Daybreak Clock, Code Rain, Moonlit Tide, Constellation, Warp Field.
  Seven include optional synthesized ambient sound (off by default).
  Expanded with 12 more, all with sound: Sky Islands, Sunset Rooftop,
  Spirit Forest, Mecha Hangar (anime-style), Hacker Terminal, Hacker
  Globe, Circuit Pulse, Glitch Wave (hacker), Fireplace, Thunderstorm,
  Aquarium, Snowfall Cabin — including new fire-crackle, thunderstorm,
  birdsong, bubble and keyboard-click ambience. Pack 3 is 24 wallpapers;
  30 bundled in total.
- Added `tools/build_bundle.py` (+ tests) to package `wallpapers-src/` into
  the next numbered bundle, and `docs/WALLPAPER_AUTHORING.md` documenting
  the property/audio/system-information wallpaper APIs.
- README: fixed bundled-pack path, replaced upstream Lively download/support
  section (it sent users to the wrong app's installer and broken images).
- PRIVACY.md: issue link now points at WickedWallpaper.
- Added `tools/validate_wallpapers.py` + tests to validate bundle zips.

## 2026-12-17
- Wallpaper creation tools and background generators.
- Fixed WrappedImageWallpaper syntax errors; IsImported, WrappedImageFormats,
  PlaylistModel, keyboard shortcuts.

# Changelog

## Unreleased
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

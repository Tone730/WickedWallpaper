# Changelog

## Unreleased
- Sizing/zoom overhaul: fixed mpv scaler leaving the picture cropped when
  switching away from Uniform Fill; `Auto` now works and means crop-fill in
  every player (mpv, VLC, WMF, picture); fixed WMF receiving an invalid
  stretch value for Auto. New customize controls for video/GIF/picture
  wallpapers: Zoom, Pan left/right, Pan up/down, Align, Crop amount and
  Rotate. New controls now merge into existing saved wallpaper settings
  instead of only appearing for freshly added wallpapers.
- README: fixed bundled-pack path, replaced upstream Lively download/support
  section (it sent users to the wrong app's installer and broken images).
- PRIVACY.md: issue link now points at WickedWallpaper.
- Added `tools/validate_wallpapers.py` + tests to validate bundle zips.

## 2026-12-17
- Wallpaper creation tools and background generators.
- Fixed WrappedImageWallpaper syntax errors; IsImported, WrappedImageFormats,
  PlaylistModel, keyboard shortcuts.

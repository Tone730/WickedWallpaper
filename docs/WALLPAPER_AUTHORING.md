# Making Wicked wallpapers

Every bundled wallpaper is an original, self-contained web page. No build
step, no external assets, no network requests — which keeps the pack
CC0-1.0 and safe to redistribute. Please keep it that way: do not bundle
franchise anime art, characters, music or other copyrighted material.
Original anime-*style* scenes are welcome.

## Folder layout

Sources live in `wallpapers-src/<name>/` and each folder is a complete
Lively-compatible package:

| File | Purpose |
| --- | --- |
| `index.html` | Page shell with a full-screen `<canvas id="scene">` |
| `app.js` | The animation (plain JS, no dependencies) |
| `preview.png.b64` | Library thumbnail, base64 text (640×360) — decoded to `preview.png` at packaging time so sources stay text-only in Git |
| `LivelyInfo.json` | Title, author, description, tags, `Type: "web"` |
| `LivelyProperties.json` | Customize-panel controls (see below) |

## Customize-panel properties

`LivelyProperties.json` maps a property name to a control. Supported types
(from the player code): `slider` (`value`, `min`, `max`, `step`),
`dropdown` (`value` is the selected index, `items` the labels), `checkbox`
(boolean `value`), `textbox`, `color`, `file`, and `button`.

The app calls your page whenever a value changes, and once at load with the
saved values:

```js
window.livelyPropertyListener = (name, value) => {
  if (name === 'speed') settings.speed = Number(value) || 0;
  else if (name === 'palette') settings.palette = Number(value) || 0;
  else if (name === 'showStars') settings.showStars = !!value;
};
```

## Wallpaper API

These callbacks are provided by the WebView2/CefSharp players:

- `livelyPropertyListener(name, value)` — customize-panel changes (above).
- `livelyAudioListener(data)` — 128 FFT magnitudes (array of doubles) from
  system audio, when the user enables the audio visualizer for the
  wallpaper. See `wallpapers-src/pulse-ring/`. Always handle silence: if no
  data arrives, show a calm idle state instead of a frozen frame.
- `livelySystemInformation(json)` — a JSON string with `CurrentCpu`,
  `CurrentGpu3D`, `CurrentRamAvail` (MB), `TotalRam` (MB),
  `CurrentNetDown` / `CurrentNetUp` (bytes/sec), `NameCpu`, `NameGpu`,
  `NameNetCard`. See `wallpapers-src/system-pulse/`.
- `livelyWallpaperPlaybackChanged(json)` — playback paused/resumed
  (`IsPaused`). Pause your animation loop when paused; the app already
  pauses on fullscreen apps, battery and remote-desktop sessions.

## Ambient sound

Several pack-3 wallpapers include original synthesized ambience (rain,
ocean, wind chimes, synthwave, lo-fi chords) generated with WebAudio — no
audio files. The pattern, copied in each wallpaper that uses it:

- `ambientSound` checkbox, **default off** (a wallpaper must never start
  making noise uninvited) and a `soundVolume` slider.
- Create/resume the `AudioContext` only when the user turns it on.
- Route everything through one master gain + compressor, keep levels low,
  and fully stop oscillators/noise sources when toggled off.

## Performance rules

- Cap `devicePixelRatio` (the pack uses 1.5) and clamp frame `dt`.
- Honor `prefers-reduced-motion` by slowing ambient motion.
- Stop drawing while `document.hidden` or playback is paused.
- No `setInterval` animation loops; use `requestAnimationFrame`.

## Packaging a new pack

Bundles are numbered zips in `src/Lively/Lively/Bundle/wallpapers/`. On
first run or after an update the app extracts every bundle whose number is
greater than the user's installed bundle version, so **always use the next
number and never renumber or edit an old bundle** — existing users would
not receive the change.

Pack 3 builds automatically before the app build (`tools/build_bundle.ps1`,
wired into `Lively.csproj`, non-fatal if PowerShell is missing). By hand:

```powershell
python tools/build_bundle.py --check   # validate wallpapers-src/
python tools/build_bundle.py           # build the next numbered bundle
python tools/validate_wallpapers.py    # validate every bundle zip
python -m unittest discover -s tests   # tooling tests
```

Then update the wallpaper table in `README.md` and `CHANGELOG.md`.

## Sharing with the community

To share a picture, video or finished wallpaper folder with everyone, put it
in `community-wallpapers/<slug>/` with `tools/community.py submit` - see
[`ADD_ANIME_WALLPAPERS.md`](ADD_ANIME_WALLPAPERS.md). Pictures and videos are
wrapped by the trusted helper and auto-merged after validation; custom code
folders wait for maintainer review. Community wallpapers follow the same
self-contained, original, CC0-friendly rules as bundled packs, must keep
`ambientSound` default `false`, and are limited to 25 MB per media file
(40 MB per folder).

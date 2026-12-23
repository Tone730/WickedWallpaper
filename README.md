# Wicked Wallpaper

Wicked Wallpaper is a Windows live-wallpaper app built on
[Lively Wallpaper](https://github.com/lively-community/lively). It keeps Lively's
wallpaper engine — HTML/WebView2, video, GIF, application and game wallpapers,
screensavers, multi-monitor playback, command-line control and the wallpaper API —
and adds Wicked branding plus a curated, customizable wallpaper pack that installs
on first run.

- **License:** GPL-3.0. This is a derivative work of Lively Wallpaper; see
  [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for attribution and
  redistribution duties.
- **Bundled content:** 55 original, procedurally rendered HTML wallpapers and
  desktop layers across packs 1-9 plus the Wicked Desktop Suite under
  [`src/Lively/Lively/Bundle/wallpapers/`](src/Lively/Lively/Bundle/wallpapers/), released CC0-1.0.
  Pack 3 sources live in [`wallpapers-src/`](wallpapers-src/), pack 9 anime
  sound wallpapers in [`wallpapers9-src/`](wallpapers9-src/). See
  [`docs/ADD_ANIME_WALLPAPERS.md`](docs/ADD_ANIME_WALLPAPERS.md) to download,
  extract or add your own, and [`docs/WALLPAPER_AUTHORING.md`](docs/WALLPAPER_AUTHORING.md)
  for the format.
- **Community wallpapers:** share pictures, videos or full custom wallpapers
  through [`community-wallpapers/`](community-wallpapers/README.md); validated
  picture/video uploads auto-merge on GitHub and appear in the public gallery
  at [tone730.github.io/WickedWallpaper](https://tone730.github.io/WickedWallpaper/)
  (see [`docs/COMMUNITY.md`](docs/COMMUNITY.md)).
- **Wallpaper scanner:** [`tools/wallpaper_scanner.py`](tools/wallpaper_scanner.py)
  (and `scan-wallpapers.cmd`) automatically finds and adds real public-domain
  art, CC0 photos and **live video wallpapers** from the Art Institute of
  Chicago, Wikimedia Commons and Openverse. Live videos come from a growing
  list of scenic Commons categories **plus a bulk CC0 pool** (Commons
  structured-data `CC0` licence search across sunsets, waterfalls, rain, snow,
  oceans, forests and more), and include ones **with real ambient sound** (plus
  silent ones). They loop in the app with a **Play sound** toggle that defaults
  to off. The gallery was seeded with curated prints, photographs and live
  videos and keeps growing every week via
  [`.github/workflows/scanner.yml`](.github/workflows/scanner.yml).
- **Gallery downloader:** [`tools/get_wallpapers.py`](tools/get_wallpapers.py)
  (and `download-wallpapers.cmd`) lists, searches and downloads gallery
  wallpapers as `.zip`, and with `--install` drops them straight into the app
  library. Use `--kind picture|video|video-sound` to pick live wallpapers
  (with or without sound). The gallery page has a type filter, a source
  filter and a random wallpaper button.

## Download (no Visual Studio needed)

Grab `WickedWallpaper-win-x64.zip` from
[Releases](https://github.com/Tone730/WickedWallpaper/releases), unzip,
run `Lively.exe`. GitHub builds the app automatically on every push —
see [`docs/DOWNLOAD.md`](docs/DOWNLOAD.md).

## What Wicked adds

| Area | Change |
| --- | --- |
| Branding | Window title and title bar, package identity, tray text, log/data paths, About page attribution |
| Content | `Wicked Essentials` packs 1–3: 30 wallpapers including original anime-style scenes, hacker backgrounds, an audio visualizer, a system monitor and a live clock |
| Delivery | Versioned bundles (`Bundle/wallpapers/1.zip`, `2.zip`, ...) are installed into the library on first run or after an app update |
| Customization | Per-wallpaper sliders, palette dropdowns and toggles through `LivelyProperties.json` |
| Import / export | Drag-and-drop, file picker, URL, folder projects, and ZIP export (inherited from Lively) |

## Wallpapers

| Wallpaper | Style | Options |
| --- | --- | --- |
| Wicked Aurora | Polar aurora curtains over a dark horizon | Drift speed, intensity, glow, palette, stars |
| Nocturne Bloom | Luminous layered night flower | Bloom pulse, luminance, petal count, orbit drift, palette |
| Cinder Drift | Embers rising over a volcanic ridge | Ember density, wind, heat, palette, haze |
| Ion Tide | Interference waves like an electronic ocean | Tide speed, amplitude, glow, line count, palette |
| Glass Rain | Rain on a night window over city bokeh | Rain density, drop drift, city lights, streak glow, palette |
| Silk Dunes | Layered silk dunes in warm dusk light | Dune layers, fold speed, fold height, crest light, palette |
| Sakura Shrine | Anime-style shrine gate at dusk, falling petals | Petals, wind, sky, parallax, wind-chime sound |
| Neon City Rain | Anime-style neon city, rain, passing train | Rain, neon glow, palette, train, rain sound |
| Galaxy Express | Night train under the Milky Way, shooting stars | Stars, train speed, palette, lo-fi sound |
| Lo-Fi Room | Cozy anime room, window rain, lamp, sleeping cat | Rain, lamp warmth, palette, cat, lo-fi sound |
| Neon Horizon | Synthwave sun over a scrolling grid | Grid speed, glow, palette, stars, synthwave sound |
| Pulse Ring | Audio-reactive visualizer (ring / bars / wave) | Sensitivity, style, palette, mirror |
| System Pulse | Live CPU / GPU / RAM gauges + network speeds | Palette, network, hardware names |
| Daybreak Clock | Clock over a sky that follows your time of day | 12/24-hour, seconds, date, sky mode |
| Code Rain | Falling glyph streams | Speed, density, palette, trails, rain sound |
| Moonlit Tide | Layered ocean swells under a glowing moon | Wave speed, swell, palette, moon, ocean sound |
| Constellation | Interactive star map that links to your cursor | Density, link distance, speed, palette |
| Warp Field | Starfield at warp, steer with your cursor | Warp speed, density, palette, steering |
| Sky Islands | Anime floating islands, waterfalls into clouds | Drift, clouds, sky, parallax, chime sound |
| Sunset Rooftop | Anime rooftop, fence, water tower, birds | Sky, birds, clouds, lo-fi sound |
| Spirit Forest | Ancient tree, god rays, fireflies | Fireflies, rays, palette, birdsong |
| Mecha Hangar | Giant robot, gantry lights, steam, glowing core | Palette, steam, lights, synthwave sound |
| Hacker Terminal | Self-typing terminal, hex dumps, sys bars | Typing speed, palette, scanlines, keyboard sound |
| Hacker Globe | Rotating wireframe globe, network arcs | Rotation, arcs, palette, lo-fi sound |
| Circuit Pulse | Energy pulses racing across a circuit board | Pulse speed, density, palette, synthwave sound |
| Glitch Wave | Neon waveform with RGB-split glitch slices | Glitch, speed, palette, synthwave sound |
| Fireplace | Stone fireplace, dancing flames, embers | Flame height, embers, palette, crackle sound |
| Thunderstorm | Driving rain and lightning over dark hills | Rain, lightning, palette, thunder sound |
| Aquarium | Fish, plants, bubbles and light rays | Fish, bubbles, palette, bubble sound |
| Snowfall Cabin | Warm cabin in falling snow, chimney smoke | Snowfall, palette, smoke, crackle sound |

### Wicked Desktop Suite (pack 4)

| Layer | What it does |
|---|---|
| Wicked Widgets | Draggable glass widgets: clock, calendar, system pulse, opt-in weather, notes, to-do, battery, visualizer |
| Wicked Desktop | Custom glass icons + floating taskbar/dock with Start menu, search, tray stats, clock |
| Wicked 3D Files | Interactive 3D file city: hover raises towers, search operators (`type:image`, `size:>10mb`), load a real folder read-only |

See [docs/DESKTOP_SUITE.md](docs/DESKTOP_SUITE.md) for controls, the
safety design (never hooks Explorer or the real taskbar), research notes
and the native-overlay roadmap.

### Pack 9 - Anime Nights (8 sound wallpapers)

| Wallpaper | Scene | Customize options |
| --- | --- | --- |
| Lantern Festival | Paper lanterns over a night canal | Speed, palette, lanterns, ambient sound (off by default) |
| Moon Rabbit Garden | Moonlit garden, rabbit, floating petals | Speed, palette, petals, ambient sound (off by default) |
| Rainy Ramen | Steaming ramen stall in rain | Speed, palette, rain, ambient sound (off by default) |
| Seaside Train | Coastal train at sunset | Speed, palette, waves, ambient sound (off by default) |
| Kitsune Path | Torii path with foxfire wisps | Speed, palette, foxfire, ambient sound (off by default) |
| Starlit Library | Cozy library, rain on window, floating books | Speed, palette, candles, ambient sound (off by default) |
| Firefly River | Fireflies and lotus lanterns on a dusk river | Speed, palette, fireflies, ambient sound (off by default) |
| Snowy Onsen | Snowy hot spring, red bridge, stone lanterns | Speed, palette, snowfall, ambient sound (off by default) |

Every pack 9 scene is an original self-contained HTML/Canvas wallpaper with
synthesized WebAudio ambience (no audio files). Sound is off until you enable
**Ambient sound** in Customize.

Wallpapers marked with a sound option include original synthesized ambience
(no audio files), off by default — enable it in the customize panel.

Each folder is a standalone Lively-compatible package (`LivelyInfo.json` +
`index.html` + `app.js` + `LivelyProperties.json` + `preview.png`). Add one with
**Add Wallpaper → Browse**, by dragging `index.html` into the window, or export it
again as a `.zip` from the library.

## Community wallpapers

Share your own wallpaper with everyone:

```powershell
python tools\community.py submit "C:\path\to\picture.png" --title "My Scene" --author "Me"
```

Pictures and videos are wrapped into self-contained wallpapers with Fit / Zoom /
Pan / Rotate controls and auto-merged on GitHub after validation; the community
gallery is rebuilt and published at
[tone730.github.io/WickedWallpaper](https://tone730.github.io/WickedWallpaper/).
Custom HTML/Canvas folders are validated too and wait for a maintainer review.
Step-by-step instructions (including how to download and extract existing
wallpapers) are in [`docs/ADD_ANIME_WALLPAPERS.md`](docs/ADD_ANIME_WALLPAPERS.md).

### Automatic wallpaper scanner

The library also grows itself with real public-domain artwork, CC0 photos and
public-domain **live video wallpapers** (no AI images): the gallery includes
Hiroshige/Hokusai museum prints, photographs of Kyoto, Mount Fuji and aurora
skies, plus looping live videos such as waterfalls, sunsets, beaches and
snowfall - several with real ambient sound.

```powershell
scan-wallpapers.cmd
# or:
python tools\wallpaper_scanner.py auto --source all --count 3
python tools\wallpaper_scanner.py auto --source live --count 10
```

Live videos are downloaded as browser-friendly 1080p VP9 WebM derivatives
(max 20 MB each), probed with ffprobe/ffmpeg to confirm size, duration and
whether they have audible sound, and wrapped with a **Play sound** checkbox
(default off) and volume slider. Silent videos are marked "Silent"; videos
with sound are marked "With sound".

The `live` source searches both vetted Commons categories (waterfalls, storms,
aurora, rain, snow, `Videos from Kelowna` / `Videos from the Okanagan` and
more) and a **bulk CC0 pool**: Commons files whose structured-data licence is
CC0 (`haswbstatement:P275=Q6938433`) combined with scenic keywords (sunset,
sunrise, waterfall, rain, snow, forest, clouds, storm, aurora, night sky,
lake, ocean, beach, river, stream, creek, fog, mountain, desert, volcano,
canyon, aerial, flowers, moon, wind). That pool has thousands of CC0 clips and
a high share of recent nature videos with real ambient sound. Non-scenic
matches (sports events, talking-head clips, vehicles, adult content) are
filtered out automatically.

To add only videos with audible sound, pass `--require-audio` (silent clips
are detected with a cheap 2.3 MB byte-range audio check and skipped without
downloading the whole file):

```powershell
python tools\wallpaper_scanner.py auto --source live --count 5 --require-audio
```

The scheduled workflow `.github/workflows/scanner.yml` adds up to 3 new
wallpapers every Monday (round-robin across museum art, Commons photos and
live videos) and redeploys the gallery. Added folders record their
museum/photo/video source in `LivelyInfo.json` and each gallery card links to
the original artwork. See the scanner section of
[`docs/ADD_ANIME_WALLPAPERS.md`](docs/ADD_ANIME_WALLPAPERS.md) for commands,
sources and curation rules.

### Download wallpapers into your library

The gallery at [tone730.github.io/WickedWallpaper](https://tone730.github.io/WickedWallpaper/)
now has a type filter (Pictures / Live video / Live video with sound), a
source filter (museum / photo collection) and a **Random wallpaper** button.
To pull a batch into the app in one command:

```powershell
download-wallpapers.cmd list
download-wallpapers.cmd get --search "snow" --limit 5 --install
download-wallpapers.cmd get --kind video-sound --install
download-wallpapers.cmd get --all --install
# or:
python tools\get_wallpapers.py get --provider "Wikimedia Commons" --install
```

`--install` validates each wallpaper and copies it to
`%LOCALAPPDATA%\Wicked Wallpaper\Library\wallpapers\<slug>`; zips are also kept
in `Downloads\WickedWallpapers`. Use `--replace` to reinstall existing ones.

## Building from source

The solution mixes SDK-style .NET projects with a legacy .NET Framework player, so
build with Visual Studio MSBuild rather than `dotnet build`:

```powershell
& "C:\Program Files\Microsoft Visual Studio\18\Community\MSBuild\Current\Bin\MSBuild.exe" `
  .\src\Lively\Lively.sln /p:Configuration=Release /p:Platform=x64 /restore /m /nologo
```

Outputs:

- Core + UI shell: `src/Lively/Lively/bin/x64/Release/net9.0-windows10.0.18362.0/`
- WinUI interface: `src/Lively/Lively.UI.WinUI/bin/x64/Release/net9.0-windows10.0.22621.0/`
- HTML player: `src/Lively/Lively.Player.WebView2/bin/x64/Release/`

For an unpackaged run, the core expects the interface in `plugins\UI` and the
WebView2 player in `plugins\webview2` under its own folder:

```powershell
$core = "src\Lively\Lively\bin\x64\Release\net9.0-windows10.0.18362.0"
New-Item -ItemType Directory -Force "$core\plugins\UI", "$core\plugins\webview2" | Out-Null
Copy-Item "src\Lively\Lively.UI.WinUI\bin\x64\Release\net9.0-windows10.0.22621.0\*" "$core\plugins\UI" -Recurse -Force
Copy-Item "src\Lively\Lively.Player.WebView2\bin\x64\Release\*" "$core\plugins\webview2" -Recurse -Force
Start-Process "$core\Lively.exe"
```

Settings, the wallpaper library and logs live in
`%LOCALAPPDATA%\Wicked Wallpaper\`.

## Download

Build from source (above) or grab a release from
[WickedWallpaper releases](https://github.com/Tone730/WickedWallpaper/releases)
when one is published. Do not download the upstream Lively installer expecting
Wicked branding or the bundled pack — that is a different app.

## Support

Bug reports and feature requests for Wicked Wallpaper:
[GitHub issues](https://github.com/Tone730/WickedWallpaper/issues).
For the upstream engine itself, see
[Lively Wallpaper](https://github.com/lively-community/lively) — Wicked is a
derivative work and keeps Lively's wallpaper engine, multi-monitor playback,
command-line control and wallpaper API.

## License

GPL-3.0, same as upstream Lively. See [`LICENSE`](LICENSE) and
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for attribution and
redistribution duties. Bundled Wicked Essentials wallpapers are CC0-1.0.

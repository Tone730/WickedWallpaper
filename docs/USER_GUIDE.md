# Wicked Wallpaper — user guide

1. Install/build: see "Building from source" in the README (Visual Studio
   MSBuild, Release x64). Settings, library and logs live in
   `%LOCALAPPDATA%\Wicked Wallpaper\`.
2. First run installs the Wicked Essentials packs (30 wallpapers) into your
   library automatically. New packs arrive the same way after an update.
3. Set a wallpaper: click it in the library. Per-wallpaper sliders, palettes
   and toggles are under its customize panel.
4. Sound: most pack-3 wallpapers (anime scenes, hacker backgrounds,
   Fireplace, Thunderstorm, Aquarium, Snowfall Cabin and more) have an
   **Ambient sound** toggle plus volume in their customize panel. Pulse Ring
   reacts to your system audio instead — enable the audio visualizer for it.
5. Add your own: **Add Wallpaper → Browse**, or drag an `index.html`, video,
   GIF or zip package into the window.
6. Performance: playback pauses on fullscreen apps/games, on battery
   (optional) and during remote-desktop sessions.
7. Something wrong? Check the logs in `%LOCALAPPDATA%\Wicked Wallpaper\`,
   then file an issue with the log attached.

## Sizing and zoom

For video, GIF and picture wallpapers, open the customize panel:

- **Choose a Fit** — None (original size), Fill (stretch, may distort),
  Uniform (fit whole picture, bars on the sides/top), Uniform Fill / Auto
  (fill the screen, crop the overflow).
- **Crop amount** — in Uniform Fill/Auto, how much overflow is cropped
  (0 = letterbox, 1 = full crop). Changing the fit preset resets it.
- **Zoom** — zoom in/out up to 4x (or out to quarter size). Combine with
  **Pan left/right** and **Pan up/down** to frame exactly the part you want.
- **Align** — where the picture sits inside the bars in Uniform mode
  (e.g. push it to the top so icons stay clear at the bottom).
- **Rotate** — 90-degree steps, handy for portrait videos on landscape
  screens (or the reverse).

The global default fit is in Settings → Wallpaper. Per-wallpaper controls
above override it for that wallpaper. Zoom also works in the VLC player;
pan/align/crop/rotate are mpv-player controls.


## Wicked Desktop Suite

Pick **Wicked Widgets**, **Wicked Desktop** or **Wicked 3D Files** from
the wallpaper library like any other wallpaper, and customize each from
its panel (palette, glass, layout options).

- Widgets: drag to arrange; notes and to-dos save on your PC. Weather is
  off until you turn it on and set latitude/longitude.
- Desktop: hover icons to raise them, double-click to open, click the
  star for the Start menu and search. Your real Windows taskbar is never
  touched.
- 3D Files: hover towers to raise them, click a folder to fly inside,
  drag to orbit, scroll to zoom. Search understands `type:image`,
  `is:folder` and `size:>10mb`. **Load my folder** explores a real folder
  read-only — only names and sizes are read.

## Scheduler and profiles

Turn on automatic switching in the settings file (`Scheduler.Enabled`):
Work profile on weekday mornings, Chill in the evenings, Night Hacker
after 23:00, and Battery Saver automatically when your battery drops to
25% unplugged. Full details, default rules and editing examples are in
[SCHEDULER_PROFILES.md](SCHEDULER_PROFILES.md).

## Pack 6, performance governor, backups

Pack 6 adds Weather Live (turn on live weather in Customize and set your
latitude/longitude — off until you do), Now Playing, and six more
anime/hacker scenes. Every pack 6 wallpaper has **Performance: FPS cap**
and **halve FPS on battery** in Customize; cap at 30 for a cooler, quieter
PC. App-level: `--fps 30` or `--fps off` on the command line.

Back up everything (settings, profiles, rules, layout) with
`python tools/settings_backup.py export`, restore with `import <file>`.
Tokens are never included.

## Playlist rotation


Tray menu **Playlist Rotation**: flip **Rotate wallpapers** on (off by
default), pick every 5/15/30/60 minutes, shuffle on/off, or **Next
wallpaper now**. CLI: `--playlist true`, `--playlist-interval 45`,
`--playlist-next`. Empty title list in settings rotates the whole library;
add titles under Playlist.WallpaperTitles to rotate only favorites.

## Pick multiple wallpapers + loop modes

Pick exactly which wallpapers rotate:
`--playlist-add "Sakura Shrine,Neon Arcade,Hacker Terminal"` (repeat to
add more), `--playlist-remove "Neon Arcade"`, `--playlist-clear` to go
back to the whole library. Loop modes in the tray Playlist menu or
`--playlist-loop loop|once|pingpong`: loop forever, play through once
then stop, or ping-pong forward/back through your picks.

## Sizing, zoom and auto-fit

Customize (video wallpapers): **Fit preset** for one-tap framing,
**Auto-fit correction** keeps Auto filling the full screen with no bars
on any screen shape, **Overscan %** pushes black borders off-screen,
plus zoom/pan/align/crop/rotate, sharpen and scaling quality sliders.

## Pack 9 anime sound wallpapers, downloads and community uploads

Pack 9 - Anime Nights adds 8 original anime-style sound wallpapers
(Lantern Festival, Moon Rabbit Garden, Rainy Ramen, Seaside Train,
Kitsune Path, Starlit Library, Firefly River, Snowy Onsen). Open a
wallpaper's Customize panel and turn on **Ambient sound** to hear its
synthesized ambience; it is off by default.

- Download/extract a wallpaper: right-click it in the library and choose
  **Export** (saves a `.zip`) or **Open file location**. Bundle zips are in
  `src/Lively/Lively/Bundle/wallpapers/` (`9.zip` is pack 9) and installed
  copies are in `%LOCALAPPDATA%\Wicked Wallpaper\Library\wallpapers\`.
- Add your own picture or video: drag it into the app, or run
  `python tools\community.py wrap my-picture.png --title "My Scene" --author "Me"`
  and use **Add Wallpaper -> Browse** on the generated folder.
- Share with everyone: run
  `python tools\community.py submit my-picture.png --title "My Scene" --author "Me"`
  (or drag the picture onto `upload-wallpaper.cmd`). It opens a GitHub pull
  request; validated picture/video uploads auto-merge and appear in the
  public gallery at https://tone730.github.io/WickedWallpaper/.
- Full walkthrough: [ADD_ANIME_WALLPAPERS.md](ADD_ANIME_WALLPAPERS.md).

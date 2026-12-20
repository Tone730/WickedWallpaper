# Wicked Desktop Suite

Three interactive desktop layers, shipped as wallpaper pack 4
(`desktop-suite-src/`, built into `Bundle/wallpapers/4.zip` at app build
time, same mechanism as pack 3). They run inside Wicked Wallpaper like any
web wallpaper, and each `index.html` also works standalone in a browser.

| Layer | What it does |
|---|---|
| **Wicked Widgets** | Draggable glass widgets: clock, calendar, live system pulse (CPU/GPU/RAM/network via the wallpaper system-information API), opt-in weather (Open-Meteo, off by default), notes, to-do, battery, music visualizer, focus quote. Positions, notes and tasks persist locally. |
| **Wicked Desktop** | Custom glass desktop icons (hover to raise, click to select, double-click to open), a floating taskbar/dock (bottom/left/right) with Start menu + app search, running indicators, tray CPU/RAM and clock. |
| **Wicked 3D Files** | Folders and files as a 3D city: folders are districts with beacons, files are towers whose height is their size. Hover raises a tower, click a folder to fly inside, breadcrumbs to come back, drag to orbit, scroll to zoom. City / Orbit / Galaxy layouts, sort by name/size/type, balanced (log) or true-size heights. |

## 3D Files search

Plain text matches names. Operators can combine:

- `type:image` (also `video`, `audio`, `code`, `doc`, `archive`, `app`, `folder`, `other`)
- `is:folder` / `is:file`
- `size:>10mb`, `size:<500kb` (`b`, `kb`, `mb`, `gb`)

Matches rise and glow. Press `/` to focus search, `N` to cycle matches,
`Backspace` to go up a folder, `Esc` to clear.

**Load my folder** reads a real folder you pick (File System Access API,
with a folder-upload fallback, plus drag-and-drop). It is read-only: only
names and sizes are read, file contents are never opened or uploaded, and
nothing is changed on disk. The demo tree is shown until you load one.

## Safety design (why it works this way)

Research into the open-source desktop-customization ecosystem (below)
shaped one hard rule: **Wicked Desktop never hooks, injects into, or
replaces Explorer or the real Windows taskbar.** Shell-hooking tools are
powerful but are exactly what breaks after Windows feature updates.
Instead the suite lives in the wallpaper layer and, in the planned native
phase, in its own overlay windows that can be closed instantly, leaving
Windows untouched underneath.

Planned native phase (needs Windows build testing on a real PC):

1. Overlay windows for widgets/dock that sit above the desktop but below
   normal windows, with click-through regions, per-monitor placement and
   a panic hotkey that hides everything.
2. Real pinned-app launching and running-window tracking for the dock,
   dynamic taskbar states (desktop / maximized window / Start open).
3. 3D Files as a standalone window with a cached, incremental folder
   scan (never blocking the UI), reveal-in-Explorer, and optional
   NTFS-aware fast scanning.
4. Layout presets and export/import of suite settings.

## Research notes (open-source projects studied)

Ideas were studied, not copied; all suite code is original.

- **Rainmeter** (GPL-2.0) — desktop skins/widgets: clocks, hardware
  meters, media, weather, launchers, visualizers; layout persistence and
  per-widget update discipline informed Wicked Widgets.
- **TranslucentTB** (GPL-3.0) — taskbar material (clear/blur/acrylic) with
  *dynamic states* per situation (desktop, maximized, Start open); the
  model for the native phase's taskbar states.
- **RoundedTB** (GPL-3.0, archived) — floating, rounded, segmented
  taskbar shape; informed the dock's floating glass design.
- **YASB Reborn** — CSS-themed status bar with workspace/media/hardware/
  weather/tray widgets; informed tray stats in the dock.
- **Seelen UI** (AGPL-3.0) and **Cairo Desktop** — full desktop
  environments (bar, dock, Start, tiling / shell replacement); studied for
  scope, deliberately *not* imitated as a shell replacement.
- **Windhawk** (GPL-3.0), **ExplorerPatcher**, **Open-Shell** (MIT) —
  shell modding via injection/hooking; the cautionary tale behind the
  no-hooking rule above. Open-Shell's skinnable Start menu informed the
  Start layout.
- **fsv / File System Visualizer** (LGPL) — the classic 3D file browser:
  MapV cuboids sized by file size, TreeV columns, 2D tree alongside.
- **Treemapolis** (MIT) — Windows shell namespace as a squarified 3D
  treemap: folders are slabs, files are buildings, small items aggregated,
  orbit/pan/zoom, dive into folders, clickable path.
- **axross-files-matrix** (Apache-2.0) — mountpoints as a 3D city:
  districts/buildings/islands, true-size toggle, search operators
  (`is:setuid`, `owner:`), read-only, flash-guarded, reduce-motion.
- **gravityfile** (Apache-2.0) — treemap + tree + Miller columns, `/`
  search, keyboard-first navigation.

Round 2 research added: Rainmeter layout presets + snap-to-edges +
locking for widgets; Seelen UI / YASB workspace switcher in the taskbar;
WinDirStat/WizTree-style aggregation of the smallest items past 140
towers and an optional size heat-map color mode in 3D Files (color is
never a deletion recommendation — the suite stays read-only).

Suite choices that came from this: districts/buildings metaphor, hover
raise + inspector, search operators, log vs true-size heights, read-only
folder loading, reduce-motion support, widget layout persistence, and
dynamic-state planning for the native taskbar.


## Pack 5 enhancements (v2)

Existing installs update in place: pack 5 extracts over the pack 4 folders.

**Taskbar (Wicked Desktop)**
- Dock magnification (neighbors grow as you sweep), auto-hide toggle,
  taskbar icon-size slider — all in Customize, all optional.
- Quick settings panel: Wi-Fi/Bluetooth/airplane/night-light/focus/
  battery-saver tiles, brightness slider that really dims the desktop
  layer, volume slider.
- Notification center with badge count and dismiss/clear.
- Calendar popover from the clock (month navigation, today highlighted).
- Battery percentage + charging state in the tray.
- Right-click any icon, dock app or Start app: Open, Pin/Unpin to
  taskbar (persisted), Hide/show desktop icons (persisted).
- Start menu: recent apps row, Enter opens the first search match.

**3D file system (Wicked 3D Files)**
- Tools panel: largest files, duplicate finder (same name + size),
  bookmarks, type breakdown with percentages, export a text report,
  screenshot the city as PNG. Clicking a result flies you to that tower.
- Minimap (top-down dots, click to pan), type filter chips.
- Modified dates: age color mode (bright = new), sort by recently
  modified, search operators `ext:png`, `newer:7d`, `older:30d`.
- Keys: arrows cycle towers with fly-to, B bookmark, F fullscreen,
  R reset camera. Still read-only: names, sizes and dates only.

## Wallpaper safety scanner

`tools/wallpaper_safety.py` statically scans wallpaper folders and reports
permission badges (NETWORK / AUDIO / FILES / EVAL / MINER / TRACKING) with
a CLEAN / REVIEW / HIGH RISK verdict — check a downloaded wallpaper before
running it:

    python tools/wallpaper_safety.py path/to/wallpaper
    python tools/wallpaper_safety.py --library <library wallpapers dir>

It never executes wallpaper code. All bundled Wicked wallpapers scan with
no high-risk findings.

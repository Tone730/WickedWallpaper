# Scheduler + Profiles

Wicked Wallpaper can switch your desktop automatically by time of day and
battery level. A **profile** is a wallpaper plus the settings that go with
it (volume, scaling, pause rules). A **rule** says which profile wins at
which times.

It is **off by default** — a toggle, never automatic. Nothing changes
until you turn it on, and you can turn it off the same way:

- **Tray icon**: right-click the Wicked Wallpaper tray icon ->
  **Scheduler & Profiles** -> **Auto-switch by schedule** (checked = on).
  The same menu applies any profile immediately.
- **Command line**: `--scheduler true` / `--scheduler false`, and
  `--profile gaming` (day, work, gaming, chill, night, battery-saver).
- **Settings file**: `"Scheduler": { "Enabled": true, ... }`.

## Built-in profiles

| Profile | Wallpaper | Feel |
| --- | --- | --- |
| Day | Sakura Shrine | Bright, normal volume |
| Work | Wicked Widgets | Clock/calendar/system at a glance, quiet |
| Gaming | Glitch Wave | Crop-fill, pauses in fullscreen |
| Chill | Lo-Fi Room | Evening, soft volume |
| Night Hacker | Hacker Terminal | Late night |
| Battery Saver | Moonlit Tide | Silent, pauses on battery |

Wallpapers are matched by library title, so the bundled packs work out of
the box. If a profile's wallpaper is not in your library, the current
wallpaper stays and only the settings apply.

## Default rules

- **Weekday work hours** Mon-Fri 09:00-17:00 -> Work
- **Evening chill** every day 19:00-23:00 -> Chill
- **Night hacker** every day 23:00-06:00 -> Night Hacker (crosses midnight)
- **Weekend day** Sat-Sun 08:00-19:00 -> Day
- **Battery override**: at or below 25% and not charging, Battery Saver
  wins over every rule. Plugging in returns to the schedule.

## How it decides

Every 30 seconds the scheduler evaluates, in order:

1. Battery override (low battery, not charging)
2. Highest-priority matching rule
3. Your manually selected profile

It only switches when the winning profile actually changes, so it never
fights you or restarts your wallpaper for no reason.

## Editing

Settings live in the app's settings file under `Scheduler`:

```json
"Scheduler": {
  "Enabled": true,
  "ActiveProfileId": "chill",
  "BatterySaverProfileId": "battery-saver",
  "BatteryThresholdPercent": 25,
  "Profiles": [ ... ],
  "Rules": [ ... ]
}
```

- Set `"Enabled": true` to turn the scheduler on.
- A rule: `Days` (["Mon","Tue",...], empty = every day), `StartTime` /
  `EndTime` in 24h "HH:mm" local time, `ProfileId`, `Priority` (higher
  wins), `Enabled`. Start = end means all day. End earlier than start
  crosses midnight; the day list refers to the day the window starts.
- A profile: `WallpaperTitle` (or exact `WallpaperFolderPath`),
  `AudioVolumeGlobal` (0-100), `WallpaperScaling`
  (none/fill/uniform/uniformFill/auto), and pause rules
  (`AppFullscreenPause`, `BatteryPause`, `PowerSaveModePause`:
  ignore/pause/...). Omit a setting (or set it null) to leave it alone.

Restart the app after editing the settings file by hand.

## Safety

The scheduler only uses the normal wallpaper-switching path and normal
settings. It never hooks Explorer, never touches the Windows taskbar,
never runs programs, and makes no network requests.

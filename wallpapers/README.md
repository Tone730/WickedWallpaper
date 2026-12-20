# Wicked Wallpaper Content Pack

Original animated wallpapers made for Wicked Wallpaper.

| Wallpaper | Type | Customizable | Palette count |
| --- | --- | --- | --- |
| Wicked Aurora | HTML canvas | Yes | 3 |
| Nocturne Bloom | HTML canvas | Yes | 3 |
| Cinder Drift | HTML canvas | Yes | 3 |
| Ion Tide | HTML canvas | Yes | 3 |
| Glass Rain | HTML canvas | Yes | 3 |
| Silk Dunes | HTML canvas | Yes | 3 |

## Install into the app

Each folder is a standalone Lively-compatible project with `LivelyInfo.json`.
Use **Add Wallpaper → Browse**, or drag a folder's `index.html` into the app,
then choose the HTML/web wallpaper option.

## Package for sharing

Select the installed wallpaper in the library and use **Export** to create a
`.zip`. The exported package includes the metadata, preview, and HTML/JS files.

## Bundle release

Bundles are declared in `wallpapers/bundles.json` and packed into
`src/Lively/Lively/Bundle/wallpapers/<n>.zip`:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\pack-wallpapers.ps1
powershell -ExecutionPolicy Bypass -File .\tools\pack-wallpapers.ps1 -Verify
```

Installed copies only extract bundles numbered above the saved
`WallpaperBundleVersion` (in `%LOCALAPPDATA%\Wicked Wallpaper\Settings.json`), so
put new wallpapers in a **new** bundle number instead of repacking an existing
one.

## Licensing

The wallpapers in this pack are released under **CC0-1.0** and may be used,
modified, and redistributed without attribution. The Wicked Wallpaper
application itself remains **GPL-3.0** because it is derived from Lively
Wallpaper. See `THIRD_PARTY_NOTICES.md` at the repository root.

The wallpapers are procedural: they render their visuals in the browser and do
not contain third-party footage, images, fonts, or audio.

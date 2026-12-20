# Community wallpapers

This folder is the shared, public collection of wallpapers made by the
Wicked Wallpaper community. Each wallpaper lives in its own subfolder:

```
community-wallpapers/
  my-anime-scene/
    LivelyInfo.json
    LivelyProperties.json
    index.html
    app.js
    preview.png          (or preview.png.b64)
    media.png            (only for wrapped pictures/videos, optional)
```

Do not put wallpaper files directly in this folder. `README.md` and
`scanner-state.json` (bookkeeping for the automatic wallpaper scanner) are
the only files at this level.

The public gallery is built from these folders and deployed to:

https://tone730.github.io/WickedWallpaper/

The gallery has search, a source filter (museum / photo collection), a
**Random wallpaper** button, `.zip` downloads and links to each artwork's
original source.

## Automatic scanner (real public-domain art)

The collection is grown automatically by `tools/wallpaper_scanner.py`:

```powershell
python tools/community.py validate
python tools/wallpaper_scanner.py auto --source all --count 3
python tools/wallpaper_scanner.py add --source commons --id 195974685
python tools/wallpaper_scanner.py refresh-site
```

The weekly `.github/workflows/scanner.yml` action adds real museum prints (Art
Institute of Chicago, CC0) and public-domain/CC0 photos (Wikimedia Commons,
Openverse), validates them, updates `scanner-state.json` and `docs/COMMUNITY.md`,
then redeploys the gallery. Scanned wallpapers carry a `Source` block in
`LivelyInfo.json` with the original artwork URL and license.

## Add a picture or video (auto-merged)

```powershell
python tools/community.py submit "C:\path\to\my-picture.png" --title "My Scene" --author "My Name"
```

This wraps the picture/video into a complete Lively wallpaper, validates it,
creates a branch, pushes it and opens a pull request. The GitHub workflow
checks it and auto-merges trusted picture/video uploads, then republishes the
gallery for everyone.

Only upload pictures or videos you made yourself or have permission to share.

## Add a custom HTML/Canvas wallpaper

Submit a folder containing `index.html`, `app.js`, `LivelyInfo.json`,
`LivelyProperties.json` and `preview.png` (or `preview.png.b64`):

```powershell
python tools/community.py submit "C:\path\to\my-wallpaper-folder" --title "My Scene" --author "My Name"
```

Custom code wallpapers are validated too, but a maintainer reviews and merges
them manually (look for the `needs-review` label).

## Rules (checked automatically)

- Folder name: lowercase letters, numbers and hyphens, 2-49 chars.
- Self-contained only: no external URLs, network requests, `eval`, iframes, or
  subfolders.
- Max 40 files, 25 MB per picture/video/audio file, 40 MB per wallpaper.
- `LivelyInfo.json` needs `Title`, `Author`, `Desc`, `Type: "web"`,
  `FileName: "index.html"` and a license (`CC0-1.0` recommended).
- If `ambientSound` exists in `LivelyProperties.json`, its default must be
  `false` so a wallpaper never starts playing sound uninvited.
- No copyrighted characters, music or art. Original anime-style work is welcome.

Full guide: `docs/ADD_ANIME_WALLPAPERS.md`.

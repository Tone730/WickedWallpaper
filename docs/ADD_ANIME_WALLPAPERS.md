# Anime wallpapers: download, extract, add your own, share with everyone

This guide covers the anime-style sound wallpapers in **Pack 9 - Anime Nights**
and explains how to download/extract wallpapers, add your own pictures or
custom scenes, and share them with the whole community through GitHub.

## Pack 9 - Anime Nights (8 original sound wallpapers)

| Wallpaper | Folder | What it shows | Optional ambience (off by default) |
| --- | --- | --- | --- |
| Lantern Festival | `lantern-festival` | Paper lanterns rising over a night canal | Soft festival drums, chimes, water |
| Moon Rabbit Garden | `moon-rabbit-garden` | Moonlit garden with a rabbit and floating petals | Night crickets, gentle koto plucks |
| Rainy Ramen | `rainy-ramen` | Steaming ramen stall in warm rain | Rain, broth simmer, soft chatter tone |
| Seaside Train | `seaside-train` | Coastal train at sunset with glinting waves | Surf, train hum, distant gulls |
| Kitsune Path | `kitsune-path` | Torii path with foxfire and spirit wisps | Wind, shrine bell, low drone |
| Starlit Library | `starlit-library` | Cozy library, rain on arched window, floating books | Rain, mellow piano, paper whispers |
| Firefly River | `firefly-river` | Fireflies and lotus lanterns along a dusk river | Water, crickets, soft flute |
| Snowy Onsen | `snowy-onsen` | Snowy hot spring with red bridge and stone lanterns | Winter wind, warm water, soft bell |

All eight are original, self-contained HTML/Canvas wallpapers generated in
this repo (CC0-1.0). Their sound is synthesized with WebAudio - there are no
audio files and no external assets. Turn sound on per wallpaper in the
**Customize** panel.

## Where the wallpaper files live

- Bundled pack zips: `src/Lively/Lively/Bundle/wallpapers/<n>.zip`
  (pack 9 is `9.zip`).
- Pack 9 editable sources: `wallpapers9-src/<folder>/`.
- Installed copies in the app:
  `%LOCALAPPDATA%\Wicked Wallpaper\Library\wallpapers\<folder>\`.

Every wallpaper folder has the same five files:

| File | Purpose |
| --- | --- |
| `index.html` | Page shell with the full-screen canvas |
| `app.js` | The animation and synthesized sound |
| `LivelyInfo.json` | Title, author, description, tags, license |
| `LivelyProperties.json` | Customize controls (speed, palette, sound toggle, ...) |
| `preview.png` or `preview.png.b64` | 640x360 library thumbnail |

## Download or extract a wallpaper

### Option A - From the installed app (easiest)

1. Open Wicked Wallpaper and find the wallpaper in your library.
2. Right-click it and choose **Export** (saves a `.zip`) or **Open file
   location** (opens its installed folder).
3. Keep the `.zip` or copy the folder to back it up or send it to a friend.
   They can add it with **Add Wallpaper -> Browse** (pick the `.zip`, the
   folder, or its `index.html`).

### Option B - From this GitHub repository

1. Download the repo (green **Code** button -> **Download ZIP**) or run
   `git clone https://github.com/Tone730/WickedWallpaper.git`.
2. Pack 9 sources are in `wallpapers9-src/`. Copy the folder you want, for
   example `wallpapers9-src/starlit-library/`.
3. If the folder only has `preview.png.b64`, decode the preview:

   ```powershell
   python -c "import base64,pathlib; p=pathlib.Path('wallpapers9-src/starlit-library'); (p/'preview.png').write_bytes(base64.b64decode((p/'preview.png.b64').read_text()))"
   ```

4. Add that folder in Wicked Wallpaper with **Add Wallpaper -> Browse**
   (choose `index.html` or the folder).

### Option C - Rebuild the pack zip yourself

```powershell
python tools/build_bundle.py --check --src-dir wallpapers9-src
python tools/build_bundle.py --number 9 --src-dir wallpapers9-src
```

This writes `src/Lively/Lively/Bundle/wallpapers/9.zip`. The app installs any
numbered bundle whose number is higher than `WallpaperBundleVersion` in
`%LOCALAPPDATA%\Wicked Wallpaper\Settings.json` on the next launch. To force a
reinstall of pack 9 after editing it, raise the pack number (never reuse or
edit an old zip in place for existing users) or delete the installed folder.

## Add a wallpaper for yourself

### Any picture or video in one command

```powershell
python tools\community.py wrap "C:\Users\You\Pictures\my-anime-wallpaper.jpg" --title "My Anime Night" --author "Your Name"
```

This creates `community-wallpapers/my-anime-night/` with a self-contained
wallpaper that has **Fit / Zoom / Pan / Rotate** controls (the picture can
never be panned off-screen) and a 640x360 preview. In the app choose **Add
Wallpaper -> Browse** and pick the folder (or its `index.html`). To put it in
your library only, you can also just drag the picture or video straight into
the app window.

### Build a new bundled pack (for app updates)

1. Copy `wallpapers9-src/<one folder>` to a new folder, edit `app.js`,
   `LivelyInfo.json`, `LivelyProperties.json` and `preview.png.b64`.
2. Keep `ambientSound` default `false` in `LivelyProperties.json` so the
   wallpaper never makes noise before the user turns sound on.
3. Never use external URLs, remote fonts, network calls or copyrighted
   characters/music. Original anime-*style* scenes only.
4. Add the folder to a new numbered pack, for example `wallpapers10-src/`, add
   a `BuildWallpaperPack10` target in `src/Lively/Lively/Lively.csproj`
   (copy the pack 9 target and change the numbers/paths), and update
   `tools/gallery_index.py` and `docs/GALLERY.md`.
5. Run `python tools/build_bundle.py --check --src-dir wallpapers10-src`,
   build the app, and test.

`docs/WALLPAPER_AUTHORING.md` explains the full Lively wallpaper format.

## Grow the library automatically (wallpaper scanner)

Wicked Wallpaper includes a scanner that finds **real, public-domain and CC0
artwork, photos and live videos** online (not AI-generated), downloads them,
wraps them in the trusted wallpaper wrapper and adds them to the community
gallery with a link back to the original source.

Supported sources (free, no API key needed):

| Source | What it finds | License |
| --- | --- | --- |
| `artic` | Art Institute of Chicago open-access collection: Hiroshige / Hokusai woodblock prints, landscapes | CC0-1.0 |
| `commons` | Wikimedia Commons public-domain / CC0 photographs and prints (Kyoto temples, Mount Fuji, aurora, ...) | Public Domain / CC0-1.0 |
| `live` | Wikimedia Commons public-domain / CC0 **live videos**: vetted scenic categories (waterfalls, sunsets, storms, clouds, oceans, snow, forests, deserts, volcanoes, rain, beaches, rivers, lakes, fog, glaciers, mountains, seas, lightning, night, Kelowna/Okanagan) **plus a bulk CC0 pool** (`haswbstatement:P275=Q6938433` + scenic keywords: sunset, sunrise, waterfall, rain, snow, forest, clouds, storm, aurora, night sky, lake, ocean, beach, river, stream, creek, fog, mountain, desert, volcano, canyon, aerial, flowers, moon, wind). Includes videos **with real sound** and silent ones | Public Domain / CC0-1.0 |
| `openverse` | Openverse CC0 / Public Domain Mark images (optional, anonymous API rate-limits) | CC0-1.0 / Public Domain |

The scanner filters out non-wallpaper shapes, low-resolution images, figure
studies/interiors and weak matches, ranks scenic night/snow/moon/temple
subjects highly, and remembers everything it has already added in
`community-wallpapers/scanner-state.json` so every run finds something new.
Added folders carry a `Source` block in `LivelyInfo.json` (provider, artist,
date, original URL, license) and the public gallery card shows an
**Original artwork** link.

Live video rules: at least 1280x720, landscape wallpaper shape (width/height
1.2-3.2), 4-90 seconds long, and only browser-friendly VP9 WebM derivatives
that fit under 20 MB (Commons originals are often 70-250 MB and are never
downloaded). Each video is checked with ffprobe for real dimensions/duration
and with ffmpeg's `volumedetect` for an audible (non-silent) audio track.
Videos with audible sound are tagged `with-sound`; the rest are `silent`.
Both kinds loop in the app. Videos with sound show a **Play sound** checkbox
in the wallpaper settings (off by default) plus a volume slider; silent
videos just loop. Non-scenic matches (sports, ceremonies, talking-head
explainers, vehicles, animations, adult content) are rejected by the video
filters even when a keyword search returns them.

### Bulk CC0 pool (lots of live videos at once)

Besides the vetted categories, `live` runs 25 **bulk CC0 searches** against
Wikimedia Commons structured data: `haswbstatement:P275=Q6938433` (copyright
licence = CC0) plus a scenic keyword. This taps thousands of CC0 clips at
once and many recent nature uploads (especially Kelowna/Okanagan winter
scenes, rain, creeks and auroras) carry real ambient sound. To pull a batch in
one go:

```powershell
python tools\wallpaper_scanner.py auto --source live --count 10
python tools\wallpaper_scanner.py scan --source live --limit 30
# only videos with audible sound (skips silent clips via a byte-range check):
python tools\wallpaper_scanner.py auto --source live --count 5 --require-audio
```

### Run it yourself

```powershell
python tools\wallpaper_scanner.py sources
python tools\wallpaper_scanner.py scan --source artic --query Hiroshige
python tools\wallpaper_scanner.py scan --source live
python tools\wallpaper_scanner.py add --source artic --query "Hiroshige" --count 3
python tools\wallpaper_scanner.py add --source commons --id 195974685
python tools\wallpaper_scanner.py add --source live --id "Golden sunset filmed in January.webm"
python tools\wallpaper_scanner.py auto --source live --count 2
python tools\wallpaper_scanner.py auto --source all --count 3
```

or simply double-click / run `scan-wallpapers.cmd` (adds up to 3 new
wallpapers automatically). Add `--dry-run` to preview picks without
downloading, or `--no-site` to skip rebuilding `_site`/`docs/COMMUNITY.md`.
The scanner needs Python 3.10+ and Pillow (`pip install pillow`). Live video
support also needs `ffmpeg` and `ffprobe` on PATH (for previews, size/duration
checks and audio detection); without them videos still wrap but are marked
silent and get a placeholder preview.

### Automatic weekly growth

`.github/workflows/scanner.yml` runs `auto --source all --count 3` every
Monday at 06:23 UTC (and can be started by hand from the **Actions** tab with
a custom `count` / `source`, e.g. `live`). It installs Pillow + ffmpeg,
validates the new wallpapers, commits them with the updated scanner state and
`docs/COMMUNITY.md`, and redeploys the gallery to
[tone730.github.io/WickedWallpaper](https://tone730.github.io/WickedWallpaper/).
Sources are round-robined, so live videos appear automatically alongside
museum prints and CC0 photos. The gallery was seeded with curated real
wallpapers: Hiroshige and Hokusai prints, CC0 photos of Kyoto, Mount Fuji and
an aurora, and live videos (waterfalls, golden sunset, beaches, snowfall,
aurora, volcano, lake, creek, fern canyon, deer, gulls, desert canyon, ocean
and wetlands) - most with sound.

### Download a scanned wallpaper and add it to the app

1. Open **https://tone730.github.io/WickedWallpaper/**.
2. Click **Download .zip** on any wallpaper card (use **Original artwork** to
   see the museum/photo/video source). Use the **All wallpapers** dropdown to
   filter Pictures / Live video / Live video with sound, the **All sources**
   dropdown to filter by museum or photo collection, and **Random wallpaper**
   to pick one for you.
3. In Wicked Wallpaper choose **Add Wallpaper -> Browse** and pick the
   downloaded `.zip` - that's it. No extraction needed.

Live video cards carry **Live video** and **With sound** (or **Silent**)
badges. After adding a live video in the app, open its settings and tick
**Play sound** to hear its ambient audio (sound is off by default so a
wallpaper never starts blaring uninvited). If the browser blocks audible
autoplay, the video keeps playing muted until you click the wallpaper.

If you prefer to extract it yourself, the `.zip` contains one folder
(`<slug>/` with `index.html`, `app.js`, `LivelyInfo.json`,
`LivelyProperties.json`, `preview.png` and the picture or `media.webm`). Unzip
it anywhere and pick the folder's `index.html` (or the folder) with
**Add Wallpaper -> Browse**.

### Pull wallpapers straight into your library (one command)

`tools/get_wallpapers.py` (or `download-wallpapers.cmd`) downloads from the
public gallery and can install directly into the app library:

```powershell
python tools\get_wallpapers.py list
python tools\get_wallpapers.py list --kind video
python tools\get_wallpapers.py list --search snow
python tools\get_wallpapers.py get --slug kanbara-evening-snow --install
python tools\get_wallpapers.py get --search "Hiroshige" --limit 5 --install
python tools\get_wallpapers.py get --provider "Wikimedia Commons" --install
python tools\get_wallpapers.py get --kind video-sound --install
python tools\get_wallpapers.py get --all --install
```

- `--kind picture` gets only still pictures; `--kind video` gets every live
  video (with sound and silent); `--kind video-sound` gets only live videos
  with audible sound.
- `.zip` files are saved to `Downloads\WickedWallpapers` (override with
  `--out`), and `--extract` also unpacks them there.
- `--install` validates each wallpaper and copies it into
  `%LOCALAPPDATA%\Wicked Wallpaper\Library\wallpapers\<slug>` (override with
  `--library`). Restart the app or refresh the library to see them.
- Existing installed wallpapers are skipped unless you add `--replace`.
- Add `--offline` to use the local `community-wallpapers/` folder instead of
  the online gallery; `--dry-run` shows what would be downloaded.

## Share a wallpaper with the whole community (auto-merge)

The community collection lives in `community-wallpapers/` in the GitHub repo.
A public gallery is built from it and published at:

**https://tone730.github.io/WickedWallpaper/**

### Upload a picture or video (auto-merged)

```powershell
python tools\community.py submit "C:\Users\You\Pictures\my-anime-wallpaper.jpg" --title "My Anime Night" --author "Your Name"
```

or drag and drop the picture/video onto `upload-wallpaper.cmd` in the repo.

What happens next:

1. `submit` wraps the picture/video with the trusted wrapper (Fit/Zoom/Pan
   controls, preview, metadata), validates it, copies it to
   `community-wallpapers/<slug>/`, creates a branch, pushes it and opens a
   pull request.
2. The **Community wallpapers (validate, auto-merge, publish)** GitHub Action
   runs automatically. It checks the PR files as data only (it never runs
   contributor code) and comments the result on the pull request.
3. Trusted picture/video uploads pass the check and are **auto-merged** with
   squash merge. The gallery is rebuilt and republished to GitHub Pages, so
   everyone can see and download the new wallpaper a minute later.
4. Custom HTML/Canvas wallpapers (your own `index.html` + `app.js`) are also
   validated, but they get the `needs-review` label and wait for a maintainer
   to merge them, because they contain code.

If you do not have push access to the repo, fork it on GitHub first (or open
a pull request through the GitHub website) and open the pull request from your
fork; the same workflow checks and auto-merges trusted picture/video uploads.

Only upload pictures, videos or code you made yourself or have permission to
share. Recommended license: `CC0-1.0`.

### Upload a custom HTML/Canvas wallpaper

```powershell
python tools\community.py submit "C:\path\to\my-wallpaper-folder" --title "My Scene" --author "Your Name"
```

The folder needs `index.html`, `app.js`, `LivelyInfo.json`,
`LivelyProperties.json` and `preview.png` (or `preview.png.b64`). Missing
required metadata is filled in from `--title/--author/--desc/--tags/--license`,
and a placeholder preview is created if none exists. See
`docs/WALLPAPER_AUTHORING.md` and `community-wallpapers/README.md` for the
rules that are checked.

### What the automatic checks enforce

- Folder name is lowercase letters/numbers/hyphens (2-49 chars), flat folder,
  max 40 files, 25 MB per media file, 40 MB total.
- Required files exist, JSON is valid, `Type` is `"web"`, `FileName` is
  `"index.html"`, license is a recognised open license.
- No subfolders, symlinks, executables, external URLs, `fetch`/WebSocket
  requests, `eval`/`new Function`, `document.write` or iframes.
- `ambientSound` (if present) defaults to `false`.
- The repository safety scanner must not rate the folder `REVIEW` or
  `HIGH RISK`.
- Pull requests may only add/modify files inside
  `community-wallpapers/<slug>/`; deleting or renaming files is rejected, and
  changing anything outside that folder is rejected.

Commands to run the same checks locally:

```powershell
python tools\community.py validate
python tools\community.py build-site --out _site --markdown docs\COMMUNITY.md --strict
pytest -q tests
```

### Public gallery files

`python tools/community.py build-site --out _site --markdown docs\COMMUNITY.md`
produces:

- `_site/index.html` - searchable gallery page with previews and download
  buttons.
- `_site/previews/<slug>.png` - gallery thumbnails.
- `_site/packs/<slug>.zip` - ready-to-import wallpaper zips (Add Wallpaper ->
  Browse).
- `_site/gallery.json` - machine-readable list of all community wallpapers.
- `docs\COMMUNITY.md` - Markdown index committed back to the repo by CI.

### One-time GitHub settings (already expected on Tone730/WickedWallpaper)

The workflow uses the built-in `GITHUB_TOKEN`. For it to work the repo needs:

1. **Settings -> Actions -> General -> Workflow permissions**: "Read and write
   permissions" (or at least allow the workflow's explicit `contents: write`,
   `pull-requests: write`, `pages: write`, `id-token: write`).
2. **Settings -> Pages -> Build and deployment -> Source: GitHub Actions**
   (already enabled on Tone730/WickedWallpaper; the workflow also tries to
   enable this automatically with `configure-pages`).
3. **Settings -> Actions -> Policies**: public repositories block the
   `pull_request_target` event by default. Add an active repository Actions
   policy named "Community wallpaper submissions" with workflow path
   `.github/workflows/community.yml` and allowed events
   `pull_request_target`, `push`, `workflow_dispatch`. This is already
   configured on Tone730/WickedWallpaper. The PR checkout step sets
   `allow-unsafe-pr-checkout: true` because it only checks out PR files into a
   separate `pr/` folder as data; no PR code or script is ever executed.
4. **Settings -> General -> Pull Requests -> Allow auto-merge** is optional:
   the workflow merges validated picture/video PRs directly after its own
   check passes, so it works even when that checkbox is off (it is enabled on
   Tone730/WickedWallpaper).
5. No branch protection rule is required; if you add one later, make sure the
   `community` workflow job is allowed to merge (or keep the default branch
   unprotected for changes from this workflow).
6. Pull requests from forks by first-time contributors may need a maintainer
   to approve the workflow run once on the PR page before the check can run.

If the gallery URL says 404, open the **Actions** tab, run **Community
wallpapers (validate, auto-merge, publish)** once with **Run workflow**, and
check that Pages is set to **GitHub Actions** as above.

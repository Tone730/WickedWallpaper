# Download Wicked Wallpaper (no Visual Studio needed)

Nobody needs Visual Studio to use Wicked Wallpaper. GitHub builds the
Windows app automatically; you just download and run it.

## For users

1. Go to the repo's **Releases** page:
   https://github.com/Tone730/WickedWallpaper/releases
2. Download `WickedWallpaper-win-x64.zip` from the latest release.
3. Unzip it anywhere (Desktop, Documents — your choice).
4. Run `Lively.exe` inside the folder. That's it — all 47 bundled
   wallpapers, Desktop Suite, scheduler, playlist and sizing controls
   are included.

No installer, no SDK, no Visual Studio. Windows 10/11 64-bit.
If Windows SmartScreen warns about an unknown publisher, choose
**More info → Run anyway** (the build is unsigned open-source).

No release yet? Every push also uploads a build under the repo's
**Actions** tab → latest "Build Wicked Wallpaper" run → Artifacts →
`WickedWallpaper-win-x64`.

## For Rafael (one-time setup, ~2 minutes)

GitHub needs the build workflow file added once, by you, in the web
editor (Muse's GitHub access can't create workflow files):

1. Open https://github.com/Tone730/WickedWallpaper/new/wicked-wallpaper
2. Name the file exactly: `.github/workflows/build.yml`
3. Paste the contents of `docs/github-workflow-build.yml` from this repo.
4. Commit. The first build starts automatically — check the **Actions**
   tab. Green check = the app compiles and the zip is ready.
5. To publish a public download, create a release tag (Releases →
   Draft a new release → tag `v1.0.0`) — the workflow attaches the zip
   to the release automatically.

After that, every push to `wicked-wallpaper` rebuilds the app on
GitHub's Windows machines, so compile errors show up there — nobody
needs Visual Studio to verify or to use Wicked Wallpaper.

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
- **Bundled content:** six original, procedurally rendered HTML wallpapers under
  [`src/Lively/Lively/Bundle/wallpapers/`](src/Lively/Lively/Bundle/wallpapers/), released CC0-1.0.

## What Wicked adds

| Area | Change |
| --- | --- |
| Branding | Window title and title bar, package identity, tray text, log/data paths, About page attribution |
| Content | `Wicked Essentials` pack: Wicked Aurora, Nocturne Bloom, Cinder Drift, Ion Tide, Glass Rain, Silk Dunes |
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

Each folder is a standalone Lively-compatible package (`LivelyInfo.json` +
`index.html` + `app.js` + `LivelyProperties.json` + `preview.png`). Add one with
**Add Wallpaper → Browse**, by dragging `index.html` into the window, or export it
again as a `.zip` from the library.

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

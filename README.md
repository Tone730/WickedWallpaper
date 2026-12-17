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
  [`wallpapers/`](wallpapers/), released CC0-1.0.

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

## Upstream: Lively Wallpaper


[![GitHub release](https://img.shields.io/github/release/rocksdanister/lively/all.svg)](https://github.com/rocksdanister/lively/releases)
[![Github all releases](https://img.shields.io/github/downloads/rocksdanister/lively/total.svg)](https://github.com/rocksdanister/lively/releases)
[![GitHub stars](https://img.shields.io/github/stars/rocksdanister/lively.svg)](https://github.com/rocksdanister/lively/stargazers)
[![Documentation](https://img.shields.io/badge/Docs-WIP-red.svg)](https://github.com/rocksdanister/lively/wiki)
[![Issues](https://img.shields.io/github/issues/rocksdanister/lively.svg)](https://github.com/rocksdanister/lively/issues)

## Contents
- [About](#about)
- [Features](#features)
- [Download](#download)
- [Support](#support)
- [License](#license)

## About
<img src="/resources/main_preview.gif" width="600" height="338"/>

Animated desktop wallpapers, bring your desktop to life!

**Official website: [livelywallpaper.net](https://livelywallpaper.net)**

#### Join Discussions:
* <a href="https://www.reddit.com/r/LivelyWallpaper/">Reddit</a>
* <a href="https://github.com/rocksdanister/lively/discussions/">Github</a>

## Features
*Wait a sec, preview gif clips take some time to load.*
#### Types Of Wallpapers
| Wallpaper | Example |  Interactive | Resolution | Performance |
|--|--|--|--|--|
| Video/GIF | <img src="/resources/wallpaper_video.gif" width="256" height="144"/><br><a href="https://www.pexels.com/video/blue-texture-abstract-leaves-7710243/">Video</a> by Rostislav Uzunov | No| Fixed | Fixed |
| Webpage | <img src="/resources/wallpaper_html.gif" width="256" height="144"/><br><a href="http://louie.co.nz/25th_hour/"> 25th Hour</a> by Loius Coyle  | Yes| Variable | Variable |
| Application/Games | <img src="/resources/wallpaper_emulator.gif" width="256" height="144"/><br>Run Unity or Godot games as wallpaper | Yes | Variable | Variable |
#### Screensavers
<img src="/resources/screen_saver.gif" width="600" height="338"/>

* Lively supports Windows screensaver.
* Any wallpaper can be used as screensaver.
* Multiple monitor supported.
* [Learn more..](https://github.com/rocksdanister/lively/wiki/Screen-Saver)
#### Automation
<img src="/resources/rotary_demo.gif" width="600" height="338"/>

* Lively can be controlled with command line arguments from terminal.
* Integrate with other languages like Python or scripting software AutoHotKey.
* [Learn more..](https://github.com/rocksdanister/lively/wiki/Command-Line-Controls)
#### Lively API
<img src="/resources/music_api.gif" width="600" height="338"/>

* Powerful set of API for developers to create interactive wallpapers.
* Get hardware readings, audio graph, music information..
* [Learn more..](https://github.com/rocksdanister/lively/wiki/API)
#### Machine Learning
<img src="/resources/wallpaper_depth.gif" width="600" height="338"/>

* Leverage Machine Learning inference to create dynamic wallpapers.
* [Learn more..](https://github.com/rocksdanister/lively/wiki/Machine-Learning)
#### More Features
- Minimal webpage renderer powered by chromium.
- Hardware accelerated video playback using mpv/vlc player with customizable video filters.
- Easy to use; Just drag'n'drop media or webpages into lively to set as wallpaper.
- Latest Windows 11 design using WinUI 3 + WindowsAppSDK framework.
- Efficient, Lively is native application designed for Windows.
- Fully opensource & free; no blackmagic, no features behind paywall.
- Shadertoy.com urls are supported as wallpaper.
#### Performance
 * Wallpaper playback pauses when fullscreen application/games run on the machine (~0% cpu, gpu usage). 
 * Set wallpaper playback rules based on running foreground application.
 * Can be set to pause wallpaper when running on battery power (laptops.)
 * Wallpaper automatically pauses when running remote desktop session.

**_Lively is not officially affiliated with Unity technologies, godot, shadertoy;_**
## Download
##### Website: [livelywallpaper.net](https://livelywallpaper.net)

##### Microsoft Store (Windows 10 1809 or above)

[<img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Get it from Microsoft" width="142px" height="52px">](https://apps.microsoft.com/store/detail/9NTM2QC6QWS7)

##### [Installer (Windows 10 1903 or above)](https://github.com/rocksdanister/lively/releases/latest)

[Which version do I download?](https://github.com/rocksdanister/lively/wiki/Differences-Between-Distributions)

## Support
Are you a Lively fan and want to help out? here are some options..

#### Programmer
Code contributions are welcome, [learn more..](https://github.com/rocksdanister/lively/wiki/Contributing-Guidelines)

#### Designer
Help improve UI/UX of Lively, [learn more..](https://github.com/rocksdanister/lively/wiki/Contributing-Guidelines)

#### Localization
Help translate Lively to more languages, [learn more..](https://github.com/rocksdanister/lively-translations)

#### Suggestions & Bug report
Suggest new features or file bug reports to improve Lively, [learn more..](https://github.com/rocksdanister/lively/issues)

#### Spread the word
Star this repository, leave a Microsoft store review or tell your friend.. any help is welcome :)

## License
Lively is licensed under [GPL-v3.](https://github.com/rocksdanister/lively/blob/core-separation/LICENSE)

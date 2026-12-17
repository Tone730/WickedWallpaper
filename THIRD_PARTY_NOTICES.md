# Third-party notices — Wicked Wallpaper

Wicked Wallpaper is a derivative work. It is **not** an official Lively Wallpaper
release, and it is not endorsed by the Lively Wallpaper maintainers.

## Lively Wallpaper (upstream)

- Project: Lively Wallpaper — <https://github.com/lively-community/lively>
- Upstream author: rocksdanister and the Lively contributors
- License: **GNU General Public License v3.0** (see [`LICENSE`](LICENSE))
- Base revision used: `bbffe033a85e5b4b6f65e127bd01efef72ffa703`
  (branch `core-separation`)

Wicked Wallpaper is built on the Lively Wallpaper codebase. Files that originate
from Lively remain under GPL-3.0, and this repository is distributed under the
same license. Wicked Wallpaper's modified source is published in this repository,
which satisfies GPL-3.0's corresponding-source requirement for the binaries built
from it.

If you distribute a build of Wicked Wallpaper, you must:

1. Keep this repository's source (or an equivalent offer of source) available to
   everyone who receives the binary.
2. Keep the GPL-3.0 license text and the copyright notices intact.
3. State clearly that the build is a modified version, not an official Lively
   release.

## Bundled wallpapers (`wallpapers/`)

All wallpapers in `wallpapers/` are original, procedurally rendered HTML/Canvas
works created for Wicked Wallpaper.

- License: **CC0-1.0** (public domain dedication)
- No third-party footage, photography, fonts, audio, or textures are included.
- Each wallpaper folder is a standalone Lively-compatible package.

## Fonts and icons

- UI fonts are the system fonts provided by Windows ("Segoe UI Variable",
  "Segoe UI"). No font files are redistributed.
- Application icons are derived from the Lively Wallpaper assets and remain
  covered by GPL-3.0 as part of this derivative work.

## Runtime components

Wicked Wallpaper uses the same runtime components as Lively Wallpaper. Their
licenses are declared by their own packages and are not changed by this project.
Refer to the upstream `LICENSE` and the NuGet package licenses for the full list,
which includes (non-exhaustive):

- .NET and Windows App SDK — MIT
- WinUI 3 / Windows Community Toolkit — MIT
- WebView2 — Microsoft distributable runtime
- libmpv / mpv — GPL-2.0-or-later / LGPL-2.1-or-later depending on build
- CefSharp — BSD-3-Clause
- Newtonsoft.Json — MIT
- NLog — BSD-3-Clause
- GrpcDotNetNamedPipes — Apache-2.0
- Magick.NET — Apache-2.0

## Trademarks

"Lively Wallpaper" and the Lively name and logo belong to their respective
owners. They are used here only to credit the upstream project and to describe
the origin of this derivative work.

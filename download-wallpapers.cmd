@echo off
rem Download wallpapers from the public Wicked Wallpaper gallery.
rem
rem   download-wallpapers.cmd
rem       List wallpapers available in the gallery.
rem   download-wallpapers.cmd list --search snow
rem       Search the gallery catalog.
rem   download-wallpapers.cmd get --search "Hiroshige" --limit 4
rem       Download matching .zip files to Downloads\WickedWallpapers.
rem   download-wallpapers.cmd get --all --install
rem       Download every gallery wallpaper and install them in the app.
rem   download-wallpapers.cmd get --slug kanbara-evening-snow --install
rem       Install one specific wallpaper.
rem   download-wallpapers.cmd get --kind video-sound --install
rem       Install only live video wallpapers that have sound (use --kind video
rem       for all live videos, --kind picture for still pictures only).
rem
rem Requires Python 3.10+ (no extra packages needed).
setlocal
if "%~1"=="" (
  python "%~dp0tools\get_wallpapers.py" list
) else (
  python "%~dp0tools\get_wallpapers.py" %*
)
if errorlevel 1 pause

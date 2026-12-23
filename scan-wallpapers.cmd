@echo off
rem Scan open museum collections, Wikimedia Commons and live video
rem categories for real public-domain wallpapers and add them to
rem community-wallpapers/ (and rebuild the local gallery).
rem
rem   scan-wallpapers.cmd
rem       Add up to 3 new wallpapers automatically (art, photos, live video).
rem   scan-wallpapers.cmd scan --source artic --query Hiroshige
rem       Only list matching candidates, download nothing.
rem   scan-wallpapers.cmd scan --source live
rem       List public-domain live video wallpapers (with sound where available).
rem   scan-wallpapers.cmd add --source commons --id 195974685
rem       Add a specific Wikimedia Commons file by page id.
rem   scan-wallpapers.cmd add --source live --id "Golden sunset filmed in January.webm"
rem       Add a specific public-domain Wikimedia Commons live video.
rem   scan-wallpapers.cmd auto --source live --count 2
rem       Add live videos only.
rem   scan-wallpapers.cmd auto --source all --count 5
rem   scan-wallpapers.cmd auto --source live --count 5 --require-audio
rem       Add live videos that have real sound (silent clips are skipped).
rem
rem Requires Python 3.10+, Pillow (pip install pillow) and, for live video
rem previews/audio checks, ffmpeg/ffprobe on PATH.
setlocal
if "%~1"=="" (
  python "%~dp0tools\wallpaper_scanner.py" auto --count 3
) else (
  python "%~dp0tools\wallpaper_scanner.py" %*
)
if errorlevel 1 pause

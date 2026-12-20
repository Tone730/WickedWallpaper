@echo off
rem Scan open museum collections for real public-domain wallpapers and add
rem them to community-wallpapers/ (and rebuild the local gallery).
rem
rem   scan-wallpapers.cmd
rem       Add up to 3 new wallpapers automatically.
rem   scan-wallpapers.cmd scan --source artic --query Hiroshige
rem       Only list matching candidates, download nothing.
rem   scan-wallpapers.cmd add --source commons --id 195974685
rem       Add a specific Wikimedia Commons file by page id.
rem   scan-wallpapers.cmd auto --source all --count 5
rem
rem Requires Python 3.10+ and Pillow (pip install pillow).
setlocal
if "%~1"=="" (
  python "%~dp0tools\wallpaper_scanner.py" auto --count 3
) else (
  python "%~dp0tools\wallpaper_scanner.py" %*
)
if errorlevel 1 pause

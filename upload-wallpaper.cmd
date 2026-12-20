@echo off
rem Drag and drop a picture or video onto this file to submit it as a
rem community wallpaper. You can also pass options, for example:
rem   upload-wallpaper.cmd my-picture.png --title "My Scene" --author "Me"
setlocal
python "%~dp0tools\community.py" submit %*
if errorlevel 1 pause

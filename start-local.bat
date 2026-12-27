@echo off
setlocal
if exist "%~dp0dual-video-player.html" (
  start "" "%~dp0dual-video-player.html"
  exit /b
)
rem A source checkout may not have been built yet. The builder opens the result.
"%~dp0build-standalone.bat"

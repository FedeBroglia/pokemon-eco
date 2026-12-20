@echo off
setlocal
set "runtime=node"
where node >nul 2>nul
if errorlevel 1 set "runtime=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
echo Open http://127.0.0.1:5178/ in your browser. Close this window to stop this preview.
"%runtime%" "%~dp0music-preview.cjs"
if errorlevel 1 pause

@echo off
setlocal
set "PORT=4310"
if not "%~1"=="" set "PORT=%~1"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found in PATH. Please install Node.js 20+ first.
  pause
  exit /b 1
)

echo ============================================================
echo   SparkTech AG10 Semester Candidate Preview Platform
echo   URL: http://127.0.0.1:%PORT%/
echo   Controls: F7 Quiet Mode | F8 Full Pause (No Hard Countdown)
echo   Press Ctrl+C to stop the server.
echo ============================================================
start "" "http://127.0.0.1:%PORT%/"
node "%~dp0serve.mjs" --port %PORT%
if errorlevel 1 (
  echo [ERROR] Preview server exited unexpectedly.
  pause
  exit /b 1
)
endlocal

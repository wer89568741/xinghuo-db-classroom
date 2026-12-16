@echo off
setlocal
cd /d "%~dp0public\platform"
if not exist "runtime\node.exe" (
  echo Please unpack the complete ZIP before starting.
  pause
  exit /b 1
)
if "%~1"=="--verify" (
  "runtime\node.exe" server\serve.mjs --port 4376 --data-dir "%~2" --qa --fixture "%~3"
  exit /b
)
"runtime\node.exe" server\serve.mjs --port 4326 --open
if errorlevel 1 pause
endlocal

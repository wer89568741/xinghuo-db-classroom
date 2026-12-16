@echo off
setlocal
set "TARGET=%~dp0dist\director.html"
if not exist "%TARGET%" (
  echo [AG08] Building offline bundle...
  node "%~dp0tools\build.mjs"
)
if not exist "%TARGET%" (
  echo [AG08] Build failed. Check Node.js environment.
  pause
  exit /b 1
)
start "" "%TARGET%"
endlocal

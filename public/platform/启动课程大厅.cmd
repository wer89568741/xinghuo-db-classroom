@echo off
setlocal
cd /d "%~dp0"
set "NODE=node.exe"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"
"%NODE%" server\serve.mjs --port 4326 --open
if errorlevel 1 pause
endlocal

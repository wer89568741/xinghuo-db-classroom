@echo off
setlocal
cd /d "%~dp0"
set PORT=4320
where node >nul 2>nul
if errorlevel 1 (
  echo [AG11] Node.js not found. Please install Node.js 18+ first.
  pause
  exit /b 1
)
echo [AG11] Starting SparkTech Course Platform on http://127.0.0.1:%PORT%/ ...
start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:%PORT%/"
node "%~dp0server\serve.mjs" --port %PORT%
endlocal

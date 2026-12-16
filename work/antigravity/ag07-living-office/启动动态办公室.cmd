@echo off
setlocal
cd /d "%~dp0"

echo ========================================================
echo   Xinghuo Tech - AG07 Living Office Launcher
echo ========================================================
echo   [1] Formal Experience Mode (dist\index.html)
echo   [2] Animation Director Mode (dist\director.html)
echo   [3] Lesson 24 Lu-on-Leave Mode (local server)
echo ========================================================
set /p CHOICE=Select mode (1/2/3, default 1): 

if "%CHOICE%"=="2" (
  start "" "%~dp0dist\director.html"
  goto :eof
)
if "%CHOICE%"=="3" (
  node "%~dp0tools\serve.mjs" --open "/?lesson=e24"
  goto :eof
)

start "" "%~dp0dist\index.html"
endlocal

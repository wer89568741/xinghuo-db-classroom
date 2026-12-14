@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0..\.."
title Xinghuo - Classroom Demo
set "CLASSROOM_PORT=4261"
set "CLASSROOM_DB=.local/demo.sqlite"
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
echo http://127.0.0.1:4261/?demo=1
echo http://127.0.0.1:4261/?demo=10
node.exe --disable-warning=ExperimentalWarning server\index.ts --demo --open
if not errorlevel 1 exit /b 0
:failed
echo 请检查上方提示。演示需要当前工作树的依赖和 Node.js 24 或以上版本。
pause
exit /b 1

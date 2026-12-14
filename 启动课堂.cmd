@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Xinghuo - Database Classroom
set "COURSE_NODE=node.exe"
if exist "runtime\node.exe" set "COURSE_NODE=%~dp0runtime\node.exe"
"%COURSE_NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo 未找到 Node.js 24 或更高版本。请先将 Windows 离线课包完整解压到可写目录。
  goto failed
)
if not exist "node_modules\fastify\package.json" (
  echo 运行文件不完整。请重新解压课包。开发环境可按 README 安装依赖。
  goto failed
)
if not exist "dist\index.html" (
  if exist "runtime\node.exe" (
    echo 授课页面缺失。请重新解压课包。
    goto failed
  )
  call npm.cmd run build
  if errorlevel 1 goto failed
)
"%COURSE_NODE%" --disable-warning=ExperimentalWarning server\index.ts --open
if errorlevel 1 goto failed
exit /b 0

:failed
echo 请检查窗口上方的提示。
pause
exit /b 1

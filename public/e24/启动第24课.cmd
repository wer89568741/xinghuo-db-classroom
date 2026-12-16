@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Xinghuo E24 - SQL Server Classroom
set "NODE_EXE="
if exist "%~dp0runtime\node.exe" set "NODE_EXE=%~dp0runtime\node.exe"
if not defined NODE_EXE where node.exe >nul 2>nul && set "NODE_EXE=node.exe"
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not defined NODE_EXE (
  echo [ERROR] Node.js not found. Double-click index.html for offline simulation.
  pause
  exit /b 1
)
"%NODE_EXE%" "%~dp0server.mjs" 4274 --open
if errorlevel 1 (
  echo.
  echo [ERROR] Failed to start local server. Double-click index.html for offline simulation.
  pause
  exit /b 1
)

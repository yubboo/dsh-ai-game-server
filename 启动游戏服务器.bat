@echo off
setlocal
cd /d "%~dp0"

if not exist "%~dp0scripts\launcher.ps1" (
  echo [ERROR] Missing scripts\launcher.ps1
  pause
  exit /b 1
)

where pwsh.exe >nul 2>nul
if %errorlevel%==0 (
  pwsh.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launcher.ps1"
) else (
  powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launcher.ps1"
)
exit /b %errorlevel%

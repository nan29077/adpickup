@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\preview.ps1" -Action Start -NoBrowser
if errorlevel 1 goto failed
node.exe "%~dp0scripts\preview-tunnel.mjs"
if errorlevel 1 goto failed
exit /b 0

:failed
pause
exit /b 1

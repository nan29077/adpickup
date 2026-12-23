@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\preview.ps1" -Action Start %*
if errorlevel 1 (
    if "%~1"=="" pause
    exit /b 1
)
exit /b 0

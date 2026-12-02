@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Iniciar-BizRadar.ps1" -Shortcuts
if errorlevel 1 pause

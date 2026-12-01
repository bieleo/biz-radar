@echo off
cd /d "%~dp0"
start "" /min powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Iniciar-BizRadar.ps1"
exit /b 0

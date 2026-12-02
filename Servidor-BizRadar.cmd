@echo off
title BizRadar - Servidor local (no cerrar mientras lo uses)
cd /d "%~dp0"
call npm.cmd run dev:local
if errorlevel 1 (
  echo Error al iniciar BizRadar. Revisa el mensaje anterior.
  pause
  exit /b 1
)

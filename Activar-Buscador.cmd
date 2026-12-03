@echo off
setlocal
cd /d "%~dp0"
node scripts\buscador-local.mjs activar
set "RESULTADO=%errorlevel%"
if not "%RESULTADO%"=="0" echo No se ha podido activar el buscador. Revisa el mensaje anterior.
pause
exit /b %RESULTADO%

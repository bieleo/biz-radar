@echo off
cd /d "%~dp0"
echo Deten primero BizRadar con Ctrl+C. No se borrara .wrangler.
git switch bizradar-local-preview
if errorlevel 1 goto fail
git pull --ff-only origin bizradar-local-preview
if errorlevel 1 goto fail
call npm.cmd ci
if errorlevel 1 goto fail
call npm.cmd run test:local
if errorlevel 1 goto fail
call "%~dp0Abrir-BizRadar.cmd"
exit /b %errorlevel%
:fail
echo Actualizacion detenida. Revisa el error. No se ha borrado el CRM.
pause
exit /b 1

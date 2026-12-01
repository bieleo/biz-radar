@echo off
cd /d "%~dp0"
if not exist node_modules\vite (
  call npm.cmd ci
  if errorlevel 1 goto fail
)
echo Abre http://127.0.0.1:5173 cuando aparezca VITE ready.
call npm.cmd run dev:local
if errorlevel 1 goto fail
exit /b 0
:fail
echo Error al arrancar. No se han borrado datos.
pause
exit /b 1

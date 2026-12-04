@echo off
REM Arma el instalador de Altagracia: build\dist\Altagracia-Setup-<version>.exe (ver CLAUDE.md).
REM Necesita Node 22, C:\Python314 e internet la primera vez (paquetes de npm y de pip).
cd /d "%~dp0"
if not exist node_modules call npm install --no-audit --no-fund || goto :error
node armar.mjs %* || goto :error
echo.
echo Listo. Para el disco externo: EXPORTAR_DATOS.bat E:\Altagracia
pause
exit /b 0
:error
echo Fallo el armado. Revisa los mensajes de arriba.
pause
exit /b 1

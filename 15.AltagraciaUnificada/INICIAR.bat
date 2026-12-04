@echo off
REM Altagracia unificada: la suite en tiempo real, el Backtester (App 1) y el bot en una sola app.
REM Usa lo que ya corre (suite 13000, App 1 9000, bot 5000) o lo lanza sin ventana. Cerrar la ventana la deja en la bandeja.
cd /d "%~dp0"

if not exist "node_modules\electron" (
  echo Instalando Electron por primera vez...
  call npm install --no-audit --no-fund || goto :error
)

start "" "node_modules\electron\dist\electron.exe" .
exit /b 0

:error
echo No se pudo instalar Electron. Revisa que Node.js este instalado.
pause
exit /b 1

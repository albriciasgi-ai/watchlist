@echo off
REM Abre la copia local de "Gimnasio Trading" (artefacto de claude.ai), sin claude.ai ni servidor.
set "PAGINA=%~dp0artefactos\10_gimnasio_trading\index.html"
if not exist "%PAGINA%" (
  echo No encuentro %PAGINA%
  pause
  exit /b 1
)
start "" "%PAGINA%"

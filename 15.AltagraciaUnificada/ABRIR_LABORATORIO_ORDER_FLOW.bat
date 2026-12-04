@echo off
REM Abre la copia local de "Laboratorio de Order Flow" (artefacto de claude.ai), sin claude.ai ni servidor.
set "PAGINA=%~dp0artefactos\12_laboratorio_order_flow\index.html"
if not exist "%PAGINA%" (
  echo No encuentro %PAGINA%
  pause
  exit /b 1
)
start "" "%PAGINA%"

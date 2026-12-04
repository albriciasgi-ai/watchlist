@echo off
REM Abre la copia local de "Price ladder y footprint" (artefacto de claude.ai), sin claude.ai ni servidor.
set "PAGINA=%~dp0artefactos\11_price_ladder_footprint\index.html"
if not exist "%PAGINA%" (
  echo No encuentro %PAGINA%
  pause
  exit /b 1
)
start "" "%PAGINA%"

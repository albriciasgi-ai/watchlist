@echo off
setlocal EnableExtensions
REM Arma la carpeta datos\ para instalar Altagracia en otro PC (unos 12 GB), en un disco externo.
REM   EXPORTAR_DATOS.bat E:\Altagracia
REM deja E:\Altagracia\datos\OrderFlowData\... y E:\Altagracia\datos\app1\backtesting_cache, y copia ahi el ultimo
REM Altagracia-Setup-*.exe si ya esta armado. En el PC nuevo: doble clic en el Setup.exe de esa carpeta y marcar
REM «Copiar la historia de mercado del disco».
REM Solo lee de este PC. Sin tape, live ni research (no hacen falta: la suite baja los dias que faltan y Northflank
REM los ultimos 7). Nunca copia la clave de Coinalyze. Correrlo otra vez solo copia lo nuevo.
REM Otra carpeta de datos: set ORDERFLOW_DATA=D:\OrderFlowData antes de correrlo.

if "%~1"=="" (
  echo Uso: EXPORTAR_DATOS.bat CARPETA_DESTINO   ^(por ejemplo E:\Altagracia^)
  exit /b 1
)
set "ORIGEN=%ORDERFLOW_DATA%"
if "%ORIGEN%"=="" set "ORIGEN=C:\Users\inven\OrderFlowData"
set "DEST=%~1\datos"
set "APP1=%~dp0..\1.Altagracia_Crypto_Backtester\Backtester\backend\backtesting_cache"
if not exist "%ORIGEN%\store" (
  echo No encuentro %ORIGEN%\store
  exit /b 1
)
echo Origen: %ORIGEN%
echo Destino: %DEST%
set ERRORES=0
for %%C in (store flow observer strategies liquidations oi funding candles onchain alpaca tools manifest) do (
  if exist "%ORIGEN%\%%C" (
    echo.
    echo === %%C
    robocopy "%ORIGEN%\%%C" "%DEST%\OrderFlowData\%%C" /E /XO /R:1 /W:1 /NP /NFL /NDL /MT:8 /XF coinalyze_key.txt *.lock *.tmp /XD __pycache__ /NJH
    if errorlevel 8 set ERRORES=1
  )
)
if exist "%APP1%" (
  echo.
  echo === velas del backtester de App 1
  robocopy "%APP1%" "%DEST%\app1\backtesting_cache" /E /XO /R:1 /W:1 /NP /NFL /NDL /NJH
)
for %%S in ("%~dp0build\dist\Altagracia-Setup-*.exe") do copy /Y "%%~fS" "%~1\" >nul && echo Copiado %%~nxS
echo.
echo Listo: %DEST%
if "%ERRORES%"=="1" echo ATENCION: robocopy aviso errores en alguna carpeta.
endlocal

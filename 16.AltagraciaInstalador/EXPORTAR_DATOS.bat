@echo off
setlocal EnableExtensions EnableDelayedExpansion
REM Arma la carpeta datos\ para instalar Altagracia en otro PC, en un disco externo o una USB.
REM   EXPORTAR_DATOS.bat E:\Altagracia                     todo (unos 12 GB)
REM   EXPORTAR_DATOS.bat F:\Altagracia BTCUSDT ETHUSDT     solo el almacen (store y flow) de esas monedas, mas lo
REM                                                        liviano; sin las acciones de Alpaca (unos 5 GB con BTC y ETH)
REM Deja <destino>\datos\OrderFlowData\... y <destino>\datos\app1\backtesting_cache, y copia ahi el ultimo
REM Altagracia-Setup-*.exe si ya esta armado. En el otro PC: doble clic en ese Setup.exe y marcar
REM "Copiar la historia de mercado del disco". Por tandas: otro dia, otras monedas a la USB y correr el mismo Setup otra
REM vez en el otro PC: solo copia lo que falta o es mas nuevo, y conserva claves y registros.
REM Solo lee de este PC. Sin tape, live ni research (no hacen falta: la suite baja los dias que faltan y Northflank
REM los ultimos 7). Nunca copia la clave de Coinalyze. Correrlo otra vez solo copia lo nuevo.
REM Otra carpeta de datos: set ORDERFLOW_DATA=D:\OrderFlowData antes de correrlo.

if "%~1"=="" (
  echo Uso: EXPORTAR_DATOS.bat CARPETA_DESTINO [MONEDA ...]
  echo   por ejemplo: EXPORTAR_DATOS.bat F:\Altagracia BTCUSDT ETHUSDT
  exit /b 1
)
set "ORIGEN=%ORDERFLOW_DATA%"
if "%ORIGEN%"=="" set "ORIGEN=C:\Users\inven\OrderFlowData"
set "BASE=%~1"
set "DEST=%~1\datos"
set "APP1=%~dp0..\1.Altagracia_Crypto_Backtester\Backtester\backend\backtesting_cache"
set "MONEDAS="
:monedas
shift
if "%~1"=="" goto :fin_monedas
set "M=%~1"
for %%U in (A B C D E F G H I J K L M N O P Q R S T U V W X Y Z) do set "M=!M:%%U=%%U!"
if not exist "%ORIGEN%\store\!M!" (
  echo No hay almacen de !M! en %ORIGEN%\store
  exit /b 1
)
set "MONEDAS=!MONEDAS! !M!"
goto :monedas
:fin_monedas
if not exist "%ORIGEN%\store" (
  echo No encuentro %ORIGEN%\store
  exit /b 1
)
echo Origen: %ORIGEN%
echo Destino: %DEST%
set ERRORES=0
set "COPIA=/E /XO /R:1 /W:1 /NP /NFL /NDL /MT:8 /XF coinalyze_key.txt *.lock *.tmp /XD __pycache__ /NJH"
if "%MONEDAS%"=="" (
  echo Monedas: todas
  set "CARPETAS=store flow observer strategies liquidations oi funding candles onchain alpaca tools manifest"
) else (
  echo Monedas:%MONEDAS%  ^(sin las acciones de Alpaca^)
  set "CARPETAS=observer strategies liquidations oi funding candles onchain tools manifest"
  for %%M in (%MONEDAS%) do (
    for %%C in (store flow) do (
      if exist "%ORIGEN%\%%C\%%M" (
        echo.
        echo === %%C\%%M
        robocopy "%ORIGEN%\%%C\%%M" "%DEST%\OrderFlowData\%%C\%%M" !COPIA!
        if errorlevel 8 set ERRORES=1
      )
    )
  )
)
for %%C in (%CARPETAS%) do (
  if exist "%ORIGEN%\%%C" (
    echo.
    echo === %%C
    robocopy "%ORIGEN%\%%C" "%DEST%\OrderFlowData\%%C" !COPIA!
    if errorlevel 8 set ERRORES=1
  )
)
if exist "%APP1%" (
  echo.
  echo === velas del backtester de App 1
  robocopy "%APP1%" "%DEST%\app1\backtesting_cache" /E /XO /R:1 /W:1 /NP /NFL /NDL /NJH
)
for %%S in ("%~dp0build\dist\Altagracia-Setup-*.exe") do copy /Y "%%~fS" "%BASE%\" >nul && echo Copiado %%~nxS
echo.
echo Listo: %DEST%
if "%ERRORES%"=="1" echo ATENCION: robocopy aviso errores en alguna carpeta.
endlocal

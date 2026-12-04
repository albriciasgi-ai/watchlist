; Paginas propias del instalador de Altagracia (las incluye electron-builder en su script NSIS).
;
; Despues de elegir la carpeta del programa:
;   1. Datos: la carpeta de datos (claves, registros y la historia de mercado) y «Copiar la historia de mercado del
;      disco» (la carpeta datos\ junto a Setup.exe, que arma EXPORTAR_DATOS.bat).
;   2. Claves: Bybit Demo, Alpaca paper y Coinalyze (opcional). Vacias = se conservan las que haya.
;   3. Opciones: acceso directo, menu Inicio, abrir con Windows y la tarea diaria «App1 Liquidaciones».
; Al instalar corre instalador\instalar.py con el Python que trae el programa (ver ese archivo).
;
; Sin ventanas (Setup.exe /S), para pruebas: /HOME=carpeta /DATOS=carpeta /CLAVES=archivo.ini /OPCIONES=EMIT
; (E escritorio, M menu Inicio, I abrir con Windows, T tarea) /TAREA=nombre y, al final, /D=carpeta del programa.

!include nsDialogs.nsh
!include LogicLib.nsh
!include FileFunc.nsh
!include MUI2.nsh

!ifndef BUILD_UNINSTALLER
Var HomeDir
Var DatosDir
Var CopiarDatos
Var BybitKey
Var BybitSecret
Var AlpacaKey
Var AlpacaSecret
Var CoinKey
Var OptEscritorio
Var OptMenu
Var OptWindows
Var OptTarea
Var ClavesIni
Var TareaNombre
Var hHome
Var hDatos
Var hCopiar
Var hBK
Var hBS
Var hAK
Var hAS
Var hCK
Var hE
Var hM
Var hI
Var hT

Function AltaLeerOpciones
  ReadRegStr $HomeDir HKCU "Software\Altagracia" "Home"
  ${If} $HomeDir == ""
    StrCpy $HomeDir "$PROFILE\AltagraciaDatos"
  ${EndIf}
  StrCpy $DatosDir "$EXEDIR\datos"
  StrCpy $CopiarDatos "0"
  ${If} ${FileExists} "$EXEDIR\datos\OrderFlowData\*.*"
    StrCpy $CopiarDatos "1"
  ${EndIf}
  StrCpy $OptEscritorio "1"
  StrCpy $OptMenu "1"
  StrCpy $OptWindows "0"
  StrCpy $OptTarea "1"
  StrCpy $ClavesIni ""
  StrCpy $TareaNombre ""
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/HOME=" $R1
  ${IfNot} ${Errors}
    StrCpy $HomeDir $R1
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/DATOS=" $R1
  ${IfNot} ${Errors}
    StrCpy $DatosDir $R1
    StrCpy $CopiarDatos "1"
  ${Else}
    ${If} ${Silent}
      StrCpy $CopiarDatos "0"
    ${EndIf}
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/CLAVES=" $R1
  ${IfNot} ${Errors}
    StrCpy $ClavesIni $R1
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/TAREA=" $R1
  ${IfNot} ${Errors}
    StrCpy $TareaNombre $R1
  ${EndIf}
  ${If} ${Silent}
    StrCpy $OptEscritorio "0"
    StrCpy $OptMenu "0"
    StrCpy $OptWindows "0"
    StrCpy $OptTarea "0"
    ClearErrors
    ${GetOptions} $R0 "/OPCIONES=" $R1
    ${IfNot} ${Errors}
      StrCpy $R3 0
      ${Do}
        StrCpy $R2 $R1 1 $R3
        ${If} $R2 == ""
          ${ExitDo}
        ${EndIf}
        ${If} $R2 == "E"
          StrCpy $OptEscritorio "1"
        ${ElseIf} $R2 == "M"
          StrCpy $OptMenu "1"
        ${ElseIf} $R2 == "I"
          StrCpy $OptWindows "1"
        ${ElseIf} $R2 == "T"
          StrCpy $OptTarea "1"
        ${EndIf}
        IntOp $R3 $R3 + 1
      ${Loop}
    ${EndIf}
  ${EndIf}
FunctionEnd

; ---------- pagina 1: datos ----------
Function AltaPaginaDatos
  !insertmacro MUI_HEADER_TEXT "Carpeta de datos" "Tus claves, tus registros y la historia de mercado"
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateLabel} 0 0 100% 24u "Aquí se guardan las claves, la configuración, el journal, el Observador y la historia de mercado. Actualizar el programa nunca la borra."
  ${NSD_CreateDirRequest} 0 28u 78% 12u "$HomeDir"
  Pop $hHome
  ${NSD_CreateBrowseButton} 80% 27u 20% 14u "Examinar..."
  Pop $0
  ${NSD_OnClick} $0 AltaBuscarHome
  ${NSD_CreateCheckbox} 0 54u 100% 12u "Copiar la historia de mercado del disco (carpeta datos\, unos 12 GB)"
  Pop $hCopiar
  ${If} $CopiarDatos == "1"
    ${NSD_Check} $hCopiar
  ${EndIf}
  ${NSD_CreateDirRequest} 0 70u 78% 12u "$DatosDir"
  Pop $hDatos
  ${NSD_CreateBrowseButton} 80% 69u 20% 14u "Examinar..."
  Pop $0
  ${NSD_OnClick} $0 AltaBuscarDatos
  ${NSD_CreateLabel} 0 90u 100% 40u "La arma EXPORTAR_DATOS.bat en el PC de origen: store, flow, observer, strategies, liquidations, oi, funding, candles, onchain y alpaca. Solo se copia lo que falta o es más nuevo. Sin ella, la suite baja los días que faltan y Northflank los últimos 7."
  nsDialogs::Show
FunctionEnd

Function AltaBuscarHome
  ${NSD_GetText} $hHome $0
  nsDialogs::SelectFolderDialog "Carpeta de datos de Altagracia" "$0"
  Pop $0
  ${If} $0 != "error"
    ${NSD_SetText} $hHome "$0"
  ${EndIf}
FunctionEnd

Function AltaBuscarDatos
  ${NSD_GetText} $hDatos $0
  nsDialogs::SelectFolderDialog "Carpeta datos\ (la que armó EXPORTAR_DATOS.bat)" "$0"
  Pop $0
  ${If} $0 != "error"
    ${NSD_SetText} $hDatos "$0"
  ${EndIf}
FunctionEnd

Function AltaSalirDatos
  ${NSD_GetText} $hHome $HomeDir
  ${NSD_GetText} $hDatos $DatosDir
  ${NSD_GetState} $hCopiar $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $CopiarDatos "1"
    ${IfNot} ${FileExists} "$DatosDir\OrderFlowData\*.*"
      MessageBox MB_OK|MB_ICONEXCLAMATION "No encuentro $DatosDir\OrderFlowData. Elige la carpeta datos\ que armó EXPORTAR_DATOS.bat, o quita la marca."
      Abort
    ${EndIf}
  ${Else}
    StrCpy $CopiarDatos "0"
  ${EndIf}
  ${If} $HomeDir == ""
    MessageBox MB_OK|MB_ICONEXCLAMATION "Elige la carpeta de datos."
    Abort
  ${EndIf}
FunctionEnd

; ---------- pagina 2: claves ----------
Function AltaPaginaClaves
  !insertmacro MUI_HEADER_TEXT "Claves" "Se guardan solo en la carpeta de datos de este PC"
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateLabel} 0 0 100% 18u "Vacías = se conservan las que ya haya (al actualizar). Bybit queda siempre en Demo y Alpaca en paper; pasar a Real se hace en el bot, a propósito."
  ${NSD_CreateLabel} 0 22u 30% 10u "Bybit Demo: API key"
  ${NSD_CreateText} 32% 20u 68% 12u ""
  Pop $hBK
  ${NSD_CreateLabel} 0 37u 30% 10u "Bybit Demo: secreto"
  ${NSD_CreatePassword} 32% 35u 68% 12u ""
  Pop $hBS
  ${NSD_CreateLabel} 0 57u 30% 10u "Alpaca paper: key ID"
  ${NSD_CreateText} 32% 55u 68% 12u ""
  Pop $hAK
  ${NSD_CreateLabel} 0 72u 30% 10u "Alpaca paper: secreto"
  ${NSD_CreatePassword} 32% 70u 68% 12u ""
  Pop $hAS
  ${NSD_CreateLabel} 0 92u 30% 10u "Coinalyze (opcional)"
  ${NSD_CreatePassword} 32% 90u 68% 12u ""
  Pop $hCK
  ${NSD_CreateLabel} 0 108u 100% 20u "Coinalyze da las liquidaciones finas de unos 20 días; sin su clave, la tarea diaria usa solo MarginPad."
  nsDialogs::Show
FunctionEnd

Function AltaSalirClaves
  ${NSD_GetText} $hBK $BybitKey
  ${NSD_GetText} $hBS $BybitSecret
  ${NSD_GetText} $hAK $AlpacaKey
  ${NSD_GetText} $hAS $AlpacaSecret
  ${NSD_GetText} $hCK $CoinKey
FunctionEnd

; ---------- pagina 3: opciones ----------
Function AltaPaginaOpciones
  !insertmacro MUI_HEADER_TEXT "Opciones" "Accesos y tareas de Windows"
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateCheckbox} 0 0 100% 12u "Acceso directo en el escritorio"
  Pop $hE
  ${NSD_CreateCheckbox} 0 16u 100% 12u "Acceso en el menú Inicio"
  Pop $hM
  ${NSD_CreateCheckbox} 0 32u 100% 12u "Abrir al iniciar Windows (en la bandeja)"
  Pop $hI
  ${NSD_CreateCheckbox} 0 48u 100% 12u "Tarea diaria «App1 Liquidaciones» (7:30)"
  Pop $hT
  ${If} $OptEscritorio == "1"
    ${NSD_Check} $hE
  ${EndIf}
  ${If} $OptMenu == "1"
    ${NSD_Check} $hM
  ${EndIf}
  ${If} $OptWindows == "1"
    ${NSD_Check} $hI
  ${EndIf}
  ${If} $OptTarea == "1"
    ${NSD_Check} $hT
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function AltaSalirOpciones
  ${NSD_GetState} $hE $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $OptEscritorio "1"
  ${Else}
    StrCpy $OptEscritorio "0"
  ${EndIf}
  ${NSD_GetState} $hM $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $OptMenu "1"
  ${Else}
    StrCpy $OptMenu "0"
  ${EndIf}
  ${NSD_GetState} $hI $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $OptWindows "1"
  ${Else}
    StrCpy $OptWindows "0"
  ${EndIf}
  ${NSD_GetState} $hT $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $OptTarea "1"
  ${Else}
    StrCpy $OptTarea "0"
  ${EndIf}
FunctionEnd
!endif

!macro customInit
  Call AltaLeerOpciones
!macroend

!macro customPageAfterChangeDir
  Page custom AltaPaginaDatos AltaSalirDatos
  Page custom AltaPaginaClaves AltaSalirClaves
  Page custom AltaPaginaOpciones AltaSalirOpciones
!macroend

!macro customInstall
  CreateDirectory "$HomeDir"
  WriteRegStr HKCU "Software\Altagracia" "Home" "$HomeDir"
  WriteRegStr HKCU "Software\Altagracia" "Programa" "$INSTDIR"
  ; Las claves pasan a instalar.py por un .ini temporal que el borra (nunca por la linea de comandos)
  ${If} $ClavesIni == ""
    StrCpy $ClavesIni "$PLUGINSDIR\claves.ini"
    Delete "$ClavesIni"
    WriteINIStr "$ClavesIni" "bybit" "key" "$BybitKey"
    WriteINIStr "$ClavesIni" "bybit" "secret" "$BybitSecret"
    WriteINIStr "$ClavesIni" "alpaca" "key" "$AlpacaKey"
    WriteINIStr "$ClavesIni" "alpaca" "secret" "$AlpacaSecret"
    WriteINIStr "$ClavesIni" "coinalyze" "key" "$CoinKey"
  ${EndIf}
  StrCpy $R5 '"$INSTDIR\resources\python\python.exe" -I -B "$INSTDIR\resources\instalador\instalar.py" --programa "$INSTDIR\resources" --home "$HomeDir" --claves "$ClavesIni"'
  ${If} $CopiarDatos == "1"
    StrCpy $R5 '$R5 --datos "$DatosDir"'
    DetailPrint "Copiando la historia de mercado (puede tardar varios minutos)..."
  ${EndIf}
  ${If} $OptTarea == "1"
    StrCpy $R5 '$R5 --tarea'
    ${If} $TareaNombre != ""
      StrCpy $R5 '$R5 --tarea-nombre "$TareaNombre"'
    ${EndIf}
    ${If} $TareaNombre == ""
      WriteRegStr HKCU "Software\Altagracia" "Tarea" "App1 Liquidaciones"
    ${Else}
      WriteRegStr HKCU "Software\Altagracia" "Tarea" "$TareaNombre"
    ${EndIf}
  ${EndIf}
  nsExec::ExecToLog $R5
  Pop $0
  ${If} $0 != "0"
    DetailPrint "Atención: el último paso terminó con $0. Revisa $HomeDir\instalacion.log"
  ${EndIf}
  ${If} $OptEscritorio == "1"
    CreateShortCut "$DESKTOP\Altagracia.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
    WriteRegStr HKCU "Software\Altagracia" "Escritorio" "1"
  ${EndIf}
  ${If} $OptMenu == "1"
    CreateShortCut "$SMPROGRAMS\Altagracia.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
    WriteRegStr HKCU "Software\Altagracia" "Menu" "1"
  ${EndIf}
  ${If} $OptWindows == "1"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Altagracia" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --oculta'
  ${EndIf}
!macroend

!macro customUnInstall
  ; Al actualizar (otro Setup encima) no se quita nada: solo al desinstalar de verdad. Los datos nunca se borran.
  ${ifNot} ${isUpdated}
    ReadRegStr $0 HKCU "Software\Altagracia" "Escritorio"
    ${If} $0 == "1"
      Delete "$DESKTOP\Altagracia.lnk"
    ${EndIf}
    ReadRegStr $0 HKCU "Software\Altagracia" "Menu"
    ${If} $0 == "1"
      Delete "$SMPROGRAMS\Altagracia.lnk"
    ${EndIf}
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Altagracia"
    StrCpy $1 $0 1 1
    ${If} $0 != ""
      Push $0
      Push "$INSTDIR"
      Call un.AltaContiene
      Pop $1
      ${If} $1 == "1"
        DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Altagracia"
      ${EndIf}
    ${EndIf}
    ReadRegStr $0 HKCU "Software\Altagracia" "Tarea"
    ${If} $0 != ""
      nsExec::Exec 'schtasks /Delete /F /TN "$0"'
      Pop $0
    ${EndIf}
    DeleteRegValue HKCU "Software\Altagracia" "Programa"
    DeleteRegValue HKCU "Software\Altagracia" "Escritorio"
    DeleteRegValue HKCU "Software\Altagracia" "Menu"
    DeleteRegValue HKCU "Software\Altagracia" "Tarea"
  ${endIf}
!macroend

!ifdef BUILD_UNINSTALLER
; ¿$0 (pila: texto, aguja) contiene la carpeta del programa? 1 o 0
Function un.AltaContiene
  Exch $R1 ; aguja
  Exch
  Exch $R0 ; texto
  Push $R2
  Push $R3
  Push $R4
  StrLen $R3 $R1
  StrCpy $R4 0
  StrCpy $R2 "0"
  ${Do}
    StrCpy $0 $R0 $R3 $R4
    ${If} $0 == ""
      ${ExitDo}
    ${EndIf}
    ${If} $0 == $R1
      StrCpy $R2 "1"
      ${ExitDo}
    ${EndIf}
    IntOp $R4 $R4 + 1
  ${Loop}
  StrCpy $R0 $R2
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Exch $R0
FunctionEnd
!endif

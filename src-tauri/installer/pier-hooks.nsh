; Pier's additions to Tauri's NSIS installer (tauri.windows-plus.conf.json -> installerHooks).
;
; The template already does this: the Start Menu shortcut carries the app's ID (Windows needs that
; to show its notifications), and the uninstaller only removes harbor://, stremio:// and shortcuts
; that point at this copy. An official Harbor or Stremio beside Pier must keep working.

Var PierHarborName
Var PierHarborIcon
Var PierHarborCommand
Var PierStremioName
Var PierStremioIcon
Var PierStremioCommand

; The template takes over both kinds of link while installing. Remember who had them...
!macro PierRememberLink SCHEME NAMEVAR ICONVAR COMMANDVAR
  ReadRegStr ${NAMEVAR} HKCU "Software\Classes\${SCHEME}" ""
  ReadRegStr ${ICONVAR} HKCU "Software\Classes\${SCHEME}\DefaultIcon" ""
  ReadRegStr ${COMMANDVAR} HKCU "Software\Classes\${SCHEME}\shell\open\command" ""
  ClearErrors
!macroend

; ...and give them back. The app itself claims the links it may have when it starts
; (src-tauri/src/win_identity.rs), and returns stremio:// when it closes.
!macro PierReturnLink SCHEME NAMEVAR ICONVAR COMMANDVAR
  ReadRegStr $0 HKCU "Software\Classes\${SCHEME}\shell\open\command" ""
  ${If} $0 == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  ${AndIf} ${COMMANDVAR} != $0
    DeleteRegKey HKCU "Software\Classes\${SCHEME}"
    ${If} ${COMMANDVAR} != ""
      WriteRegStr HKCU "Software\Classes\${SCHEME}" "" "${NAMEVAR}"
      WriteRegStr HKCU "Software\Classes\${SCHEME}" "URL Protocol" ""
      ${If} ${ICONVAR} != ""
        WriteRegStr HKCU "Software\Classes\${SCHEME}\DefaultIcon" "" "${ICONVAR}"
      ${EndIf}
      WriteRegStr HKCU "Software\Classes\${SCHEME}\shell\open\command" "" "${COMMANDVAR}"
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

; Pier remembers who opened stremio:// before it (src-tauri/src/win_identity.rs) and returns it when
; it closes. When it could not, the uninstaller does: only while the link is still ours, and only to
; a program that is still there. Otherwise the template removes our link.
!macro PierGiveBackStremio
  ReadRegStr $0 HKCU "Software\Classes\stremio\shell\open\command" ""
  ${If} $0 == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
    ReadRegStr $1 HKCU "Software\${BUNDLEID}.stremio-before" "Command"
    ; $2 becomes the program in that command: up to the closing quote, or up to .exe without quotes.
    StrCpy $2 $1
    StrCpy $3 0
    StrCpy $4 $1 1
    ${If} $4 == "$\""
      StrCpy $2 $1 "" 1
      ${Do}
        StrCpy $4 $2 1 $3
        ${If} $4 == "$\""
        ${OrIf} $4 == ""
          ${ExitDo}
        ${EndIf}
        IntOp $3 $3 + 1
      ${Loop}
    ${Else}
      ${Do}
        StrCpy $4 $2 4 $3
        ${If} $4 == ".exe"
          IntOp $3 $3 + 4
          ${ExitDo}
        ${EndIf}
        ${If} $4 == ""
          ${ExitDo}
        ${EndIf}
        IntOp $3 $3 + 1
      ${Loop}
    ${EndIf}
    StrCpy $2 $2 $3
    ${If} $2 != ""
    ${AndIf} $2 != "$INSTDIR\${MAINBINARYNAME}.exe"
    ${AndIf} ${FileExists} "$2"
      ReadRegStr $3 HKCU "Software\${BUNDLEID}.stremio-before" "Name"
      ReadRegStr $4 HKCU "Software\${BUNDLEID}.stremio-before" "Icon"
      ${If} $3 == ""
        StrCpy $3 "URL:stremio"
      ${EndIf}
      DeleteRegKey HKCU "Software\Classes\stremio"
      WriteRegStr HKCU "Software\Classes\stremio" "" "$3"
      WriteRegStr HKCU "Software\Classes\stremio" "URL Protocol" ""
      ${If} $4 != ""
        WriteRegStr HKCU "Software\Classes\stremio\DefaultIcon" "" "$4"
      ${EndIf}
      WriteRegStr HKCU "Software\Classes\stremio\shell\open\command" "" "$1"
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

; Stops helper programs (mpv, ffmpeg, yt-dlp, the extension and game engines) that run from this
; install folder, so their files can be replaced. Matches by full path, never by name alone: the
; same programs may be running for something else.
!macro PierStopHelpers
  Push $0
  Push $1
  System::Call 'kernel32::SetEnvironmentVariable(t "PIER_DIR", t "$INSTDIR\")'
  nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -Command "$$d=$$env:PIER_DIR; if ($$d.Length -gt 4) { Get-Process | Where-Object { $$_.Path -and $$_.Path.StartsWith($$d,[StringComparison]::OrdinalIgnoreCase) -and $$_.Name -ne 'uninstall' } | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 400 }"`
  Pop $0
  Pop $1
  System::Call 'kernel32::SetEnvironmentVariable(t "PIER_DIR", t "")'
  Pop $1
  Pop $0
!macroend

; Folders made only of this app's own bundled parts.
!macro PierRemoveParts
  RMDir /r "$INSTDIR\resources\capstan"
  RMDir /r "$INSTDIR\resources\pokemon-engine"
  RMDir /r "$INSTDIR\resources\moonshine"
  RMDir /r "$INSTDIR\resources\harbor-stream-blocker"
!macroend

; The template keeps the video type's previous owner in a "PierVideo_backup" value, but a second
; install or an update would overwrite that with Pier itself. Put the old owner back first. The test
; build has no file types, so it must leave these alone.
!macro PierRestoreVideoType EXT
  ReadRegStr $0 HKCU "Software\Classes\.${EXT}" ""
  ${If} $0 == "PierVideo"
    ReadRegStr $0 HKCU "Software\Classes\.${EXT}" "PierVideo_backup"
    ${If} $0 == ""
    ${OrIf} $0 == "PierVideo"
      DeleteRegValue HKCU "Software\Classes\.${EXT}" ""
    ${Else}
      WriteRegStr HKCU "Software\Classes\.${EXT}" "" "$0"
    ${EndIf}
  ${EndIf}
  DeleteRegValue HKCU "Software\Classes\.${EXT}" "PierVideo_backup"
  DeleteRegKey /ifempty HKCU "Software\Classes\.${EXT}"
  ClearErrors
!macroend
!macro PierRestoreVideoTypes
  !if "${BUNDLEID}" == "io.github.dynnx.harborplus"
    !insertmacro PierRestoreVideoType "mkv"
    !insertmacro PierRestoreVideoType "mp4"
    !insertmacro PierRestoreVideoType "avi"
    !insertmacro PierRestoreVideoType "mov"
    !insertmacro PierRestoreVideoType "webm"
    !insertmacro PierRestoreVideoType "m4v"
  !endif
!macroend

!macro NSIS_HOOK_PREINSTALL
  ; Asks first, or closes Pier itself during an update.
  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  !insertmacro PierStopHelpers
  ; An update must not leave files of the old version in these folders.
  !insertmacro PierRemoveParts
  !insertmacro PierRestoreVideoTypes
  !insertmacro PierRememberLink "harbor" $PierHarborName $PierHarborIcon $PierHarborCommand
  !insertmacro PierRememberLink "stremio" $PierStremioName $PierStremioIcon $PierStremioCommand
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro PierReturnLink "harbor" $PierHarborName $PierHarborIcon $PierHarborCommand
  !insertmacro PierReturnLink "stremio" $PierStremioName $PierStremioIcon $PierStremioCommand
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  !insertmacro PierStopHelpers
  ; The uninstaller asks "Delete the application data" on screen. A silent removal can ask for the
  ; same with: uninstall.exe /S /DELETEDATA
  ${GetOptions} $CMDLINE "/DELETEDATA" $0
  ${IfNot} ${Errors}
    StrCpy $DeleteAppDataCheckboxState 1
  ${EndIf}
  ${If} $UpdateMode <> 1
    !insertmacro PierGiveBackStremio
  ${EndIf}
  ClearErrors
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    !insertmacro PierRemoveParts
    RMDir "$INSTDIR\resources"
    RMDir "$INSTDIR\notices"
    RMDir "$INSTDIR\fonts"
    RMDir "$INSTDIR"
    !insertmacro PierRestoreVideoTypes
    ; What the app and Windows noted under the app's own ID.
    DeleteRegKey HKCU "Software\Classes\AppUserModelId\${BUNDLEID}"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\${BUNDLEID}"
    DeleteRegKey HKCU "Software\${BUNDLEID}.stremio-before"
    ClearErrors
  ${EndIf}
!macroend

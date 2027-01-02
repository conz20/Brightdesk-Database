; Offers Brightdesk Database under "Open with" in Windows for the files it can open.
; It never changes which program opens a file that already has one, such as Microsoft Office or another Brightdesk product.
; SHCTX is this person or the whole computer, as chosen in the installer.

!macro offerFor EXT KIND LABEL
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Database.${KIND}" "" "${LABEL}"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Database.${KIND}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Database.${KIND}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Database.${KIND}" ""
!macroend

!macro forgetFor EXT KIND
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Database.${KIND}"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}"
  DeleteRegKey SHCTX "Software\Classes\Brightdesk.Database.${KIND}"
!macroend

; Windows looks at the list of file types again.
!macro tellWindowsAboutFileTypes
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customInstall
  !insertmacro offerFor "bddb" "Database" "Brightdesk database"
  !insertmacro tellWindowsAboutFileTypes
!macroend

!macro customUnInstall
  !insertmacro forgetFor "bddb" "Database"
  !insertmacro tellWindowsAboutFileTypes
!macroend

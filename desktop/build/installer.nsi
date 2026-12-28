; PDFSmith for Windows — the installer. Installs for you alone (no administrator needed), like most apps from the web:
; the program in %LOCALAPPDATA%\Programs\PDFSmith, PDFSmith on the Start menu and the desktop, "Open with › PDFSmith"
; for PDFs, and an entry in Settings › Apps to uninstall it. Your work (markups, stamps, tool sets) is in
; %APPDATA%\PDFSmith and stays when you update or uninstall it.
; Built with makensis (Windows or Linux): makensis -DVERSION=1.82.0 -DSRC=<dist/win-unpacked> -DOUTFILE=<setup.exe> installer.nsi
Unicode true
ManifestDPIAware true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!ifndef VERSION
  !error "VERSION is needed: -DVERSION=1.82.0"
!endif
!ifndef SRC
  !error "SRC is needed: -DSRC=dist/win-unpacked"
!endif
!ifndef OUTFILE
  !define OUTFILE "PDFSmith-Setup-${VERSION}.exe"
!endif
!define APP "PDFSmith"
!define EXE "PDFSmith.exe"
!define UNINSTALLER "Uninstall PDFSmith.exe"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PDFSmith"
!define PROGID "PDFSmith.PDF"
!define DRAWID "PDFSmith.Drawing"
; the other kinds of file it opens (as in main.js: OPENS): in Open with, not in place of the program they open in now
!macro AlsoOpens EXT
  WriteRegStr HKCU "Software\Classes\${EXT}\OpenWithProgids" "${DRAWID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" "${EXT}" ""
  WriteRegStr HKCU "Software\PDFSmith\Capabilities\FileAssociations" "${EXT}" "${DRAWID}"
!macroend
!macro NoMore EXT
  DeleteRegValue HKCU "Software\Classes\${EXT}\OpenWithProgids" "${DRAWID}"
!macroend

Name "${APP}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\PDFSmith"
InstallDirRegKey HKCU "Software\PDFSmith" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "PDFSmith ${VERSION}"
ShowInstDetails nevershow
ShowUninstDetails nevershow

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "PDFSmith"
VIAddVersionKey "FileDescription" "PDFSmith installer"
VIAddVersionKey "CompanyName" "PDFSmith"
VIAddVersionKey "LegalCopyright" "PDFSmith"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "PDFSmith ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "PDF markup, measurement and takeoff, like Bluebeam — with your files on this computer.$\r$\n$\r$\nPDFSmith is installed for you (no administrator needed), on the Start menu and the desktop, and offered for PDFs (right-click a PDF › Open with › PDFSmith).$\r$\n$\r$\nClick Install to go on."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open PDFSmith"
!define MUI_FINISHPAGE_TEXT "PDFSmith is installed.$\r$\n$\r$\nTo open your PDFs with it: right-click a PDF › Open with › PDFSmith (tick Always to make it the one for PDFs)."

!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeInstall
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; the welcome page's Next is the Install button
Function WelcomeInstall
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:&Install"
FunctionEnd

; PDFSmith running: closed first — by the installer, when you say so (its window may be where you can't see it). Asked to
; close as its X does, which saves with autosave on; one that doesn't answer in a few seconds is ended. The work is kept
; on this computer as you go, either way. (A silent install doesn't close it: it stops.)
!ifndef CLOSE_SD
  !define CLOSE_SD IDCANCEL
!endif
!macro IS_RUNNING
    nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${EXE}" /NH | find /I "${EXE}"'
    Pop $0
    Pop $1
!macroend
!macro WAIT_CLOSED
  look:
    !insertmacro IS_RUNNING
    StrCmp $0 "0" 0 closed
    MessageBox MB_OKCANCEL|MB_ICONINFORMATION "PDFSmith is running, even if you can't see its window.$\r$\n$\r$\nClick OK to close it and go on. Your drawings and markups are kept on this computer." /SD ${CLOSE_SD} IDOK closeit
    Abort
  closeit:
    nsExec::Exec 'taskkill /IM "${EXE}"'
    Pop $0
    StrCpy $2 0
  waiting:
    Sleep 500
    !insertmacro IS_RUNNING
    StrCmp $0 "0" 0 closed
    IntOp $2 $2 + 1
    IntCmp $2 12 0 waiting 0
    nsExec::Exec 'taskkill /F /T /IM "${EXE}"'
    Pop $0
    Sleep 1000
    Goto look
  closed:
!macroend

Function .onInit
  !insertmacro WAIT_CLOSED
FunctionEnd

Function un.onInit
  !insertmacro WAIT_CLOSED
FunctionEnd

Section "PDFSmith" SecMain
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  ; an older version's program files go first (not your work: that's in %APPDATA%\PDFSmith)
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC}/*.*"
  WriteUninstaller "$INSTDIR\${UNINSTALLER}"

  CreateShortcut "$SMPROGRAMS\PDFSmith.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "PDF markup, measurement and takeoff"
  CreateShortcut "$DESKTOP\PDFSmith.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "PDF markup, measurement and takeoff"

  ; Open with › PDFSmith, for PDFs (Windows asks before it becomes the one for PDFs)
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "PDF document"
  WriteRegStr HKCU "Software\Classes\${PROGID}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.pdf\OpenWithProgids" "${PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}" "FriendlyAppName" "PDFSmith"
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".pdf" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\PDFSmith\Capabilities" "ApplicationName" "PDFSmith"
  WriteRegStr HKCU "Software\PDFSmith\Capabilities" "ApplicationDescription" "PDF markup, measurement and takeoff"
  WriteRegStr HKCU "Software\PDFSmith\Capabilities\FileAssociations" ".pdf" "${PROGID}"
  WriteRegStr HKCU "Software\Classes\${DRAWID}" "" "PDFSmith drawing"
  WriteRegStr HKCU "Software\Classes\${DRAWID}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${DRAWID}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  !insertmacro AlsoOpens ".fdf"
  !insertmacro AlsoOpens ".xfdf"
  !insertmacro AlsoOpens ".dwg"
  !insertmacro AlsoOpens ".dxf"
  !insertmacro AlsoOpens ".skp"
  WriteRegStr HKCU "Software\RegisteredApplications" "PDFSmith" "Software\PDFSmith\Capabilities"

  ; Settings › Apps: to uninstall it
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "PDFSmith"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "PDFSmith"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\${UNINSTALLER}"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\${UNINSTALLER}" /S'
  WriteRegStr HKCU "${UNINST_KEY}" "URLInfoAbout" "https://lugoismael711-boop.github.io/PDFSmith/"
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"
  WriteRegStr HKCU "Software\PDFSmith" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\PDFSmith" "Version" "${VERSION}"

  ; Explorer: the new icons and Open with
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\PDFSmith.lnk"
  Delete "$DESKTOP\PDFSmith.lnk"
  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "${PROGID}"
  DeleteRegKey HKCU "Software\Classes\${DRAWID}"
  !insertmacro NoMore ".fdf"
  !insertmacro NoMore ".xfdf"
  !insertmacro NoMore ".dwg"
  !insertmacro NoMore ".dxf"
  !insertmacro NoMore ".skp"
  DeleteRegKey HKCU "Software\Classes\Applications\${EXE}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "PDFSmith"
  DeleteRegKey HKCU "Software\PDFSmith"
  DeleteRegKey HKCU "${UNINST_KEY}"
  ; the program only: your work in %APPDATA%\PDFSmith stays
  RMDir /r "$INSTDIR"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

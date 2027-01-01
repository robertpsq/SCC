@echo off
title SCC - Sheriff's Communications Center
cd /d "%~dp0"
if exist "node_modules\electron\dist\electron.exe" (
  start "" "node_modules\electron\dist\electron.exe" .
) else (
  echo Electron not installed - opening in Microsoft Edge app mode. Run "npm install" for the desktop build.
  start "" msedge --app="file:///%~dp0index.html"
)

@echo off
:: Enable Developer Mode on Windows (requires admin)
:: This allows creating symbolic links without admin privileges
:: Required for electron-builder to extract winCodeSign tool

echo Enabling Developer Mode...
powershell -Command "Start-Process powershell -ArgumentList '-Command', 'reg add \"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock\" /v AllowDevelopmentWithoutDevLicense /t REG_DWORD /d 1 /f' -Verb RunAs -Wait"
echo Done! Please restart your computer for changes to take effect.
echo After restart, run: npm run electron:build

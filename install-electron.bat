@echo off
set PATH=C:\Program Files\nodejs;%PATH%
cd /d "%~dp0"

echo Установка зависимостей...
call npm install

echo Загрузка Electron...
node node_modules\electron\install.js

if not exist "node_modules\electron\dist\electron.exe" (
  echo Распаковка Electron вручную...
  for /f "delims=" %%i in ('node -e "const {downloadArtifact}=require('@electron/get');downloadArtifact({version:'33.2.1',artifactName:'electron',platform:'win32',arch:'x64'}).then(p=>console.log(p))"') do set ZIP=%%i
  powershell -Command "Expand-Archive -Path '%ZIP%' -DestinationPath 'node_modules\electron\dist' -Force"
  echo electron.exe> node_modules\electron\path.txt
)

echo Готово! Запустите start.bat

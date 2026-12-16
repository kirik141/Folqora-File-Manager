@echo off
cd /d "%~dp0"

REM Node is often in PATH, or in Program Files\nodejs, or in a portable unzip like node-v*-win-x64
set "NODE_HOME="
where node >nul 2>&1 && for /f "delims=" %%I in ('where node') do if not defined NODE_HOME set "NODE_HOME=%%~dpI"

if not defined NODE_HOME if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_HOME=%ProgramFiles%\nodejs\"
if not defined NODE_HOME if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_HOME=%ProgramFiles(x86)%\nodejs\"
if not defined NODE_HOME if exist "%LocalAppData%\Programs\nodejs\node.exe" set "NODE_HOME=%LocalAppData%\Programs\nodejs\"

if not defined NODE_HOME (
  for /d %%D in ("%ProgramFiles%\nodejs\node-v*-win-x64") do (
    if exist "%%D\node.exe" set "NODE_HOME=%%D\"
  )
)
if not defined NODE_HOME (
  for /d %%D in ("%ProgramFiles%\nodejs\*") do (
    if exist "%%D\node.exe" set "NODE_HOME=%%D\"
  )
)

if defined NODE_HOME set "PATH=%NODE_HOME%;%PATH%"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js не найден. Установите Node.js или положите node.exe в PATH.
  echo Ожидаемый путь: C:\Program Files\nodejs\
  pause
  exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo Electron не установлен. Запускаю установку...
  call npm install
  if exist "node_modules\electron\install.js" node node_modules\electron\install.js
)

echo Запуск Folqora-File-Manager...
call npm run electron:dev
if errorlevel 1 pause

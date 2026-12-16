@echo off
cd /d "%~dp0"
set "FOLQORA_DEV=0"
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0"

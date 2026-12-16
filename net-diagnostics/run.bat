@echo off
chcp 65001 >nul
cd /d "%~dp0"
where python >nul 2>nul && (python app.py & goto :eof)
where py >nul 2>nul && (py app.py & goto :eof)
echo Python not found. Install Python from https://www.python.org/downloads/ and tick "Add python.exe to PATH".
pause

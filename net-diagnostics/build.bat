@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -m pip install --upgrade pyinstaller || py -m pip install --upgrade pyinstaller
python -m PyInstaller --noconfirm --clean --onefile --windowed --name "NetDiagnostics" app.py || py -m PyInstaller --noconfirm --clean --onefile --windowed --name "NetDiagnostics" app.py
echo.
echo Built: dist\NetDiagnostics.exe
pause

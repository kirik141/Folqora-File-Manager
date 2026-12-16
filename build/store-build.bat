@echo off
:: Build script for Microsoft Store (APPX)
:: Prerequisites:
:: 1. Enable Developer Mode: run build/enable-dev-mode.bat as admin
:: 2. Or install Windows SDK with MakeAppx tool

echo ========================================
echo  Folqora-File-Manager - Store Build
echo ========================================
echo.

:: Step 1: Build frontend and electron
echo [1/3] Building frontend and electron...
call npm run build
if %errorlevel% neq 0 (
    echo Build failed!
    exit /b 1
)

:: Step 2: Generate store assets
echo [2/3] Generating store assets...
node build/generate-icons.js
node build/generate-store-assets.js

:: Step 3: Build APPX package
echo [3/3] Building APPX package...
echo.
echo NOTE: APPX build requires Developer Mode enabled on Windows.
echo If build fails with symlink errors, run: build/enable-dev-mode.bat
echo.
call npx electron-builder --win appx

if %errorlevel% equ 0 (
    echo.
    echo ========================================
    echo  Build successful!
    echo  Output: release\Folqora-File-Manager *.appx
    echo ========================================
    echo.
    echo To test the package:
    echo   Add-AppxPackage -Path "release\Folqora-File-Manager_*.appx"
    echo.
    echo To publish to Microsoft Store:
    echo   1. Go to https://partner.microsoft.com/dashboard
    echo   2. Create a new app submission
    echo   3. Upload the .appx file
    echo   4. Fill in store listing, screenshots, etc.
) else (
    echo.
    echo Build failed! Check the error messages above.
    echo Common fixes:
    echo   - Enable Developer Mode: build/enable-dev-mode.bat
    echo   - Install Windows SDK
    echo   - Check internet connection
)

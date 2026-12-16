@echo off
:: Wrapper for 7za.exe that removes -snld flag (symlink support)
:: Symlinks cause failures on Windows without Developer Mode
:: Uses %~dp0 to resolve path relative to this script's location
setlocal enabledelayedexpansion
set "args="
set "skipnext=0"
for %%a in (%*) do (
    if !skipnext! equ 1 (
        set "skipnext=0"
    ) else if "%%a"=="-snld" (
        set "skipnext=1"
    ) else (
        set "args=!args! %%a"
    )
)
"%~dp0..\..\node_modules\7zip-bin\win\x64\7za.exe" !args!

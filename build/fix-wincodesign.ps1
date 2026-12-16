# Fix winCodeSign extraction by copying from successful extraction
$source = "C:\Users\Vladislav\AppData\Local\electron-builder\Cache\winCodeSign\261339823"
$cacheDir = "C:\Users\Vladislav\AppData\Local\electron-builder\Cache\winCodeSign"

# Get all hash directories
$dirs = Get-ChildItem $cacheDir -Directory

foreach ($dir in $dirs) {
    $target = Join-Path $cacheDir $dir.Name
    $windowsPath = Join-Path $target "windows-10"
    
    if (-not (Test-Path $windowsPath)) {
        Write-Host "Copying to $($dir.Name)..."
        Copy-Item -Path $source -Destination $target -Recurse -Force -ErrorAction SilentlyContinue
        if (Test-Path $windowsPath) {
            Write-Host "  OK"
        } else {
            Write-Host "  Failed"
        }
    }
}

Write-Host "Done!"

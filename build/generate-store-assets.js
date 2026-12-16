const fs = require('fs');
const path = require('path');

const BUILD_DIR = path.join(__dirname);

// SVG template for the app icon (SF monogram)
function createIconSvg(size) {
  const padding = Math.round(size * 0.15);
  const fontSize = Math.round(size * 0.4);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#6366f1"/>
      <stop offset="100%" style="stop-color:#818cf8"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${Math.round(size * 0.18)}" fill="url(#bg)"/>
  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
    font-family="Segoe UI, Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="white">
    SF
  </text>
</svg>`;
}

// SVG for store logo (simpler, no text)
function createStoreLogoSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#6366f1"/>
      <stop offset="100%" style="stop-color:#818cf8"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${Math.round(size * 0.18)}" fill="url(#bg)"/>
  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
    font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(size * 0.4)}" font-weight="700" fill="white">
    SF
  </text>
</svg>`;
}

// Store tile assets with background + icon
function createTileSvg(width, height, iconSize) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#1a1d23"/>
  <g transform="translate(${(width - iconSize) / 2}, ${(height - iconSize) / 2})">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#6366f1"/>
        <stop offset="100%" style="stop-color:#818cf8"/>
      </linearGradient>
    </defs>
    <rect width="${iconSize}" height="${iconSize}" rx="${Math.round(iconSize * 0.18)}" fill="url(#bg)"/>
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle"
      font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(iconSize * 0.4)}" font-weight="700" fill="white">
      SF
    </text>
  </g>
</svg>`;
}

// Badge logo (small)
function createBadgeSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${Math.round(size * 0.2)}" fill="#6366f1"/>
  <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle"
    font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(size * 0.5)}" font-weight="700" fill="white">
    SF
  </text>
</svg>`;
}

function saveSvg(filePath, svg) {
  fs.writeFileSync(filePath, svg, 'utf-8');
  console.log(`  Created: ${path.basename(filePath)}`);
}

console.log('Generating Microsoft Store assets...\n');

// Note: electron-builder needs actual PNG files for APPX.
// These SVGs serve as source templates. For production,
// convert them to PNG using a tool like sharp or Inkscape,
// or use the Microsoft Store submission portal to upload SVGs directly.

saveSvg(path.join(BUILD_DIR, 'StoreLogo.svg'), createStoreLogoSvg(50));
saveSvg(path.join(BUILD_DIR, 'Square44x44Logo.svg'), createIconSvg(44));
saveSvg(path.join(BUILD_DIR, 'Square150x150Logo.svg'), createIconSvg(150));
saveSvg(path.join(BUILD_DIR, 'Square310x310Logo.svg'), createIconSvg(310));
saveSvg(path.join(BUILD_DIR, 'Wide310x150Logo.svg'), createTileSvg(310, 150, 80));
saveSvg(path.join(BUILD_DIR, 'LargeTile.svg'), createTileSvg(310, 310, 120));
saveSvg(path.join(BUILD_DIR, 'SmallTile.svg'), createTileSvg(71, 71, 36));
saveSvg(path.join(BUILD_DIR, 'SplashScreen.svg'), createTileSvg(620, 300, 100));
saveSvg(path.join(BUILD_DIR, 'BadgeLogo.svg'), createBadgeSvg(24));
saveSvg(path.join(BUILD_DIR, 'icon.svg'), createIconSvg(256));

console.log('\nDone! SVG assets created in build/');
console.log('\nFor APPX builds, convert SVGs to PNG:');
console.log('  npm install -g sharp-cli');
console.log('  sharp -i build/icon.svg -o build/icon.png --width 256');
console.log('  (or use Inkscape/GIMP to export each SVG to the required PNG size)');

const fs = require('fs');
const path = require('path');

// Minimal .ico generator - creates a valid ICO file with a solid color icon
// For production, replace with a proper icon designed in a graphics editor

function createMinimalPng(size, r, g, b) {
  // Create a minimal valid PNG with a solid color
  const width = size;
  const height = size;

  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // color type (RGB)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  const ihdrChunk = createChunk('IHDR', ihdrData);

  // IDAT chunk - raw image data with zlib compression
  const rawData = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    rawData[y * (width * 3 + 1)] = 0; // filter byte (none)
    for (let x = 0; x < width; x++) {
      const offset = y * (width * 3 + 1) + 1 + x * 3;
      // Simple gradient pattern
      const factor = Math.sqrt((x - width/2) ** 2 + (y - height/2) ** 2) / (width / 2);
      const intensity = Math.max(0, 1 - factor);
      rawData[offset] = Math.round(r * intensity + (255 - r) * (1 - intensity) * 0.3);
      rawData[offset + 1] = Math.round(g * intensity + (255 - g) * (1 - intensity) * 0.3);
      rawData[offset + 2] = Math.round(b * intensity + (255 - b) * (1 - intensity) * 0.3);
    }
  }

  const zlib = require('zlib');
  const compressedData = zlib.deflateSync(rawData);
  const idatChunk = createChunk('IDAT', compressedData);

  // IEND chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuffer = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuffer, data]);

  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcData), 0);

  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function createIco(pngBuffers) {
  const images = [];
  let dataOffset = 6 + pngBuffers.length * 16; // header + entries

  for (const { size, png } of pngBuffers) {
    images.push({ size, dataOffset, png });
    dataOffset += png.length;
  }

  // ICONDIR header
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(images.length, 4); // image count

  // ICONDIRENTRY for each image
  const entries = [];
  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry[0] = img.size > 255 ? 0 : img.size; // width (0 = 256)
    entry[1] = img.size > 255 ? 0 : img.size; // height
    entry[2] = 0; // color palette
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(img.png.length, 8); // data size
    entry.writeUInt32LE(img.dataOffset, 12); // data offset
    entries.push(entry);
  }

  return Buffer.concat([header, ...entries, ...images.map(i => i.png)]);
}

console.log('Generating icon.ico...');

const buildDir = path.join(__dirname);

const pngBuffers = [
  { size: 16, png: createMinimalPng(16, 99, 102, 241) },
  { size: 32, png: createMinimalPng(32, 99, 102, 241) },
  { size: 48, png: createMinimalPng(48, 99, 102, 241) },
  { size: 64, png: createMinimalPng(64, 99, 102, 241) },
  { size: 128, png: createMinimalPng(128, 99, 102, 241) },
  { size: 256, png: createMinimalPng(256, 99, 102, 241) },
];

const ico = createIco(pngBuffers);
const icoPath = path.join(buildDir, 'icon.ico');
fs.writeFileSync(icoPath, ico);
console.log(`  Created: icon.ico (${ico.length} bytes)`);

// Also create PNG versions for Store
for (const { size, png } of pngBuffers) {
  const pngPath = path.join(buildDir, `icon-${size}.png`);
  fs.writeFileSync(pngPath, png);
  console.log(`  Created: icon-${size}.png`);
}

// Store-specific PNGs
const storeSizes = [
  { name: 'StoreLogo', size: 50 },
  { name: 'Square44x44Logo', size: 44 },
  { name: 'Square150x150Logo', size: 150 },
  { name: 'Square310x310Logo', size: 310 },
  { name: 'Wide310x150Logo', size: 310 },
  { name: 'LargeTile', size: 310 },
  { name: 'SmallTile', size: 71 },
  { name: 'BadgeLogo', size: 24 },
];

for (const { name, size } of storeSizes) {
  const png = createMinimalPng(size, 99, 102, 241);
  fs.writeFileSync(path.join(buildDir, `${name}.png`), png);
  console.log(`  Created: ${name}.png`);
}

console.log('\nDone! All icon assets created in build/');

// Собирает PNG разных размеров и icon.ico из build/icon-source.webp.
// Запуск: node_modules/electron/dist/electron.exe build/make-icons.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const BUILD = __dirname;
const SOURCE = path.join(BUILD, 'icon-source.webp');
const SIZES = [16, 24, 32, 48, 64, 128, 256, 512];

// Собирает ICO из готовых PNG (формат ICO умеет хранить PNG внутри).
function buildIco(pngBySize) {
  const sizes = Object.keys(pngBySize).map(Number).filter((s) => s <= 256).sort((a, b) => a - b);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // тип: иконка
  header.writeUInt16LE(sizes.length, 4);

  const entries = [];
  let offset = 6 + 16 * sizes.length;
  for (const size of sizes) {
    const data = pngBySize[size];
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size === 256 ? 0 : size, 0); // ширина
    entry.writeUInt8(size === 256 ? 0 : size, 1); // высота
    entry.writeUInt8(0, 2); // палитра
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // плоскости
    entry.writeUInt16LE(32, 6); // бит на пиксель
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...sizes.map((s) => pngBySize[s])]);
}

app.whenReady().then(async () => {
  const base64 = fs.readFileSync(SOURCE).toString('base64');
  const html = `<!doctype html><html><body style="margin:0">
    <img id="src" src="data:image/webp;base64,${base64}">
  </body></html>`;
  const win = new BrowserWindow({
    show: false,
    webPreferences: { offscreen: true },
  });
  await win.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'));
  await win.webContents.executeJavaScript('new Promise((r) => { const i = document.getElementById("src"); if (i.complete) r(); else i.onload = r; })');

  const results = await win.webContents.executeJavaScript(`(() => {
    const img = document.getElementById("src");
    const sizes = ${JSON.stringify(SIZES)};
    return sizes.map((size) => {
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      // Скругляем углы: у исходника они чёрные, а нужны прозрачные.
      const r = size * 0.2;
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(size - r, 0);
      ctx.quadraticCurveTo(size, 0, size, r);
      ctx.lineTo(size, size - r);
      ctx.quadraticCurveTo(size, size, size - r, size);
      ctx.lineTo(r, size);
      ctx.quadraticCurveTo(0, size, 0, size - r);
      ctx.lineTo(0, r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, 0, 0, size, size);
      return { size, data: c.toDataURL("image/png").split(",")[1] };
    });
  })()`);

  const pngBySize = {};
  for (const { size, data } of results) {
    const buf = Buffer.from(data, 'base64');
    pngBySize[size] = buf;
    fs.writeFileSync(path.join(BUILD, `icon-${size}.png`), buf);
    console.log(`icon-${size}.png ${buf.length} bytes`);
  }
  fs.writeFileSync(path.join(BUILD, 'icon.png'), pngBySize[512]);
  const ico = buildIco(pngBySize);
  fs.writeFileSync(path.join(BUILD, 'icon.ico'), ico);
  console.log(`icon.ico ${ico.length} bytes`);

  // Те же картинки для MS Store (квадратные плитки).
  const tiles = {
    'Square44x44Logo.png': 44,
    'Square150x150Logo.png': 150,
    'Square310x310Logo.png': 310,
    'StoreLogo.png': 50,
    'SmallTile.png': 71,
    'LargeTile.png': 310,
    'BadgeLogo.png': 24,
  };
  for (const [name, size] of Object.entries(tiles)) {
    const tile = await win.webContents.executeJavaScript(`(() => {
      const img = document.getElementById("src");
      const c = document.createElement("canvas");
      c.width = ${size}; c.height = ${size};
      const ctx = c.getContext("2d");
      const r = ${size} * 0.2;
      ctx.beginPath();
      ctx.moveTo(r, 0); ctx.lineTo(${size} - r, 0);
      ctx.quadraticCurveTo(${size}, 0, ${size}, r);
      ctx.lineTo(${size}, ${size} - r); ctx.quadraticCurveTo(${size}, ${size}, ${size} - r, ${size});
      ctx.lineTo(r, ${size}); ctx.quadraticCurveTo(0, ${size}, 0, ${size} - r);
      ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath(); ctx.clip();
      ctx.drawImage(img, 0, 0, ${size}, ${size});
      return c.toDataURL("image/png").split(",")[1];
    })()`);
    fs.writeFileSync(path.join(BUILD, name), Buffer.from(tile, 'base64'));
    console.log(name);
  }

  win.destroy();
  app.quit();
});

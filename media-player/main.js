const { app, BrowserWindow, ipcMain, dialog, globalShortcut, Tray, Menu, nativeImage, shell, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow = null;
let tray = null;
const storePath = path.join(app.getPath('userData'), 'media-player-store.json');

function readStore() {
  try { return JSON.parse(fs.readFileSync(storePath, 'utf8')); } catch (e) { return {}; }
}
function writeStore(data) {
  try { fs.writeFileSync(storePath, JSON.stringify(data, null, 2), 'utf8'); } catch (e) {}
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Media Player',
    backgroundColor: '#0f1115',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js'),
      sandbox: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.on('close', (e) => {
    const s = readStore();
    if (s.minimizeToTray) { e.preventDefault(); mainWindow.hide(); }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  createTray();
  registerMediaKeys();
}

function createTray() {
  try {
    let img = nativeImage.createEmpty();
    const iconPath = path.join(__dirname, '..', 'build', 'icon-16.png');
    if (fs.existsSync(iconPath)) img = nativeImage.createFromPath(iconPath);
    tray = new Tray(img);
    const menu = Menu.buildFromTemplate([
      { label: 'Показать', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } } },
      { label: 'Play/Pause', click: () => send('media-key', 'playpause') },
      { label: 'Next', click: () => send('media-key', 'next') },
      { label: 'Prev', click: () => send('media-key', 'prev') },
      { type: 'separator' },
      { label: 'Выход', click: () => { app.isQuitting = true; app.quit(); } },
    ]);
    tray.setToolTip('Media Player');
    tray.setContextMenu(menu);
    tray.on('click', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } });
  } catch (e) {}
}

function send(channel, ...args) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, ...args);
}

function registerMediaKeys() {
  try {
    globalShortcut.register('MediaPlayPause', () => send('media-key', 'playpause'));
    globalShortcut.register('MediaNextTrack', () => send('media-key', 'next'));
    globalShortcut.register('MediaPreviousTrack', () => send('media-key', 'prev'));
    globalShortcut.register('MediaStop', () => send('media-key', 'stop'));
  } catch (e) {}
}

// ---------- IPC ----------
ipcMain.handle('dialog:openFiles', async () => {
  const r = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Media', extensions: ['mp3','wav','ogg','flac','m4a','aac','opus','mp4','webm','mkv','avi','mov','ts','m3u','pls','cue','srt','ass','vtt'] }],
  });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('dialog:openFolder', async () => {
  const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('dialog:saveFile', async (e, defaultName, filters) => {
  const r = await dialog.showSaveDialog(mainWindow, { defaultPath: defaultName, filters: filters || [{ name: 'All', extensions: ['*'] }] });
  return r.canceled ? null : r.filePath;
});

ipcMain.handle('fs:readDirRecursive', async (e, dir) => {
  const out = [];
  function walk(d) {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (err) { return; }
    for (const ent of entries) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else out.push(full);
    }
  }
  walk(dir);
  return out;
});
ipcMain.handle('fs:readFileBase64', async (e, filePath) => {
  try { return fs.readFileSync(filePath).toString('base64'); } catch (err) { return null; }
});
ipcMain.handle('fs:readFileText', async (e, filePath) => {
  try { return fs.readFileSync(filePath, 'utf8'); } catch (err) { return null; }
});
ipcMain.handle('fs:writeFile', async (e, filePath, content, encoding) => {
  try {
    if (encoding === 'base64') fs.writeFileSync(filePath, Buffer.from(content, 'base64'));
    else fs.writeFileSync(filePath, content, 'utf8');
    return true;
  } catch (err) { return false; }
});
ipcMain.handle('fs:exists', async (e, filePath) => { try { return fs.existsSync(filePath); } catch (err) { return false; } });
ipcMain.handle('fs:stat', async (e, filePath) => {
  try { const s = fs.statSync(filePath); return { size: s.size, mtime: s.mtimeMs }; } catch (err) { return null; }
});

ipcMain.handle('store:get', async (e, key) => { const s = readStore(); return Object.prototype.hasOwnProperty.call(s, key) ? s[key] : null; });
ipcMain.handle('store:set', async (e, key, value) => { const s = readStore(); s[key] = value; writeStore(s); return true; });
ipcMain.handle('store:getAll', async () => readStore());

ipcMain.handle('window:fullscreen', async (e, v) => { if (mainWindow) mainWindow.setFullScreen(!!v); return true; });
ipcMain.handle('window:alwaysOnTop', async (e, v) => { if (mainWindow) mainWindow.setAlwaysOnTop(!!v); return true; });
ipcMain.handle('window:minimize', async () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.handle('window:maximize', async () => { if (mainWindow) { if (mainWindow.isMaximized()) mainWindow.unmaximize(); else mainWindow.maximize(); } });
ipcMain.handle('window:close', async () => { if (mainWindow) mainWindow.close(); });
ipcMain.handle('window:setBounds', async (e, b) => { if (mainWindow) mainWindow.setBounds(b); });
ipcMain.handle('window:getBounds', async () => mainWindow ? mainWindow.getBounds() : null);
ipcMain.handle('window:setTitle', async (e, t) => { if (mainWindow) mainWindow.setTitle(t); });

ipcMain.handle('shell:openExternal', async (e, url) => { try { await shell.openExternal(url); return true; } catch (err) { return false; } });
ipcMain.handle('shell:showItem', async (e, p) => { try { shell.showItemInFolder(p); return true; } catch (err) { return false; } });

ipcMain.handle('screenshot:save', async (e, dataUrl) => {
  const r = await dialog.showSaveDialog(mainWindow, { defaultPath: 'screenshot.png', filters: [{ name: 'PNG', extensions: ['png'] }] });
  if (r.canceled) return false;
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  fs.writeFileSync(r.filePath, Buffer.from(base64, 'base64'));
  return r.filePath;
});

ipcMain.handle('record:save', async (e, base64, ext) => {
  const r = await dialog.showSaveDialog(mainWindow, { defaultPath: 'recording.' + (ext || 'webm'), filters: [{ name: 'Media', extensions: [ext || 'webm'] }] });
  if (r.canceled) return false;
  fs.writeFileSync(r.filePath, Buffer.from(base64, 'base64'));
  return r.filePath;
});

ipcMain.handle('autostart:set', async (e, enabled) => {
  try { app.setLoginItemSettings({ openAtLogin: !!enabled }); return true; } catch (err) { return false; }
});
ipcMain.handle('autostart:get', async () => {
  try { return app.getLoginItemSettings().openAtLogin; } catch (err) { return false; }
});

app.whenReady().then(() => { try { console.log('whenReady'); createWindow(); console.log('window created'); } catch (e) { console.error('createWindow error:', e && e.stack ? e.stack : e); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
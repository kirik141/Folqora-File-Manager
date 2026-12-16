import { app, BrowserWindow, shell, ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { statSync, createWriteStream } from 'fs';
import archiver from 'archiver';
import { initIndex, getFileContent } from './indexStore';
import { builtInAiChat } from './builtInAi';
import { buildSystemPrompt, parseAssistantReply } from './ai/fileManagerPrompt';
import { loadConfig, chatStream, checkConnection, addToChatHistory } from './ai/ollamaClient';
import { isRouterPlusConfigured, routerPlusChatStream } from './ai/routerPlusClient';
import { generateSmartName, renameByDate, renameByType, type RenameMode } from './renameEngine';
import { suggestMediaName, getVisionStatus } from './ai/visionNamer';
import { translateFileName, getTranslationStatus } from './ai/nameTranslator';
import { registerUndoHandlers } from './undo/undoHandler';
import { initHistory } from './undo/historyLog';
import { registerSearchHandlers } from './search/searchHandler';
import { registerTypoHandlers } from './typo/typoHandler';
import { registerCompareHandlers } from './compare/folderCompare';
import { initWorkspaces, registerWorkspaceHandlers } from './workspaces';
import { initFileMeta, registerFileMetaHandlers, getMeta } from './fileMeta';
import { registerDuplicatesHandlers } from './duplicates/hashDuplicates';
import { initRules, registerRulesHandlers } from './rules/rulesStore';
import { startRuleWatchers, stopRuleWatchers } from './rules/ruleEngine';
import { extractText } from './search/textExtractor';
import { validatePath, sanitizeInput, sendToRenderer } from './utils';

let mainWindow: BrowserWindow | null = null;
// FOLQORA_DEV=0 runs the compiled app from a plain folder (no dev server).
const isDev = !app.isPackaged && process.env.FOLQORA_DEV === '1';

// Иконка окна и панели «О программе». В сборке она лежит в dist, в dev — в public.
function getAppIconPath() {
  return path.join(__dirname, '../../dist/app-icon.png');
}

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', 'dist', 'build', 'release', '__pycache__', '.idea', '.vscode', 'dist-electron', '$RECYCLE.BIN', 'System Volume Information', 'Windows', 'Program Files', 'Program Files (x86)', 'AppData']);

function getParentPath(dirPath: string): string | null {
  const parent = path.dirname(dirPath);
  return parent === dirPath ? null : parent;
}

async function listDirectory(dirPath: string) {
  const normalized = path.resolve(dirPath);
  const dirEntries = await fs.readdir(normalized, { withFileTypes: true });
  const entries = [];
  
  // Only calculate folder sizes for non-root directories (skip drives)
  const isDrive = /^[A-Z]:\\?$/i.test(normalized) || normalized === '/';
  
  // Read the stat of every item at the same time: one wait instead of N.
  const rows = await Promise.all(dirEntries.map(async (entry) => {
    const fullPath = path.join(normalized, entry.name);
    const isDir = entry.isDirectory();
    const extension = isDir ? '' : path.extname(entry.name).toLowerCase();
    try {
      const stat = await fs.stat(fullPath);
      return { name: entry.name, path: fullPath, isDirectory: isDir, size: isDir ? 0 : stat.size, modified: Math.floor(stat.mtimeMs), extension };
    } catch {
      // Still add the entry with size 0 so it shows in the list
      return { name: entry.name, path: fullPath, isDirectory: isDir, size: 0, modified: 0, extension };
    }
  }));
  entries.push(...rows);
  entries.sort((a: any, b: any) => { if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1; return a.name.localeCompare(b.name, 'ru'); });
  return { entries, parent: getParentPath(dirPath), current: dirPath };
}

async function getDrives() {
  if (process.platform === 'win32') {
    const drives = [];
    for (let code = 65; code <= 90; code++) {
      const letter = String.fromCharCode(code);
      const drivePath = `${letter}:\\`;
      try { await fs.access(drivePath); drives.push({ name: `${letter}:`, path: drivePath, isDirectory: true, size: 0, modified: 0, extension: '' }); } catch {}
    }
    return drives;
  }
  return [{ name: '/', path: '/', isDirectory: true, size: 0, modified: 0, extension: '' }];
}

async function getQuickLocations() {
  const locations: { id: string; name: string; path: string; icon: string }[] = [];
  const add = (id: string, name: string, icon: string, dirPath: string) => locations.push({ id, name, path: dirPath, icon });
  try {
    add('home', 'Home', '🏠', app.getPath('home'));
    add('desktop', 'Desktop', '🖥️', app.getPath('desktop'));
    add('documents', 'Documents', '📄', app.getPath('documents'));
    add('downloads', 'Downloads', '📥', app.getPath('downloads'));
    add('pictures', 'Pictures', '🖼️', app.getPath('pictures'));
    add('music', 'Music', '🎵', app.getPath('music'));
    add('videos', 'Videos', '🎬', app.getPath('videos'));
  } catch { add('home', 'Home', '🏠', app.getPath('home')); }
  const verified = [];
  for (const loc of locations) { try { await fs.access(loc.path); verified.push(loc); } catch {} }
  return verified;
}

// Old rename functions are now in renameEngine.ts

const MAX_ZIP_SIZE = 2 * 1024 * 1024 * 1024; // 2GB safety limit

function zipPaths(sources: string[], outputPath: string, onProgress?: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(outputPath);
    const archive = archiver('zip', { zlib: { level: 6 } });
    let totalBytes = 0;
    output.on('close', () => resolve());
    archive.on('error', reject);
    archive.on('progress', (p) => {
      if (p.fs && p.fs.totalBytes) {
        if (p.fs.totalBytes > MAX_ZIP_SIZE) {
          archive.abort();
          reject(new Error('Archive exceeds 2GB safety limit'));
          return;
        }
        totalBytes = p.fs.totalBytes;
        onProgress?.(Math.round((p.fs.processedBytes / p.fs.totalBytes) * 100));
      }
    });
    archive.pipe(output);
    for (const src of sources) { const name = path.basename(src); try { const stat = statSync(src); if (stat.isDirectory()) archive.directory(src, name); else archive.file(src, { name }); } catch {} }
    archive.finalize();
  });
}

let zipProgress = 0;

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600,
    backgroundColor: '#1a1d23',
    webPreferences: { preload: path.join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
    title: 'Folqora-File-Manager',
    icon: getAppIconPath(),
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  if (isDev) { await mainWindow.loadURL('http://localhost:5173'); mainWindow.webContents.openDevTools({ mode: 'detach' }); }
  else { await mainWindow.loadFile(path.join(__dirname, '../../dist/index.html')); }
  mainWindow.on('closed', () => { mainWindow = null; });
}

function registerIpcHandlers() {
  ipcMain.handle('fs:list', async (_e, dirPath: string) => {
    if (!validatePath(dirPath)) throw new Error('Invalid path');
    const data = await listDirectory(dirPath);
    // Tags and colours go with the list: one request instead of two.
    return { ...data, meta: getMeta(data.entries.map((entry: { path: string }) => entry.path)) };
  });
  ipcMain.handle('fs:open', async (_e, filePath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    await shell.openPath(filePath);
  });
  ipcMain.handle('fs:openWith', async (_e, filePath: string, appPath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    if (!validatePath(appPath)) throw new Error('Invalid app path');
    // Security: validate appPath is an executable, not a shell command
    const ext = path.extname(appPath).toLowerCase();
    const allowedExts = ['.exe', '.bat', '.cmd', '.ps1', '.msc'];
    if (!allowedExts.includes(ext)) throw new Error('Invalid application type');
    const { spawn } = require('child_process') as typeof import('child_process');
    spawn(appPath, [filePath], { detached: true, stdio: 'ignore', shell: false }).unref();
  });
  ipcMain.handle('fs:getAppsForFile', async (_e, filePath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    const ext = path.extname(filePath).toLowerCase();
    if (!ext) return [];
    if (process.platform !== 'win32') return [];

    const { execSync } = require('child_process') as typeof import('child_process');
    const apps: { name: string; path: string; icon: string }[] = [];
    const seen = new Set<string>();

    function addApp(name: string, appPath: string) {
      if (seen.has(appPath.toLowerCase()) || !name) return;
      seen.add(appPath.toLowerCase());
      apps.push({ name, path: appPath, icon: getFileIcon(name, appPath) });
    }

    function getFileIcon(name: string, appPath: string): string {
      const lower = (name + ' ' + appPath).toLowerCase();
      if (lower.includes('word') || lower.includes('winword')) return '📘';
      if (lower.includes('excel') || lower.includes('xlc') || lower.includes('calc')) return '📗';
      if (lower.includes('powerpoint') || lower.includes('powerpnt')) return '📙';
      if (lower.includes('notepad')) return '📝';
      if (lower.includes('paint') || lower.includes('mspaint')) return '🎨';
      if (lower.includes('photos') || lower.includes('фото')) return '🖼️';
      if (lower.includes('media') || lower.includes('vlc') || lower.includes('player')) return '🎬';
      if (lower.includes('chrome')) return '🌐';
      if (lower.includes('firefox')) return '🦊';
      if (lower.includes('edge')) return '🌐';
      if (lower.includes('code') || lower.includes('vscode')) return '💻';
      if (lower.includes('acrobat') || lower.includes('pdf')) return '📕';
      if (lower.includes('zip') || lower.includes('7z') || lower.includes('rar')) return '📦';
      if (lower.includes('cmd') || lower.includes('powershell') || lower.includes('terminal')) return '⬛';
      return '⚙️';
    }

    function tryReg(cmd: string): string {
      try {
        const out = execSync(cmd, { encoding: 'utf-8', timeout: 3000, windowsHide: true });
        return out || '';
      } catch { return ''; }
    }

    function resolveExe(cmd: string): string | null {
      if (!cmd) return null;
      let cleaned = cmd.replace(/["']/g, '').trim();
      cleaned = cleaned.replace(/\s+%[1luvfds][%1luvfds]*$/i, '').trim();
      if (!cleaned) return null;
      // Full path check
      if (cleaned.includes('\\') || cleaned.includes('/')) {
        const check = tryReg(`if exist "${cleaned}" echo OK`);
        if (check.includes('OK')) return cleaned;
        return null;
      }
      // Filename only — use 'where'
      const whereOut = tryReg(`where "${cleaned}" 2>nul`);
      if (whereOut) return whereOut.split('\n')[0].trim();
      return null;
    }

    function readDefault(key: string): string {
      const out = tryReg(`reg query "${key}" /ve 2>nul`);
      // Match: (Default)    REG_SZ    value
      const m = out.match(/\(Default\)\s+REG_SZ\s+(.+)/i) || out.match(/REG_SZ\s+(.+)/i);
      return m ? m[1].trim() : '';
    }

    try {
      const extKey = ext.replace('.', '');

      // 1. UserChoice → ProgId
      const userChoice = tryReg(`reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\${ext}\\UserChoice" /v ProgId 2>nul`);
      const pidMatch = userChoice.match(/ProgId\s+REG_SZ\s+(.+)/i);
      const progId = pidMatch ? pidMatch[1].trim() : '';

      // 2. ProgId → shell\open\command
      if (progId) {
        const cmd = readDefault(`HKCR\\${progId}\\shell\\open\\command`);
        if (cmd) { const r = resolveExe(cmd); if (r) addApp(progId, r); }
      }

      // 3. HKCR\<ext>\shell — read verb names and their commands
      const verbsOut = tryReg(`reg query "HKCR\\${ext}\\shell" 2>nul`);
      const verbNames = [...verbsOut.matchAll(/^\s+(\S+)\s+$/gm)].map((m) => m[1]);
      for (const verb of verbNames) {
        if (['open', 'opennew'].includes(verb.toLowerCase())) continue;
        const cmd = readDefault(`HKCR\\${ext}\\shell\\${verb}\\command`);
        if (cmd) { const r = resolveExe(cmd); if (r) addApp(verb, r); }
      }

      // 4. HKCR\<ext>\OpenWithProgids
      const owOut = tryReg(`reg query "HKCR\\${ext}\\OpenWithProgids" 2>nul`);
      const owIds = [...owOut.matchAll(/^\s+(\S+)\s+/gm)].map((m) => m[1]);
      for (const pid of owIds) {
        const cmd = readDefault(`HKCR\\${pid}\\shell\\open\\command`);
        if (cmd) { const r = resolveExe(cmd); if (r) addApp(pid, r); }
      }

      // 5. Fallback: well-known apps per extension
      const fallbacks: Record<string, string[]> = {
        '.txt': ['notepad.exe'], '.log': ['notepad.exe'], '.md': ['notepad.exe'],
        '.json': ['notepad.exe'], '.xml': ['notepad.exe'], '.csv': ['notepad.exe'],
        '.html': ['msedge.exe', 'chrome.exe'], '.htm': ['msedge.exe', 'chrome.exe'],
        '.pdf': ['AcroRd32.exe', 'Acrobat.exe', 'msedge.exe'],
        '.doc': ['winword.exe'], '.docx': ['winword.exe'],
        '.xls': ['excel.exe'], '.xlsx': ['excel.exe'],
        '.ppt': ['powerpnt.exe'], '.pptx': ['powerpnt.exe'],
        '.jpg': ['mspaint.exe', 'PhotosApp.exe'], '.jpeg': ['mspaint.exe', 'PhotosApp.exe'],
        '.png': ['mspaint.exe', 'PhotosApp.exe'], '.gif': ['mspaint.exe'],
        '.bmp': ['mspaint.exe'], '.ico': ['mspaint.exe'],
        '.mp3': ['wmplayer.exe', 'vlc.exe'], '.wav': ['wmplayer.exe', 'vlc.exe'],
        '.flac': ['vlc.exe'], '.ogg': ['vlc.exe'],
        '.mp4': ['wmplayer.exe', 'vlc.exe'], '.avi': ['wmplayer.exe', 'vlc.exe'],
        '.mkv': ['vlc.exe'], '.mov': ['wmplayer.exe'],
        '.zip': [], '.7z': [], '.rar': [],
        '.exe': [], '.bat': ['cmd.exe'], '.cmd': ['cmd.exe'],
        '.ps1': ['powershell.exe'], '.psm1': ['powershell.exe'],
        '.js': ['code.exe', 'notepad.exe'], '.ts': ['code.exe', 'notepad.exe'],
        '.py': ['code.exe'], '.java': ['code.exe'],
        '.cpp': ['code.exe'], '.cs': ['code.exe'],
        '.css': ['code.exe', 'notepad.exe'], '.scss': ['code.exe'],
        '.yaml': ['code.exe'], '.yml': ['code.exe'], '.toml': ['code.exe'],
        '.sql': ['code.exe'],
      };
      const fb = fallbacks[ext] || [];
      for (const exe of fb) {
        const r = resolveExe(exe);
        if (r) addApp(exe.replace(/\.(exe|bat|cmd|ps1)$/i, ''), r);
      }
    } catch {}

    return apps;
  });
  ipcMain.handle('fs:pickExe', async () => {
    const r = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'Executable', extensions: ['exe', 'bat', 'cmd', 'ps1'] }],
    });
    return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0];
  });
  ipcMain.handle('fs:mkdir', async (_e, parent: string, name: string) => {
    if (!validatePath(parent)) throw new Error('Invalid path');
    const sanitizedName = sanitizeInput(name);
    if (!sanitizedName) throw new Error('Invalid folder name');
    const p = path.join(parent, sanitizedName);
    await fs.mkdir(p, { recursive: false });
    return p;
  });
  ipcMain.handle('fs:createFile', async (_e, parent: string, name: string, content?: string) => {
    if (!validatePath(parent)) throw new Error('Invalid path');
    const sanitizedName = sanitizeInput(name);
    if (!sanitizedName) throw new Error('Invalid file name');
    const p = path.join(parent, sanitizedName);
    await fs.writeFile(p, content || '', 'utf-8');
    return p;
  });
  ipcMain.handle('fs:rename', async (_e, oldPath: string, newName: string) => {
    if (!validatePath(oldPath)) throw new Error('Invalid path');
    const sanitized = sanitizeInput(newName);
    if (!sanitized) throw new Error('Invalid file name');
    // Preserve original extension if user removed it
    const origExt = path.extname(oldPath);
    let finalName = sanitized;
    if (origExt && !sanitized.toLowerCase().endsWith(origExt.toLowerCase())) {
      finalName = sanitized + origExt;
    }
    const dir = path.dirname(oldPath);
    const newPath = path.join(dir, finalName);
    if (oldPath !== newPath) await fs.rename(oldPath, newPath);
    return newPath;
  });
  ipcMain.handle('fs:delete', async (_e, paths: string[]) => {
    if (!Array.isArray(paths)) throw new Error('Invalid input');
    for (const p of paths) {
      if (!validatePath(p)) throw new Error('Invalid path');
      const s = await fs.stat(p);
      if (s.isDirectory()) await fs.rm(p, { recursive: true, force: true });
      else await fs.unlink(p);
    }
  });
  ipcMain.handle('fs:copy', async (_e, sources: string[], dest: string) => {
    if (!Array.isArray(sources)) throw new Error('Invalid input');
    if (!validatePath(dest)) throw new Error('Invalid destination');
    for (const src of sources) {
      if (!validatePath(src)) throw new Error('Invalid source');
      await fs.cp(src, path.join(dest, path.basename(src)), { recursive: true });
    }
  });
  ipcMain.handle('fs:move', async (_e, sources: string[], dest: string) => {
    if (!Array.isArray(sources)) throw new Error('Invalid input');
    if (!validatePath(dest)) throw new Error('Invalid destination');
    for (const src of sources) {
      if (!validatePath(src)) throw new Error('Invalid source');
      await fs.rename(src, path.join(dest, path.basename(src)));
    }
  });
  ipcMain.handle('fs:zip', async (_e, sources: string[], outputPath: string) => { zipProgress = 0; await zipPaths(sources, outputPath, (p) => { zipProgress = p; }); });
  ipcMain.handle('fs:zip-progress', () => ({ percent: zipProgress }));

  ipcMain.handle('fs:folderSize', async (_e, dirPath: string) => {
    if (!validatePath(dirPath)) throw new Error('Invalid path');
    let totalSize = 0;
    let fileCount = 0;
    let folderCount = 0;
    async function calcDir(dir: string, depth = 0) {
      if (depth > 10) return;
      let entries;
      try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        const fp = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          folderCount++;
          await calcDir(fp, depth + 1);
        } else if (entry.isFile()) {
          try { const stat = await fs.stat(fp); totalSize += stat.size; fileCount++; } catch {}
        }
      }
    }
    await calcDir(dirPath);
    return { totalSize, fileCount, folderCount };
  });

  ipcMain.handle('dialog:folder', async () => { const r = await dialog.showOpenDialog({ properties: ['openDirectory'] }); return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]; });
  ipcMain.handle('dialog:save-zip', async (_e, defaultName: string) => { const r = await dialog.showSaveDialog({ defaultPath: defaultName || 'archive.zip', filters: [{ name: 'ZIP', extensions: ['zip'] }] }); return r.canceled || !r.filePath ? null : r.filePath; });

  ipcMain.handle('nav:locations', async () => ({ quickAccess: await getQuickLocations(), drives: await getDrives(), homePath: app.getPath('home') }));
  ipcMain.handle('nav:drives', () => getDrives());

  ipcMain.handle('preview:text', async (_e, filePath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    const buf = await fs.readFile(filePath);
    return buf.slice(0, 50_000).toString('utf-8');
  });
  ipcMain.handle('preview:image', async (_e, filePath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    const buf = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    return `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${buf.toString('base64')}`;
  });
  ipcMain.handle('preview:pdf', async (_e, filePath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    const buf = await fs.readFile(filePath);
    return `data:application/pdf;base64,${buf.toString('base64')}`;
  });

  // --- INDEXING (moved to searchHandler.ts) ---

  // --- SEARCH (moved to searchHandler.ts) ---

  // --- ARCHIVE MANAGEMENT ---
  ipcMain.handle('archive:unzip', async (_e, archivePath: string, destDir: string) => {
    if (!validatePath(archivePath) || !validatePath(destDir)) throw new Error('Invalid path');
    try {
      const AdmZip = require('adm-zip') as typeof import('adm-zip');
      const zip = new AdmZip(archivePath);
      zip.extractAllTo(destDir, true);
      return { ok: true, count: zip.getEntries().length };
    } catch (err) { return { ok: false, error: String(err) }; }
  });

  ipcMain.handle('archive:list', async (_e, archivePath: string) => {
    if (!validatePath(archivePath)) throw new Error('Invalid path');
    try {
      const AdmZip = require('adm-zip') as typeof import('adm-zip');
      const zip = new AdmZip(archivePath);
      const entries = zip.getEntries();
      return entries.map((e: any) => ({
        name: e.entryName,
        size: e.header.size,
        compressedSize: e.header.compressedSize,
        isDir: e.isDirectory,
        date: e.header.time,
      }));
    } catch (err) { return []; }
  });

  ipcMain.handle('archive:extract-file', async (_e, archivePath: string, entryName: string, destPath: string) => {
    if (!validatePath(archivePath) || !validatePath(destPath)) throw new Error('Invalid path');
    // Sanitize entryName: use basename to prevent path traversal
    const sanitizedEntry = path.basename(entryName);
    if (!sanitizedEntry || sanitizedEntry === '.' || sanitizedEntry === '..') throw new Error('Invalid entry name');
    // Security: verify resolved destination stays within destPath
    const resolvedDest = path.resolve(destPath, sanitizedEntry);
    if (!resolvedDest.startsWith(path.resolve(destPath))) throw new Error('Path traversal detected');
    try {
      const AdmZip = require('adm-zip') as typeof import('adm-zip');
      const zip = new AdmZip(archivePath);
      zip.extractFileTo(sanitizedEntry, destPath, true);
      return { ok: true };
    } catch (err) { return { ok: false, error: String(err) }; }
  });

  // --- 7ZA ARCHIVE ENGINE ---
  ipcMain.handle('archive7:create', async (_e, sources: string[], destPath: string, options?: { format?: string; level?: number; password?: string }) => {
    if (!validatePath(destPath)) throw new Error('Invalid destination');
    for (const src of sources) { if (!validatePath(src)) throw new Error('Invalid source'); }
    const { createArchive } = require('./archive/archiveEngine');
    return createArchive(sources, destPath, options);
  });

  ipcMain.handle('archive7:extract', async (_e, archivePath: string, destDir: string, options?: { password?: string }) => {
    if (!validatePath(archivePath) || !validatePath(destDir)) throw new Error('Invalid path');
    const { extractArchive } = require('./archive/archiveEngine');
    return extractArchive(archivePath, destDir, options);
  });

  ipcMain.handle('archive7:list', async (_e, archivePath: string) => {
    if (!validatePath(archivePath)) throw new Error('Invalid path');
    const { listArchive } = require('./archive/archiveEngine');
    return listArchive(archivePath);
  });

  ipcMain.handle('archive7:test', async (_e, archivePath: string) => {
    if (!validatePath(archivePath)) throw new Error('Invalid path');
    const { testArchive } = require('./archive/archiveEngine');
    return testArchive(archivePath);
  });

  ipcMain.handle('archive7:add', async (_e, archivePath: string, files: string[]) => {
    if (!validatePath(archivePath)) throw new Error('Invalid path');
    for (const f of files) { if (!validatePath(f)) throw new Error('Invalid file'); }
    const { addToArchive } = require('./archive/archiveEngine');
    return addToArchive(archivePath, files);
  });

  ipcMain.handle('archive7:delete', async (_e, archivePath: string, entries: string[]) => {
    if (!validatePath(archivePath)) throw new Error('Invalid path');
    const { deleteFromArchive } = require('./archive/archiveEngine');
    return deleteFromArchive(archivePath, entries);
  });

  ipcMain.handle('archive7:isAvailable', async () => {
    const { is7zaAvailable } = require('./archive/archiveEngine');
    return is7zaAvailable();
  });

  // Free space on the drive that holds the given path.
  ipcMain.handle('fs:freeSpace', async (_e, targetPath: string) => {
    if (!validatePath(targetPath)) throw new Error('Invalid path');
    const fsMod: any = require('fs/promises');
    const statfs = fsMod.statfs;
    if (typeof statfs !== 'function') return { free: -1, total: -1 };
    const s = await statfs(path.resolve(targetPath));
    const bsize = Number(s.bsize || s.frsize || 0);
    return { free: Number(s.bavail || 0) * bsize, total: Number(s.blocks || 0) * bsize };
  });

  // --- RENAME ---
  ipcMain.handle('rename:suggest', async (_e, filePath: string, mode?: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    const ext = path.extname(filePath);
    const dir = path.dirname(filePath);
    const oldName = path.basename(filePath);

    // Get file stat for date-based rename
    let modifiedMs = Date.now();
    try { const stat = await fs.stat(filePath); modifiedMs = stat.mtimeMs; } catch {}

    let newName = path.basename(oldName, ext);
    let nameSource: 'vision' | 'ocr' | 'date' | undefined;
    
    // Parse mode
    let renameMode: RenameMode = 'smart';
    let templatePreset = 'type_text';
    let customTemplate = '';
    let visionLang = 'ru';
    let translateLang = 'ru';
    
    if (mode) {
      if (mode.startsWith('template:')) {
        renameMode = 'template';
        const templatePart = mode.split(':').slice(1).join(':');
        if (templatePart.startsWith('custom:')) {
          templatePreset = 'custom';
          customTemplate = decodeURIComponent(templatePart.replace('custom:', ''));
        } else {
          templatePreset = templatePart || 'type_text';
        }
      } else if (mode === 'vision' || mode.startsWith('vision:')) {
        renameMode = 'vision';
        visionLang = mode.split(':')[1] || 'ru';
      } else if (mode === 'translate' || mode.startsWith('translate:')) {
        renameMode = 'translate';
        translateLang = mode.split(':')[1] || 'ru';
      } else {
        renameMode = mode as RenameMode;
      }
    }

    if (renameMode === 'date') {
      newName = renameByDate(oldName, ext, modifiedMs);
    } else if (renameMode === 'datetime') {
      newName = renameByDate(oldName, ext, modifiedMs, { format: 'datetime' });
    } else if (renameMode === 'template') {
      // Template mode: apply preset template
      let content = getFileContent(filePath);
      if (!content) { try { content = await extractText(filePath); } catch {} }
      const date = new Date(modifiedMs);
      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const smartName = (content && content.length > 5) ? generateSmartName(content, ext, oldName, { addDate: false, addType: true }) : path.basename(oldName, ext);
      const typePrefix = renameByType(oldName, ext).replace('_' + path.basename(oldName, ext), '');
      
      if (templatePreset === 'type_text') {
        newName = `${typePrefix}_${smartName}`;
      } else if (templatePreset === 'text_date') {
        newName = `${smartName}_${dateStr}`;
      } else if (templatePreset === 'type_date') {
        newName = `${typePrefix}_${dateStr}`;
      } else if (templatePreset === 'text_number') {
        newName = `${smartName}_001`;
      } else if (templatePreset === 'surname_number_date') {
        const topicWord = smartName.split('_')[0] || path.basename(oldName, ext);
        newName = `${topicWord}_001_${dateStr}`;
      } else if (templatePreset === 'custom' && customTemplate) {
        // Custom template: replace {текст}, {тип}, {дата}, {номер}, {имя}
        let result = customTemplate;
        result = result.replace(/\{текст\}/g, smartName);
        result = result.replace(/\{тип\}/g, typePrefix);
        result = result.replace(/\{дата\}/g, dateStr);
        result = result.replace(/\{номер\}/g, '001');
        result = result.replace(/\{имя\}/g, path.basename(oldName, ext));
        newName = result;
      } else {
        newName = smartName;
      }
    } else if (renameMode === 'vision') {
      // Name a photo or a video from what it shows
      const media = await suggestMediaName(filePath, visionLang);
      newName = media.name;
      nameSource = media.source;
    } else if (renameMode === 'translate') {
      // Translate the name into the user's language. A name already in that
      // language stays as it is.
      const translated = await translateFileName(oldName, translateLang);
      newName = translated.changed ? path.basename(translated.name, ext) : path.basename(oldName, ext);
    } else if (renameMode === 'ocr') {
      // OCR mode: extract text from image
      const { generateNameFromOcr } = await import('./renameEngine');
      newName = await generateNameFromOcr(filePath, ext, oldName);
    } else if (renameMode === 'upper') {
      const { renameToUpper } = await import('./renameEngine');
      newName = renameToUpper(oldName, ext);
    } else if (renameMode === 'lower') {
      const { renameToLower } = await import('./renameEngine');
      newName = renameToLower(oldName, ext);
    } else if (renameMode === 'title') {
      const { renameToTitle } = await import('./renameEngine');
      newName = renameToTitle(oldName, ext);
    } else {
      // Smart mode — read content
      let content = getFileContent(filePath);
      if (!content) { try { content = await extractText(filePath); } catch {} }
      if (content && content.length > 5) {
        newName = generateSmartName(content, ext, oldName, { addDate: false, addType: true });
      }
    }

    if (newName && newName !== path.basename(oldName, ext)) {
      return { oldPath: filePath, oldName, newName: `${newName}${ext}`, newPath: path.join(dir, `${newName}${ext}`), source: nameSource };
    }
    return { oldPath: filePath, oldName, newName: oldName, newPath: filePath, source: nameSource };
  });

  ipcMain.handle('rename:visionStatus', async () => {
    try { return await getVisionStatus(); } catch { return { available: false, model: null, ollama: false, installCommand: 'ollama pull moondream' }; }
  });

  ipcMain.handle('rename:translationStatus', async () => {
    try { return await getTranslationStatus(); } catch { return { available: false, model: null, installCommand: 'ollama pull qwen2.5:1.5b' }; }
  });

  // Translate one file name for display. The result is cached by name and language.
  const nameTranslationCache = new Map<string, string>();
  ipcMain.handle('fs:translateName', async (_e, name: string, lang: string) => {
    if (typeof name !== 'string' || !name || typeof lang !== 'string' || !lang) return name;
    const key = `${lang}|${name}`;
    const hit = nameTranslationCache.get(key);
    if (hit !== undefined) return hit;
    let value = name;
    try {
      const res = await translateFileName(name, lang);
      if (res.changed) value = res.name;
    } catch {}
    if (nameTranslationCache.size > 5000) nameTranslationCache.clear();
    nameTranslationCache.set(key, value);
    return value;
  });

  ipcMain.handle('rename:apply', async (_e, suggestion: any) => {
    if (!suggestion || !suggestion.oldPath || !suggestion.newPath) throw new Error('Invalid suggestion');
    if (!validatePath(suggestion.oldPath) || !validatePath(suggestion.newPath)) throw new Error('Invalid path');
    if (suggestion.oldPath !== suggestion.newPath) await fs.rename(suggestion.oldPath, suggestion.newPath);
  });

  ipcMain.handle('rename:suggest-batch', async (_e, paths: string[], fast: boolean, mode?: string) => {
    if (!Array.isArray(paths)) throw new Error('Invalid input');
    const results: any[] = [];
    
    // Parse mode
    let renameMode: RenameMode = 'smart';
    let templatePreset = 'type_text';
    let customTemplate = '';
    let visionLang = 'ru';
    let translateLang = 'ru';
    
    if (mode) {
      if (mode.startsWith('template:')) {
        renameMode = 'template';
        const templatePart = mode.split(':').slice(1).join(':');
        if (templatePart.startsWith('custom:')) {
          templatePreset = 'custom';
          customTemplate = decodeURIComponent(templatePart.replace('custom:', ''));
        } else {
          templatePreset = templatePart || 'type_text';
        }
      } else if (mode === 'vision' || mode.startsWith('vision:')) {
        renameMode = 'vision';
        visionLang = mode.split(':')[1] || 'ru';
      } else if (mode === 'translate' || mode.startsWith('translate:')) {
        renameMode = 'translate';
        translateLang = mode.split(':')[1] || 'ru';
      } else {
        renameMode = mode as RenameMode;
      }
    }
    
    for (let idx = 0; idx < paths.length; idx++) {
      const fp = paths[idx];
      try {
        if (!validatePath(fp)) continue;
        const ext = path.extname(fp); const dir = path.dirname(fp); const oldName = path.basename(fp);
        let modifiedMs = Date.now();
        try { const stat = await fs.stat(fp); modifiedMs = stat.mtimeMs; } catch {}

        let newName = path.basename(oldName, ext);
        let nameSource: 'vision' | 'ocr' | 'date' | undefined;

        if (renameMode === 'date') {
          newName = renameByDate(oldName, ext, modifiedMs);
        } else if (renameMode === 'datetime') {
          newName = renameByDate(oldName, ext, modifiedMs, { format: 'datetime' });
        } else if (renameMode === 'template') {
          let content = getFileContent(fp);
          if (!content && !fast) { try { content = await extractText(fp); } catch {} }
          const date = new Date(modifiedMs);
          const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
          const smartName = (content && content.length > 5) ? generateSmartName(content, ext, oldName, { addDate: false, addType: true }) : path.basename(oldName, ext);
          const typePrefix = renameByType(oldName, ext).replace('_' + path.basename(oldName, ext), '');
          
      if (templatePreset === 'type_text') newName = `${typePrefix}_${smartName}`;
      else if (templatePreset === 'text_date') newName = `${smartName}_${dateStr}`;
      else if (templatePreset === 'type_date') newName = `${typePrefix}_${dateStr}`;
      else if (templatePreset === 'text_number') newName = `${smartName}_${String(idx + 1).padStart(3, '0')}`;
      else if (templatePreset === 'surname_number_date') {
        const topicWord = smartName.split('_')[0] || path.basename(oldName, ext);
        newName = `${topicWord}_${String(idx + 1).padStart(3, '0')}_${dateStr}`;
      } else if (templatePreset === 'custom' && customTemplate) {
        let result = customTemplate;
        result = result.replace(/\{текст\}/g, smartName);
        result = result.replace(/\{тип\}/g, typePrefix);
        result = result.replace(/\{дата\}/g, dateStr);
        result = result.replace(/\{номер\}/g, String(idx + 1).padStart(3, '0'));
        result = result.replace(/\{имя\}/g, path.basename(oldName, ext));
        newName = result;
      }
      else newName = smartName;
        } else if (renameMode === 'vision') {
          const media = await suggestMediaName(fp, visionLang);
          newName = media.name;
          nameSource = media.source;
        } else if (renameMode === 'translate') {
          const translated = await translateFileName(oldName, translateLang);
          if (!translated.changed) {
            // Already in the user's language: skip it.
            sendToRenderer('rename-progress', { current: results.length, total: paths.length, currentFile: path.basename(fp), status: 'running' });
            continue;
          }
          newName = path.basename(translated.name, ext);
        } else if (renameMode === 'ocr') {
          const { generateNameFromOcr } = await import('./renameEngine');
          newName = await generateNameFromOcr(fp, ext, oldName);
        } else if (renameMode === 'upper') {
          const { renameToUpper } = await import('./renameEngine');
          newName = renameToUpper(oldName, ext);
        } else if (renameMode === 'lower') {
          const { renameToLower } = await import('./renameEngine');
          newName = renameToLower(oldName, ext);
        } else if (renameMode === 'title') {
          const { renameToTitle } = await import('./renameEngine');
          newName = renameToTitle(oldName, ext);
        } else {
          // Smart mode
          let content = getFileContent(fp);
          if (!content && !fast) { try { content = await extractText(fp); } catch {} }
          if (content && content.length > 5) { newName = generateSmartName(content, ext, oldName, { addDate: false, addType: true }); }
        }

        results.push({ oldPath: fp, oldName, newName: `${newName}${ext}`, newPath: path.join(dir, `${newName}${ext}`), source: nameSource });
      } catch {}
      sendToRenderer('rename-progress', { current: results.length, total: paths.length, currentFile: path.basename(fp), status: 'running' });
    }
    sendToRenderer('rename-progress', { current: paths.length, total: paths.length, currentFile: '', status: 'done' });
    return results;
  });

  ipcMain.handle('rename:apply-batch', async (_e, suggestions: any[]) => {
    if (!Array.isArray(suggestions)) throw new Error('Invalid input');
    let count = 0;
    for (const s of suggestions) {
      try {
        if (!s || !s.oldPath || !s.newPath) continue;
        if (!validatePath(s.oldPath) || !validatePath(s.newPath)) continue;
        if (s.oldPath !== s.newPath) await fs.rename(s.oldPath, s.newPath);
        count++;
      } catch {}
    }
    sendToRenderer('rename-progress', { current: suggestions.length, total: suggestions.length, currentFile: '', status: 'done' });
    return count;
  });

  // --- AI ---
  let aiAbortController: AbortController | null = null;
  let aiMode: 'builtin' | 'local' = 'builtin';

  ipcMain.handle('ai:setMode', (_e, mode: 'builtin' | 'local') => {
    aiMode = mode;
  });

  ipcMain.handle('ai:getMode', () => {
    return aiMode;
  });

  // One place that prints a streaming reply and turns its JSON action block
  // into real app actions, so the built-in fallback and the model paths behave
  // the same for the window.
  const streamAssistantReply = async (
    e: Electron.IpcMainInvokeEvent,
    source: AsyncIterable<string>,
    controller: AbortController,
    timeoutMs: number,
  ): Promise<{ text: string; actions: ReturnType<typeof parseAssistantReply>['actions'] }> => {
    const win = BrowserWindow.fromWebContents(e.sender);
    let full = '';
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      for await (const token of source) {
        full += token;
        if (win && !win.isDestroyed()) win.webContents.send('ai:chat-stream', { text: token, done: false });
      }
    } finally {
      clearTimeout(timer);
    }
    const parsed = parseAssistantReply(full);
    // The window shows the cleaned text and gets the actions to offer.
    if (win && !win.isDestroyed()) {
      win.webContents.send('ai:chat-stream', { text: '', done: true, final: parsed.text, actions: parsed.actions });
    }
    return parsed;
  };

  ipcMain.handle('ai:chat', async (
    e,
    prompt: string,
    filesJson?: string,
    options?: { lang?: string; currentPath?: string; selectedPaths?: string[] },
  ) => {
    const sanitizedPrompt = sanitizeInput(prompt);
    const lang = options?.lang || 'en';
    const currentPath = options?.currentPath || '';
    const t = (ru: string, en: string) => (lang === 'ru' ? ru : en);

    if (!sanitizedPrompt) {
      return { text: t('Напишите вопрос или команду.', 'Type a question or a command.'), actions: [] };
    }

    let files: any[] = [];
    try {
      if (filesJson) {
        const parsed = JSON.parse(filesJson);
        files = Array.isArray(parsed) ? parsed.filter((f: any) => f && f.path && validatePath(f.path)) : [];
      }
    } catch {}

    const selectedPaths = Array.isArray(options?.selectedPaths) ? options!.selectedPaths! : [];
    const selectedFiles = files.filter((f) => selectedPaths.includes(f.path));

    // Built-in assistant: instant answers, no model and no network.
    if (aiMode === 'builtin') {
      const builtInResult = builtInAiChat(sanitizedPrompt, files, selectedFiles, currentPath, lang);
      if (builtInResult) return builtInResult;
      return {
        text: t(
          'Не понял запрос. Попробуйте: «сколько файлов», «большие файлы», «найди отчёт», «открой папку Документы».',
          'I did not catch that. Try: "how many files", "large files", "find report", "open folder Documents".',
        ),
        actions: [],
      };
    }

    // Local model mode.
    const systemPrompt = buildSystemPrompt({
      currentPath,
      files: files.slice(0, 200),
      selectedFiles,
      language: lang,
    });
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: sanitizedPrompt },
    ];

    aiAbortController?.abort();
    aiAbortController = new AbortController();
    const controller = aiAbortController;

    try {
      // 1. RouterPlus gateway, when a key is configured.
      if (isRouterPlusConfigured()) {
        addToChatHistory('user', sanitizedPrompt);
        const parsed = await streamAssistantReply(e, routerPlusChatStream(messages, undefined, controller.signal), controller, 90000);
        addToChatHistory('assistant', parsed.text);
        aiAbortController = null;
        return parsed;
      }

      // 2. Ollama, then LM Studio on its default port.
      const config = loadConfig();
      let apiUrl = config.url;
      let model = config.model;
      let connected = (await checkConnection(config.url)).ok;

      if (!connected) {
        try {
          const res = await fetch('http://127.0.0.1:1234/v1/models', { signal: AbortSignal.timeout(2000) });
          if (res.ok) {
            const data = await res.json() as { data?: Array<{ id: string }> };
            if (data.data && data.data.length > 0) {
              connected = true;
              apiUrl = 'http://127.0.0.1:1234';
              model = data.data[0].id;
            }
          }
        } catch {}
      }

      if (!connected) {
        aiAbortController = null;
        // Fall back to the built-in answers instead of a dead end.
        const fallback = builtInAiChat(sanitizedPrompt, files, selectedFiles, currentPath, lang);
        if (fallback) {
          return {
            text: fallback.text + '\n\n' + t(
              'Ollama не запущена — ответ встроенного помощника. Запустите Ollama для ответов модели.',
              'Ollama is not running — this answer comes from the built-in assistant. Start Ollama for model answers.',
            ),
            actions: fallback.actions,
          };
        }
        return {
          text: t(
            'Ollama не запущена. Установите её с ollama.com, затем выполните: ollama pull qwen2.5:3b',
            'Ollama is not running. Install it from ollama.com, then run: ollama pull qwen2.5:3b',
          ),
          actions: [],
        };
      }

      addToChatHistory('user', sanitizedPrompt);
      const parsed = await streamAssistantReply(e, chatStream(messages, { url: apiUrl, model }, controller.signal), controller, 90000);
      addToChatHistory('assistant', parsed.text);
      aiAbortController = null;
      return parsed;
    } catch (err: any) {
      aiAbortController = null;
      if (err?.name === 'AbortError') {
        return { text: t('⏹ Остановлено.', '⏹ Stopped.'), actions: [] };
      }
      // Keep the assistant useful when the model fails.
      const fallback = builtInAiChat(sanitizedPrompt, files, selectedFiles, currentPath, lang);
      if (fallback) return fallback;
      return { text: `⚠️ ${err?.message || err}`, actions: [] };
    }
  });

  ipcMain.handle('ai:cancel', () => {
    if (aiAbortController) {
      aiAbortController.abort();
      aiAbortController = null;
    }
  });

  ipcMain.handle('ai:available', async () => {
    try {
      const { checkConnection, loadConfig } = require('./ai/ollamaClient');
      const config = loadConfig();
      const result = await checkConnection(config.url);
      return result.ok;
    } catch { return false; }
  });

  // --- OLLAMA SETTINGS ---
  ipcMain.handle('ollama:config', async (_e, action?: 'get' | 'set', config?: any) => {
    const { loadConfig, saveConfig } = require('./ai/ollamaClient');
    if (action === 'set' && config) return saveConfig(config);
    return loadConfig();
  });

  ipcMain.handle('ollama:models', async () => {
    try {
      const { listModels, loadConfig, isModelLicenseFree } = require('./ai/ollamaClient');
      const config = loadConfig();
      const models = await listModels(config.url);
      // Enrich models with license info
      return models.map((m: any) => {
        const licenseCheck = isModelLicenseFree(m.name);
        return {
          ...m,
          free: licenseCheck.free,
          licenseInfo: licenseCheck.info || null,
        };
      });
    } catch { return []; }
  });

  ipcMain.handle('ollama:check', async () => {
    try {
      const { checkConnection, loadConfig } = require('./ai/ollamaClient');
      const config = loadConfig();
      return await checkConnection(config.url);
    } catch { return { ok: false, error: 'Unknown error' }; }
  });

  ipcMain.handle('ollama:whitelistedModels', () => {
    const { getWhitelistedModels } = require('./ai/ollamaClient');
    return getWhitelistedModels();
  });

  ipcMain.handle('ollama:detectLocalModels', async () => {
    try {
      const { detectLocalModels } = require('./ai/ollamaClient');
      return await detectLocalModels();
    } catch { return []; }
  });

  ipcMain.handle('ollama:recommendedModels', () => {
    try {
      const { getRecommendedModels } = require('./ai/ollamaClient');
      return getRecommendedModels();
    } catch { return []; }
  });

  // --- AI FILE OPERATIONS ---
  ipcMain.handle('ai:moveFile', async (_e, source: string, destination: string) => {
    if (!validatePath(source) || !validatePath(destination)) throw new Error('Invalid path');
    const destDir = path.dirname(destination);
    try { await fs.access(destDir); } catch { throw new Error('Destination folder does not exist'); }
    const destPath = path.join(destDir, path.basename(source));
    await fs.rename(source, destPath);
    return { ok: true, newPath: destPath };
  });

  ipcMain.handle('ai:copyFile', async (_e, source: string, destination: string) => {
    if (!validatePath(source) || !validatePath(destination)) throw new Error('Invalid path');
    const destDir = path.dirname(destination);
    try { await fs.access(destDir); } catch { throw new Error('Destination folder does not exist'); }
    const destPath = path.join(destDir, path.basename(source));
    await fs.copyFile(source, destPath);
    return { ok: true, newPath: destPath };
  });

  ipcMain.handle('ai:deleteFile', async (_e, filePath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    try {
      const { moveToTrash } = require('./undo/trashManager');
      await moveToTrash(filePath);
      return { ok: true };
    } catch {
      // Fallback: move to OS trash
      await shell.trashItem(filePath);
      return { ok: true };
    }
  });

  ipcMain.handle('ai:createMultipleFolders', async (_e, names: string[], basePath?: string) => {
    if (!Array.isArray(names) || names.length === 0) throw new Error('Invalid folder names');
    const base = basePath || '';
    const created: string[] = [];
    for (const name of names) {
      const fullPath = base ? path.join(base, name) : name;
      if (!validatePath(fullPath)) continue;
      try {
        await fs.mkdir(fullPath, { recursive: true });
        created.push(fullPath);
      } catch {}
    }
    return { ok: true, created };
  });

  ipcMain.handle('ai:batchRename', async (_e, paths: string[], pattern: string) => {
    if (!Array.isArray(paths) || paths.length === 0 || typeof pattern !== 'string') throw new Error('Invalid input');
    const results: { oldPath: string; newPath: string }[] = [];
    for (let i = 0; i < paths.length; i++) {
      const fp = paths[i];
      if (!validatePath(fp)) continue;
      try {
        const ext = path.extname(fp);
        const name = path.basename(fp, ext);
        const dir = path.dirname(fp);
        let newName = pattern
          .replace(/{name}/g, name)
          .replace(/{ext}/g, ext.replace('.', ''))
          .replace(/{index}/g, String(i + 1).padStart(3, '0'));
        if (!newName.includes('.')) newName += ext;
        const newPath = path.join(dir, newName);
        if (fp !== newPath) {
          await fs.rename(fp, newPath);
          results.push({ oldPath: fp, newPath });
        }
      } catch {}
    }
    return results;
  });
}

app.whenReady().then(async () => {
  app.setAboutPanelOptions({
    applicationName: 'Folqora-File-Manager',
    applicationVersion: app.getVersion(),
    copyright: '© 2026 Folqora-File-Manager',
    authors: ['Folqora-File-Manager Team'],
    website: 'https://github.com/folqora-file-manager',
    iconPath: getAppIconPath(),
  });

  try { initHistory(); } catch (err) { console.error('History init failed:', err); }
  try { const { initTrash } = require('./undo/trashManager'); initTrash(); } catch (err) { console.error('Trash init failed:', err); }
  // Clean up restore-backup copies older than 30 days on launch (best-effort).
  try { const { purgeOldBackups } = require('./undo/trashManager'); purgeOldBackups(30).catch(() => {}); } catch {}
  try { initWorkspaces(); } catch (err) { console.error('Workspaces init failed:', err); }
  try { initFileMeta(); } catch (err) { console.error('File meta init failed:', err); }
  try { initRules(); } catch (err) { console.error('Rules init failed:', err); }
  registerIpcHandlers();
  registerUndoHandlers();
  registerSearchHandlers();
  registerTypoHandlers();
  registerCompareHandlers();
  registerWorkspaceHandlers();
  registerFileMetaHandlers();
  registerDuplicatesHandlers();
  registerRulesHandlers();
  try { startRuleWatchers(); } catch (err) { console.error('Rule watchers failed:', err); }
  createWindow();
  // The window opens first; the search index is read right after that, so a
  // big index file does not delay the first screen.
  setImmediate(() => {
    try { initIndex(); } catch (err) { console.error('Index init failed:', err); }
  });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('will-quit', () => { try { stopRuleWatchers(); } catch {} });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

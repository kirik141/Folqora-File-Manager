import { ipcMain } from 'electron';
import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { sendToRenderer } from '../utils';

// Folders that never hold user files worth comparing.
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.svn', 'dist', 'build', 'release', '__pycache__',
  '.idea', '.vscode', 'dist-electron', '$RECYCLE.BIN', 'System Volume Information',
  'Windows', 'Program Files', 'Program Files (x86)', 'AppData',
]);

const MAX_DEPTH = 20;
const MAX_FILES = 300_000;
const HASH_CONCURRENCY = 4;

export interface DuplicateFile {
  path: string;
  size: number;
  modified: number;
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  files: DuplicateFile[];
}

export interface DuplicatesResult {
  groups: DuplicateGroup[];
  scanned: number;
  wasted: number;
  truncated: boolean;
  cancelled: boolean;
}

let runToken = 0;

function hashFile(filePath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const hash = crypto.createHash('sha1');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', () => resolve(null));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function collectFiles(root: string, minSize: number, token: number): Promise<{ files: DuplicateFile[]; truncated: boolean; cancelled: boolean }> {
  const files: DuplicateFile[] = [];
  let truncated = false;

  async function walk(dir: string, depth: number): Promise<void> {
    if (token !== runToken) return;
    if (depth > MAX_DEPTH || files.length >= MAX_FILES) { truncated = true; return; }
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (token !== runToken) return;
      const full = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) {
          if (SKIP_DIRS.has(entry.name)) continue;
          await walk(full, depth + 1);
        } else if (entry.isFile()) {
          const stat = await fs.stat(full);
          if (stat.size < minSize) continue;
          files.push({ path: full, size: stat.size, modified: Math.floor(stat.mtimeMs) });
        }
      } catch {
        // Locked or removed files are skipped.
      }
    }
  }

  await walk(root, 0);
  return { files, truncated, cancelled: token !== runToken };
}

export async function runDuplicates(root: string, minSize = 1): Promise<DuplicatesResult> {
  const token = ++runToken;
  const { files, truncated, cancelled } = await collectFiles(root, Math.max(1, minSize), token);
  if (cancelled) return { groups: [], scanned: files.length, wasted: 0, truncated, cancelled: true };

  // Only sizes that appear more than once can hold duplicates.
  const bySize = new Map<number, DuplicateFile[]>();
  for (const file of files) {
    const list = bySize.get(file.size);
    if (list) list.push(file); else bySize.set(file.size, [file]);
  }
  const candidates: DuplicateFile[] = [];
  for (const list of bySize.values()) if (list.length > 1) candidates.push(...list);

  sendToRenderer('dupes:progress', { phase: 'hash', current: 0, total: candidates.length, file: '' });

  const hashed: { file: DuplicateFile; hash: string }[] = [];
  let done = 0;
  let index = 0;

  async function worker(): Promise<void> {
    while (index < candidates.length && token === runToken) {
      const file = candidates[index++];
      const hash = await hashFile(file.path);
      done++;
      if (hash) hashed.push({ file, hash });
      if (done % 20 === 0 || done === candidates.length) {
        sendToRenderer('dupes:progress', { phase: 'hash', current: done, total: candidates.length, file: path.basename(file.path) });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(HASH_CONCURRENCY, candidates.length) }, () => worker()));
  if (token !== runToken) return { groups: [], scanned: files.length, wasted: 0, truncated, cancelled: true };

  const byHash = new Map<string, DuplicateFile[]>();
  for (const item of hashed) {
    const list = byHash.get(item.hash);
    if (list) list.push(item.file); else byHash.set(item.hash, [item.file]);
  }

  const groups: DuplicateGroup[] = [];
  let wasted = 0;
  for (const [hash, list] of byHash.entries()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.path.localeCompare(b.path));
    groups.push({ hash, size: list[0].size, files: list });
    wasted += list[0].size * (list.length - 1);
  }
  // Biggest win first.
  groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1));

  return { groups, scanned: files.length, wasted, truncated, cancelled: false };
}

export function registerDuplicatesHandlers(): void {
  ipcMain.handle('dupes:run', async (_e, root: string, minSize?: number) => {
    if (typeof root !== 'string' || !root) throw new Error('Invalid path');
    return runDuplicates(root, minSize);
  });
  ipcMain.handle('dupes:cancel', () => { runToken++; return true; });
}

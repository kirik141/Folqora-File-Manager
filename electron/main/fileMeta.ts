import { app, ipcMain } from 'electron';
import fsSync from 'fs';
import path from 'path';

// Tags and a colour for a file or folder. Keyed by the full path; stored in
// userData so they survive restarts and do not touch the files themselves.
export interface FileMeta {
  tags: string[];
  color?: string;
  updatedAt: number;
}

type MetaMap = Record<string, FileMeta>;

let store: MetaMap = {};
let loaded = false;

function storePath(): string {
  return path.join(app.getPath('userData'), 'sfm-file-meta.json');
}

function save(): void {
  try {
    fsSync.writeFileSync(storePath(), JSON.stringify(store), 'utf-8');
  } catch (e) {
    console.error('[FileMeta] Failed to save:', e);
  }
}

export function initFileMeta(): void {
  if (loaded) return;
  loaded = true;
  try {
    const parsed = JSON.parse(fsSync.readFileSync(storePath(), 'utf-8'));
    if (parsed && typeof parsed === 'object') {
      for (const [key, value] of Object.entries(parsed as MetaMap)) {
        if (!value || typeof value !== 'object') continue;
        store[key] = { tags: Array.isArray(value.tags) ? value.tags.filter((t) => typeof t === 'string') : [], color: value.color, updatedAt: value.updatedAt || 0 };
      }
    }
  } catch {
    store = {};
  }
}

/** Meta for the given paths, as a path → meta map (paths without meta are skipped). */
export function getMeta(paths: string[]): Record<string, FileMeta> {
  const out: Record<string, FileMeta> = {};
  for (const p of paths) {
    if (typeof p !== 'string') continue;
    const meta = store[p];
    if (meta) out[p] = meta;
  }
  return out;
}

/** Set meta for one path. Empty tags and no colour remove the record. */
export function setMeta(pathKey: string, tags: string[], color?: string): boolean {
  if (typeof pathKey !== 'string' || !pathKey) return false;
  const cleanTags: string[] = [];
  for (const tag of tags || []) {
    if (typeof tag !== 'string') continue;
    const t = tag.trim();
    if (t && !cleanTags.includes(t)) cleanTags.push(t.slice(0, 40));
  }
  if (cleanTags.length === 0 && !color) delete store[pathKey];
  else store[pathKey] = { tags: cleanTags, color: color || undefined, updatedAt: Date.now() };
  save();
  return true;
}

export function listTags(): string[] {
  const seen = new Set<string>();
  for (const meta of Object.values(store)) for (const tag of meta.tags || []) seen.add(tag);
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function registerFileMetaHandlers(): void {
  ipcMain.handle('meta:get', (_e, paths: string[]) => getMeta(Array.isArray(paths) ? paths : []));
  ipcMain.handle('meta:set', (_e, pathKey: string, tags: string[], color?: string) => setMeta(pathKey, tags, color));
  ipcMain.handle('meta:tags', () => listTags());
}

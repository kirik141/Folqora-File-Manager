import { app, ipcMain } from 'electron';
import fsSync from 'fs';
import fs from 'fs/promises';
import path from 'path';

// A workspace is a named group of folders with an optional note. It lets the
// user keep one project's folders (on different disks) in one place.
export interface Workspace {
  id: string;
  name: string;
  note: string;
  folders: string[];
  createdAt: number;
  updatedAt: number;
}

let workspaces: Workspace[] = [];
let loaded = false;

function storePath(): string {
  return path.join(app.getPath('userData'), 'sfm-workspaces.json');
}

function saveStore(): void {
  try {
    fsSync.writeFileSync(storePath(), JSON.stringify(workspaces, null, 2), 'utf-8');
  } catch (e) {
    console.error('[Workspaces] Failed to save:', e);
  }
}

/** Load workspaces from disk once at app start. */
export function initWorkspaces(): void {
  if (loaded) return;
  loaded = true;
  try {
    const parsed = JSON.parse(fsSync.readFileSync(storePath(), 'utf-8'));
    if (Array.isArray(parsed)) {
      workspaces = parsed.filter((w: Workspace) => w && typeof w.id === 'string' && typeof w.name === 'string')
        .map((w: Workspace) => ({ ...w, note: w.note || '', folders: Array.isArray(w.folders) ? w.folders : [] }));
    }
  } catch {
    workspaces = [];
  }
}

export function listWorkspaces(): Workspace[] {
  return [...workspaces];
}

export async function saveWorkspace(input: { id?: string; name: string; note?: string; folders?: string[] }): Promise<Workspace | null> {
  const name = (input.name || '').trim();
  if (!name) return null;
  const folders: string[] = [];
  for (const folder of input.folders || []) {
    if (typeof folder !== 'string') continue;
    try {
      const stat = await fs.stat(folder);
      if (stat.isDirectory() && !folders.includes(folder)) folders.push(folder);
    } catch {
      // Folder is gone (unplugged disk, renamed): keep it out of the saved set.
    }
  }

  const now = Date.now();
  const existing = input.id ? workspaces.find((w) => w.id === input.id) : undefined;
  if (existing) {
    existing.name = name;
    existing.note = input.note || '';
    existing.folders = folders;
    existing.updatedAt = now;
    saveStore();
    return { ...existing };
  }

  const created: Workspace = {
    id: `ws-${now}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    note: input.note || '',
    folders,
    createdAt: now,
    updatedAt: now,
  };
  workspaces.push(created);
  saveStore();
  return { ...created };
}

export function deleteWorkspace(id: string): boolean {
  const before = workspaces.length;
  workspaces = workspaces.filter((w) => w.id !== id);
  if (workspaces.length === before) return false;
  saveStore();
  return true;
}

export function registerWorkspaceHandlers(): void {
  ipcMain.handle('workspaces:list', () => listWorkspaces());
  ipcMain.handle('workspaces:save', (_e, data: { id?: string; name: string; note?: string; folders?: string[] }) => saveWorkspace(data));
  ipcMain.handle('workspaces:delete', (_e, id: string) => deleteWorkspace(id));
}

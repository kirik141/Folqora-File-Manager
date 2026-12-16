import { shell, app } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import fsSync from 'fs';

export interface TrashEntry {
  originalPath: string;
  trashedAt: number;
  name: string;
  // Absolute path of the backup copy inside our trash folder (set when we keep
  // a restorable copy). On platforms where we only delegate to the OS trash
  // without a backup this stays undefined and restore is impossible.
  backupPath?: string;
  size: number;
  isDirectory: boolean;
}

let trashEntries: TrashEntry[] = [];
let indexLoaded = false;
let indexFilePath = '';

// Our own restorable trash folder (lives in userData so it survives app data,
// but is app-specific — independent of the OS recycle bin).
function getSfmTrashDir(): string {
  return path.join(app.getPath('userData'), 'sfm-trash');
}

function getIndexPath(): string {
  if (!indexFilePath) indexFilePath = path.join(app.getPath('userData'), 'sfm-trash-index.json');
  return indexFilePath;
}

async function ensureTrashDir(): Promise<string> {
  const dir = getSfmTrashDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

function saveIndex(): void {
  try {
    fsSync.writeFileSync(getIndexPath(), JSON.stringify(trashEntries), 'utf-8');
  } catch (e) {
    console.error('[Trash] Failed to save index:', e);
  }
}

/** Load the trash index from disk. Called once on app start. */
export function initTrash(): void {
  if (indexLoaded) return;
  indexLoaded = true;
  try {
    const raw = fsSync.readFileSync(getIndexPath(), 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      // Drop records whose backup is gone (purged, moved by hand, ...).
      trashEntries = parsed.filter((entry: TrashEntry) => {
        if (!entry?.originalPath) return false;
        if (!entry.backupPath) return false;
        return fsSync.existsSync(entry.backupPath);
      });
      saveIndex();
    }
  } catch {
    trashEntries = [];
  }
}

// Build a unique backup path for a file/folder name inside our trash dir.
function buildBackupPath(name: string): string {
  const safeName = (name || 'item').replace(/[<>:"/\\|?*]/g, '_');
  return path.join(getSfmTrashDir(), `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`);
}

// Folder size inside our trash copy, so the panel can show freed space.
async function measureSize(target: string, depth = 0): Promise<number> {
  if (depth > 20) return 0;
  try {
    const stat = await fs.lstat(target);
    if (!stat.isDirectory()) return stat.size;
    let total = 0;
    const entries = await fs.readdir(target, { withFileTypes: true });
    for (const entry of entries) {
      total += await measureSize(path.join(target, entry.name), depth + 1);
    }
    return total;
  } catch {
    return 0;
  }
}

export async function moveToTrash(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(filePath);
    const name = path.basename(filePath);

    // Keep a restorable copy in our own trash folder so undo (restore) works
    // on every platform. On Win/macOS we still also send it to the OS recycle
    // bin for the user-facing trash behaviour; on Linux the copy IS the trash.
    let backupPath: string | undefined;
    try {
      await ensureTrashDir();
      backupPath = buildBackupPath(name);
      if (stat.isDirectory()) {
        await fs.cp(filePath, backupPath, { recursive: true });
      } else {
        await fs.copyFile(filePath, backupPath);
      }
    } catch {
      // If we cannot keep a backup, deletion still proceeds; undo just won't work.
      backupPath = undefined;
    }

    // Actually remove the item: delegate to the OS recycle bin where possible,
    // otherwise (Linux or shell.trashItem unavailable) drop our backup-in-place
    // approach by moving the original into the trash folder directly.
    try {
      await shell.trashItem(filePath);
    } catch {
      // Fallback: if trashItem failed (e.g. on a different volume, permission,
      // or unsupported platform), remove the file directly. We already have a
      // backup copy if backupPath is set, so undo still works.
      try {
        if (stat.isDirectory()) await fs.rm(filePath, { recursive: true, force: true });
        else await fs.unlink(filePath);
      } catch {
        // Could not delete at all — roll back the backup we created so we don't
        // leave orphaned copies in the trash folder.
        if (backupPath) { try { await fs.rm(backupPath, { recursive: true, force: true }); } catch {} }
        return false;
      }
    }

    const size = backupPath ? await measureSize(backupPath) : 0;
    trashEntries.unshift({
      originalPath: filePath,
      trashedAt: Date.now(),
      name,
      backupPath,
      size,
      isDirectory: stat.isDirectory(),
    });
    saveIndex();
    return true;
  } catch (e) {
    console.error('[Trash] Failed to move to trash:', e);
    return false;
  }
}

export async function restoreFromTrash(originalPath: string): Promise<boolean> {
  const entry = trashEntries.find((e) => e.originalPath === originalPath);
  if (!entry) return false;

  try {
    // Refuse to overwrite an existing file at the original location — that
    // would silently destroy whatever now lives there.
    if (fsSync.existsSync(originalPath)) return false;

    if (entry.backupPath && fsSync.existsSync(entry.backupPath)) {
      // Move the backup back to the original location.
      await fs.mkdir(path.dirname(originalPath), { recursive: true });
      await fs.rename(entry.backupPath, originalPath);
      const idx = trashEntries.indexOf(entry);
      if (idx !== -1) trashEntries.splice(idx, 1);
      saveIndex();
      return true;
    }

    // No restorable backup available (only the OS recycle bin has the file).
    return false;
  } catch (e) {
    console.error('[Trash] Failed to restore:', e);
    return false;
  }
}

export function getTrashEntries(): TrashEntry[] {
  return [...trashEntries].sort((a, b) => b.trashedAt - a.trashedAt);
}

export function getTrashTotalSize(): number {
  return trashEntries.reduce((sum, entry) => sum + (entry.size || 0), 0);
}

/** Delete one item forever and remove its backup copy. */
export async function deleteFromTrash(originalPath: string): Promise<boolean> {
  const entry = trashEntries.find((e) => e.originalPath === originalPath);
  if (!entry) return false;
  try {
    if (entry.backupPath) await fs.rm(entry.backupPath, { recursive: true, force: true });
    trashEntries = trashEntries.filter((e) => e !== entry);
    saveIndex();
    return true;
  } catch (e) {
    console.error('[Trash] Failed to delete permanently:', e);
    return false;
  }
}

/** Delete everything in the app trash. Returns count and freed bytes. */
export async function emptyTrash(): Promise<{ removed: number; freed: number }> {
  const removed = trashEntries.length;
  const freed = getTrashTotalSize();
  try {
    for (const entry of trashEntries) {
      if (entry.backupPath) await fs.rm(entry.backupPath, { recursive: true, force: true });
    }
    trashEntries = [];
    saveIndex();
  } catch (e) {
    console.error('[Trash] Failed to empty trash:', e);
  }
  return { removed, freed };
}

// Periodic cleanup: drop backup copies that are older than the given number of
// days, so the trash folder doesn't grow unbounded.
export async function purgeOldBackups(maxAgeDays = 30): Promise<void> {
  try {
    const dir = getSfmTrashDir();
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
    let changed = false;
    for (const entry of entries) {
      const fp = path.join(dir, entry.name);
      try {
        const st = await fs.stat(fp);
        if (st.mtimeMs < cutoff) {
          await fs.rm(fp, { recursive: true, force: true });
          changed = true;
          trashEntries = trashEntries.filter((e) => e.backupPath !== fp);
        }
      } catch {}
    }
    if (changed) saveIndex();
  } catch {
    // Trash dir may not exist yet — nothing to purge.
  }
}

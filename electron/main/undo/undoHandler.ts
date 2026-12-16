import { ipcMain } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import { isProtectedPath, validatePath } from './systemGuard';
import { addHistoryEntry, getHistory, getHistoryEntry, clearHistory } from './historyLog';
import { moveToTrash, restoreFromTrash, getTrashEntries, getTrashTotalSize, deleteFromTrash, emptyTrash } from './trashManager';

interface UndoAction {
  id: string;
  type: 'rename' | 'move' | 'delete' | 'group';
  timestamp: number;
  entries: Array<{ from: string; to: string | null }>;
  metadata?: Record<string, unknown>;
}

const undoStack: UndoAction[] = [];
const MAX_UNDO = 100;

function pushUndo(action: Omit<UndoAction, 'id' | 'timestamp'>) {
  const full: UndoAction = {
    ...action,
    id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
  };
  undoStack.unshift(full);
  if (undoStack.length > MAX_UNDO) undoStack.pop();
}

function popUndo(): UndoAction | undefined {
  return undoStack.shift();
}

async function executeUndo(action: UndoAction): Promise<{ restored: number; failed: number }> {
  let restored = 0;
  let failed = 0;

  for (const entry of action.entries) {
    try {
      if (action.type === 'rename' || action.type === 'move' || action.type === 'group') {
        // Invert: to -> from. Guard against overwriting a file that may have
        // been created at the original location after the operation — undoing
        // must never silently clobber unrelated data.
        if (entry.to && entry.from && validatePath(entry.from) && validatePath(entry.to)) {
          const sourceExists = await fs.access(entry.to).then(() => true).catch(() => false);
          const destExists = await fs.access(entry.from).then(() => true).catch(() => false);
          if (sourceExists && !destExists) {
            await fs.rename(entry.to, entry.from);
            restored++;
          } else {
            failed++;
          }
        }
      } else if (action.type === 'delete') {
        // Restore from trash
        if (entry.from) {
          const ok = await restoreFromTrash(entry.from);
          if (ok) restored++;
          else failed++;
        }
      }
    } catch {
      failed++;
    }
  }

  return { restored, failed };
}

export function registerUndoHandlers() {
  ipcMain.handle('undo:getStack', () => {
    return undoStack.map((a) => ({
      id: a.id,
      type: a.type,
      timestamp: a.timestamp,
      entryCount: a.entries.length,
    }));
  });

  ipcMain.handle('undo:execute', async (_e, actionId: string) => {
    const action = undoStack.find((a) => a.id === actionId);
    if (!action) throw new Error('Action not found');
    const result = await executeUndo(action);
    const idx = undoStack.indexOf(action);
    if (idx !== -1) undoStack.splice(idx, 1);
    return result;
  });

  ipcMain.handle('undo:pop', async () => {
    const action = popUndo();
    if (!action) return null;
    const result = await executeUndo(action);
    return { action, result };
  });

  ipcMain.handle('undo:clear', () => {
    undoStack.length = 0;
  });

  ipcMain.handle('history:get', (_e, limit?: number) => {
    return getHistory(limit);
  });

  ipcMain.handle('history:clear', () => {
    clearHistory();
  });

  // Revert one operation from the activity feed. Unlike undo:execute this works
  // on the persistent history log, so old operations survive a restart.
  ipcMain.handle('history:revert', async (_e, entryId: string) => {
    const entry = getHistoryEntry(entryId);
    if (!entry) throw new Error('Entry not found');
    const result = await executeUndo({
      id: entry.id,
      type: entry.type,
      timestamp: entry.timestamp,
      entries: entry.entries,
    });
    return result;
  });

  ipcMain.handle('guard:checkPath', (_e, filePath: string) => {
    return { isProtected: isProtectedPath(filePath), isValid: validatePath(filePath) };
  });

  ipcMain.handle('trash:move', async (_e, filePath: string) => {
    if (!validatePath(filePath)) throw new Error('Invalid path');
    return moveToTrash(filePath);
  });

  ipcMain.handle('trash:restore', async (_e, originalPath: string) => {
    return restoreFromTrash(originalPath);
  });

  ipcMain.handle('trash:list', () => {
    return { entries: getTrashEntries(), totalSize: getTrashTotalSize() };
  });

  ipcMain.handle('trash:delete', async (_e, originalPath: string) => {
    return deleteFromTrash(originalPath);
  });

  ipcMain.handle('trash:empty', async () => {
    return emptyTrash();
  });

  // Wrapper for operations that should be undoable
  ipcMain.handle('undoable:rename', async (_e, oldPath: string, newPath: string) => {
    if (!validatePath(oldPath) || !validatePath(newPath)) throw new Error('Invalid path');
    if (isProtectedPath(oldPath)) throw new Error('Cannot modify protected system files');
    await fs.rename(oldPath, newPath);
    pushUndo({
      type: 'rename',
      entries: [{ from: oldPath, to: newPath }],
    });
    addHistoryEntry({
      type: 'rename',
      entries: [{ from: oldPath, to: newPath }],
      folder: path.dirname(oldPath),
    });
    return { ok: true };
  });

  ipcMain.handle('undoable:move', async (_e, sources: string[], dest: string) => {
    if (!validatePath(dest)) throw new Error('Invalid destination');
    const entries: Array<{ from: string; to: string }> = [];
    for (const src of sources) {
      if (!validatePath(src) || isProtectedPath(src)) continue;
      const destPath = path.join(dest, path.basename(src));
      await fs.rename(src, destPath);
      entries.push({ from: src, to: destPath });
    }
    if (entries.length > 0) {
      pushUndo({ type: 'move', entries });
      addHistoryEntry({ type: 'move', entries, folder: dest });
    }
    return { moved: entries.length };
  });

  ipcMain.handle('undoable:delete', async (_e, paths: string[]) => {
    const entries: Array<{ from: string; to: null }> = [];
    for (const p of paths) {
      if (!validatePath(p) || isProtectedPath(p)) continue;
      const ok = await moveToTrash(p);
      if (ok) entries.push({ from: p, to: null });
    }
    if (entries.length > 0) {
      pushUndo({ type: 'delete', entries });
      addHistoryEntry({ type: 'delete', entries, folder: path.dirname(paths[0] || '') });
    }
    return { deleted: entries.length };
  });

  ipcMain.handle('undoable:batch-rename', async (_e, suggestions: Array<{ oldPath: string; newPath: string }>) => {
    const entries: Array<{ from: string; to: string }> = [];
    for (const s of suggestions) {
      if (!validatePath(s.oldPath) || !validatePath(s.newPath)) continue;
      if (isProtectedPath(s.oldPath)) continue;
      try {
        await fs.rename(s.oldPath, s.newPath);
        entries.push({ from: s.oldPath, to: s.newPath });
      } catch {}
    }
    if (entries.length > 0) {
      pushUndo({ type: 'rename', entries });
      addHistoryEntry({
        type: 'rename',
        entries,
        folder: path.dirname(suggestions[0]?.oldPath || ''),
      });
    }
    return { renamed: entries.length };
  });
}

import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';

let isIndexing = false;
let stopRequested = false;

// File watching for incremental updates
const watchers = new Map<string, fsSync.FSWatcher>();
let watchDebounce: NodeJS.Timeout | null = null;
const WATCH_DEBOUNCE_MS = 2000;

// A folder change can send many events in a row. Write the index to disk at
// most once every 5 seconds instead of after every file.
let saveTimer: NodeJS.Timeout | null = null;
const SAVE_DEBOUNCE_MS = 5000;

function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    try {
      const { saveIndex } = await import('../indexStore');
      await saveIndex();
    } catch {}
  }, SAVE_DEBOUNCE_MS);
}

interface IndexingProgress {
  current: number;
  total: number;
  currentFile: string;
  status: 'running' | 'done' | 'error';
  message?: string;
}

type ProgressCallback = (progress: IndexingProgress) => void;

let progressCallback: ProgressCallback | null = null;

export function getIsIndexing(): boolean {
  return isIndexing;
}

// Start watching a directory for changes
export function startWatching(dirPath: string): void {
  if (watchers.has(dirPath)) return;
  
  try {
    const watcher = fsSync.watch(dirPath, { recursive: true }, (eventType, filename) => {
      if (!filename) return;
      
      // Debounce rapid changes
      if (watchDebounce) clearTimeout(watchDebounce);
      watchDebounce = setTimeout(async () => {
        const fp = path.join(dirPath, filename);
        try {
          const stat = await fs.stat(fp);
          // File exists — update or add to index
          const { addToFileIndex } = await import('../indexStore');
          const { extractText, INDEXABLE_EXT } = await import('./textExtractor');
          
          const name = path.basename(fp);
          const ext = path.extname(name).toLowerCase();
          
          if (stat.isFile() && INDEXABLE_EXT.has(ext)) {
            let content = '';
            try { content = await extractText(fp); } catch {}
            addToFileIndex({
              path: fp,
              name,
              ext,
              size: stat.size,
              modified: Math.floor(stat.mtimeMs),
              content: (content || '').slice(0, 500_000),
              rootPath: dirPath,
            });
            scheduleSave();
          }
        } catch {
          // File was deleted — remove from index
          const { clearIndexForRoot } = await import('../indexStore');
          // Note: clearIndexForRoot removes ALL files with this rootPath
          // For a single file deletion, we'd need a more targeted removal
          // For now, just log it
        }
      }, WATCH_DEBOUNCE_MS);
    });
    
    watchers.set(dirPath, watcher);
    console.log(`[Indexer] Started watching: ${dirPath}`);
  } catch (err) {
    console.error(`[Indexer] Failed to watch ${dirPath}:`, err);
  }
}

// Stop watching a directory
export function stopWatching(dirPath: string): void {
  const watcher = watchers.get(dirPath);
  if (watcher) {
    watcher.close();
    watchers.delete(dirPath);
    console.log(`[Indexer] Stopped watching: ${dirPath}`);
  }
}

// Stop all watchers
export function stopAllWatching(): void {
  for (const [dirPath, watcher] of watchers) {
    watcher.close();
    console.log(`[Indexer] Stopped watching: ${dirPath}`);
  }
  watchers.clear();
}

export async function startIndexing(
  rootPath: string,
  onProgress?: ProgressCallback
): Promise<void> {
  if (isIndexing) {
    throw new Error('Indexing already in progress');
  }

  isIndexing = true;
  stopRequested = false;
  if (onProgress) progressCallback = onProgress;

  // Normalize the root once so clearIndexForRoot and stored entries match exactly
  const resolvedRoot = path.resolve(rootPath);

  try {
    const { initIndex, saveIndex, addToFileIndex, clearIndexForRoot } = await import('../indexStore');
    const { extractText, INDEXABLE_EXT } = await import('./textExtractor');

    initIndex();
    clearIndexForRoot(resolvedRoot);

    const SKIP_DIRS = new Set([
      'node_modules', '.git', '.svn', 'dist', 'build', 'release',
      '__pycache__', '.idea', '.vscode', 'dist-electron',
      '$RECYCLE.BIN', 'System Volume Information', 'Windows', 'Program Files',
      'Program Files (x86)', 'AppData',
    ]);

    async function collect(dir: string, result: string[] = [], depth = 0): Promise<string[]> {
      if (stopRequested || depth > 8 || result.length >= 5000) return result;
      let entries;
      try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return result; }
      for (const entry of entries) {
        if (stopRequested || result.length >= 5000) break;
        const fp = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
            await collect(fp, result, depth + 1);
          }
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (INDEXABLE_EXT.has(ext)) result.push(fp);
        }
      }
      return result;
    }

    const files = await collect(resolvedRoot);
    let indexed = 0;

    for (let i = 0; i < files.length; i++) {
      if (stopRequested) break;
      const fp = files[i];
      progressCallback?.({
        current: i + 1,
        total: files.length,
        currentFile: path.basename(fp),
        status: 'running',
      });

      try {
        if (stopRequested) break;
        const stat = await fs.stat(fp);
        const name = path.basename(fp);
        const ext = path.extname(name).toLowerCase();
        let content = '';
        try { content = await extractText(fp); } catch {}
        addToFileIndex({
          path: fp,
          name,
          ext,
          size: stat.size,
          modified: Math.floor(stat.mtimeMs),
          content: (content || '').slice(0, 500_000),
          rootPath: resolvedRoot,
        });
        indexed++;
      } catch {}
    }

    await saveIndex();
    if (stopRequested) {
      progressCallback?.({
        current: indexed,
        total: files.length,
        currentFile: '',
        status: 'done',
        message: `Stopped. Indexed ${indexed} of ${files.length} files`,
      });
    } else {
      progressCallback?.({
        current: files.length,
        total: files.length,
        currentFile: '',
        status: 'done',
        message: `Indexed: ${indexed} files`,
      });
    }
  } catch (err) {
    progressCallback?.({
      current: 0,
      total: 0,
      currentFile: '',
      status: 'error',
      message: String(err),
    });
    throw err;
  } finally {
    isIndexing = false;
    const wasStopped = stopRequested;
    stopRequested = false;
    // Start watching only if indexing was NOT stopped by user
    if (!wasStopped) {
      startWatching(resolvedRoot);
    }
  }
}

export function stopIndexing(): void {
  stopRequested = true;
}

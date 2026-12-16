import { ipcMain } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { createReadStream } from 'fs';
import { createHash } from 'crypto';
import { validatePath, sendToRenderer } from '../utils';
import {
  buildDiff,
  summarize,
  type CompareFileMeta,
  type CompareOptions,
  type CompareRow,
  type CompareSummary,
} from './diff';

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', '__pycache__', '.idea', '.vscode',
  'dist', 'dist-electron', 'build', 'release',
  '$RECYCLE.BIN', 'System Volume Information',
]);

const MAX_DEPTH = 20;
const MAX_FILES = 200_000;
const HASH_CONCURRENCY = 4;
const PROGRESS_EVERY = 200;

export interface CompareRequest {
  left: string;
  right: string;
  bySize?: boolean;
  byDate?: boolean;
  byHash?: boolean;
  maxDepth?: number;
}

export interface CompareProgress {
  phase: 'scan' | 'hash';
  scanned: number;
  total: number;
  currentFile: string;
}

export interface CompareResult {
  ok: boolean;
  error?: string;
  cancelled?: boolean;
  rows: CompareRow[];
  summary: CompareSummary;
  hashed: number;
}

class CancelledError extends Error {
  constructor() {
    super('cancelled');
  }
}

// Each run gets a number. A new run or a cancel bumps it, which makes the
// older run stop at its next checkpoint.
let activeRun = 0;

function emitProgress(progress: CompareProgress): void {
  sendToRenderer('compare:progress', progress);
}

async function scanFolder(
  root: string,
  runId: number,
  onProgress: (scanned: number, currentFile: string) => void,
  maxDepth: number,
): Promise<Record<string, CompareFileMeta>> {
  const files: Record<string, CompareFileMeta> = {};
  const stack: Array<{ dir: string; depth: number }> = [{ dir: root, depth: 0 }];
  let scanned = 0;

  while (stack.length > 0) {
    if (runId !== activeRun) throw new CancelledError();
    const { dir, depth } = stack.pop() as { dir: string; depth: number };

    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue; // Unreadable folder: skip it, keep the rest of the scan.
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || depth + 1 > maxDepth) continue;
        stack.push({ dir: fullPath, depth: depth + 1 });
        continue;
      }

      if (!entry.isFile()) continue;

      try {
        const stat = await fs.stat(fullPath);
        const relativePath = path.relative(root, fullPath).split(path.sep).join('/');
        files[relativePath] = { size: stat.size, modified: Math.floor(stat.mtimeMs) };
        scanned += 1;
        if (scanned % PROGRESS_EVERY === 0) onProgress(scanned, relativePath);
        if (scanned >= MAX_FILES) {
          onProgress(scanned, relativePath);
          return files;
        }
      } catch {
        // File vanished or no access: skip it.
      }
    }
  }

  onProgress(scanned, '');
  return files;
}

// Streams that are hashing right now. A cancel destroys them, so a closed
// dialog does not keep the disk busy.
const activeStreams = new Set<ReturnType<typeof createReadStream>>();

function hashFile(filePath: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: string | undefined) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const hash = createHash('sha256');
      const stream = createReadStream(filePath);
      activeStreams.add(stream);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => { activeStreams.delete(stream); done(hash.digest('hex')); });
      stream.on('error', () => { activeStreams.delete(stream); done(undefined); });
      stream.on('close', () => { activeStreams.delete(stream); done(undefined); });
    } catch {
      done(undefined);
    }
  });
}

// Hash both sides of each pair with a small worker pool.
async function hashPairs(
  leftRoot: string,
  rightRoot: string,
  pairs: Array<{ key: string; left: CompareFileMeta; right: CompareFileMeta }>,
  runId: number,
  onProgress: (done: number, total: number, currentFile: string) => void,
): Promise<number> {
  const total = pairs.length * 2;
  let done = 0;
  let hashed = 0;
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (cursor < pairs.length) {
      if (runId !== activeRun) throw new CancelledError();
      const pair = pairs[cursor++];

      const leftHash = await hashFile(path.join(leftRoot, pair.key));
      done += 1;
      pair.left.hash = leftHash;
      if (leftHash) hashed += 1;

      const rightHash = await hashFile(path.join(rightRoot, pair.key));
      done += 1;
      pair.right.hash = rightHash;
      if (rightHash) hashed += 1;

      onProgress(done, total, pair.key);
    }
  };

  const workers = Math.min(HASH_CONCURRENCY, Math.max(pairs.length, 1));
  await Promise.all(Array.from({ length: workers }, worker));
  return hashed;
}

async function assertDirectory(dirPath: string): Promise<void> {
  const stat = await fs.stat(dirPath);
  if (!stat.isDirectory()) throw new Error(`Not a folder: ${dirPath}`);
}

export async function runCompare(request: CompareRequest): Promise<CompareResult> {
  const runId = ++activeRun;
  const options: CompareOptions = {
    bySize: request.bySize !== false,
    byDate: request.byDate === true,
    byHash: request.byHash === true,
  };
  const maxDepth = Math.min(Math.max(request.maxDepth ?? MAX_DEPTH, 1), MAX_DEPTH);
  const emptySummary = summarize([]);

  try {
    await assertDirectory(request.left);
    await assertDirectory(request.right);

    emitProgress({ phase: 'scan', scanned: 0, total: 0, currentFile: request.left });
    const leftFiles = await scanFolder(request.left, runId, (scanned, currentFile) => {
      emitProgress({ phase: 'scan', scanned, total: 0, currentFile });
    }, maxDepth);

    emitProgress({ phase: 'scan', scanned: 0, total: 0, currentFile: request.right });
    const rightFiles = await scanFolder(request.right, runId, (scanned, currentFile) => {
      emitProgress({ phase: 'scan', scanned, total: 0, currentFile });
    }, maxDepth);

    let hashed = 0;
    if (options.byHash) {
      const pairs: Array<{ key: string; left: CompareFileMeta; right: CompareFileMeta }> = [];
      for (const key of Object.keys(leftFiles)) {
        const l = leftFiles[key];
        const r = rightFiles[key];
        // Hashes only matter when both sides exist and sizes already match.
        if (r && l.size === r.size) pairs.push({ key, left: l, right: r });
      }

      hashed = await hashPairs(request.left, request.right, pairs, runId, (done, total, currentFile) => {
        emitProgress({ phase: 'hash', scanned: done, total, currentFile });
      });
    }

    if (runId !== activeRun) throw new CancelledError();

    const rows = buildDiff(leftFiles, rightFiles, options);
    return { ok: true, rows, summary: summarize(rows), hashed };
  } catch (err) {
    if (err instanceof CancelledError) {
      return { ok: false, cancelled: true, rows: [], summary: emptySummary, hashed: 0 };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      rows: [],
      summary: emptySummary,
      hashed: 0,
    };
  }
}

export function registerCompareHandlers(): void {
  ipcMain.handle('compare:run', async (_e, request: CompareRequest) => {
    if (!request || typeof request.left !== 'string' || typeof request.right !== 'string') {
      throw new Error('Invalid compare request');
    }
    if (!validatePath(request.left) || !validatePath(request.right)) {
      throw new Error('Invalid path');
    }
    if (path.resolve(request.left).toLowerCase() === path.resolve(request.right).toLowerCase()) {
      throw new Error('Pick two different folders');
    }
    return runCompare(request);
  });

  ipcMain.handle('compare:cancel', () => {
    activeRun += 1;
    for (const stream of activeStreams) {
      try { stream.destroy(); } catch {}
    }
    activeStreams.clear();
    return true;
  });
}

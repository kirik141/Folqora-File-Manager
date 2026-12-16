import fsSync from 'fs';
import fs from 'fs/promises';
import path from 'path';
import { sendToRenderer } from '../utils';
import { addHistoryEntry } from '../undo/historyLog';
import { matchesRule, uniqueName, type Rule } from './ruleMatcher';
import { listRules } from './rulesStore';

// One watcher per source folder. New files are checked after a short delay so
// the program that writes them has time to finish.
const watchers = new Map<string, fsSync.FSWatcher>();
const timers = new Map<string, NodeJS.Timeout>();
const WATCH_DELAY_MS = 1500;
const running = new Set<string>();

export interface AppliedRule {
  ruleId: string;
  ruleName: string;
  from: string;
  to: string;
  action: 'move' | 'copy';
  at: number;
}

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

async function takenNames(dir: string): Promise<Set<string>> {
  const taken = new Set<string>();
  try {
    for (const entry of await fs.readdir(dir)) taken.add(entry.toLowerCase());
  } catch {
    // Destination does not exist yet; the first file gets the plain name.
  }
  return taken;
}

async function applyRuleToFile(rule: Rule, filePath: string): Promise<AppliedRule | null> {
  let stat;
  try { stat = await fs.stat(filePath); } catch { return null; }
  if (!stat.isFile()) return null;

  const name = path.basename(filePath);
  const info = { name, ext: path.extname(name).toLowerCase(), size: stat.size, modified: Math.floor(stat.mtimeMs) };
  if (!matchesRule(rule, info)) return null;

  // Never touch files that are already in the destination (no loops).
  if (isInside(filePath, rule.destFolder)) return null;

  try {
    await fs.mkdir(rule.destFolder, { recursive: true });
    const taken = await takenNames(rule.destFolder);
    const target = path.join(rule.destFolder, uniqueName(name, taken));
    if (fsSync.existsSync(target)) return null;

    if (rule.action === 'copy') {
      await fs.copyFile(filePath, target);
    } else {
      try {
        await fs.rename(filePath, target);
      } catch {
        // Different disk: copy, then remove the source.
        await fs.copyFile(filePath, target);
        await fs.unlink(filePath);
      }
    }

    // The move goes into the activity feed, so it can be reverted there.
    if (rule.action === 'move') {
      addHistoryEntry({ type: 'move', entries: [{ from: filePath, to: target }], folder: rule.sourceFolder, template: rule.name });
    }

    const applied: AppliedRule = { ruleId: rule.id, ruleName: rule.name, from: filePath, to: target, action: rule.action, at: Date.now() };
    sendToRenderer('rules:applied', applied);
    return applied;
  } catch (e) {
    console.error(`[Rules] Failed to apply "${rule.name}":`, e);
    return null;
  }
}

/** Applies every enabled rule to one file. Returns what was done. */
export async function applyRulesToFile(filePath: string): Promise<AppliedRule[]> {
  const done: AppliedRule[] = [];
  for (const rule of listRules()) {
    if (!rule.enabled) continue;
    if (!isInside(filePath, rule.sourceFolder)) continue;
    const applied = await applyRuleToFile(rule, filePath);
    if (applied) done.push(applied);
  }
  return done;
}

function watchFolder(folder: string): void {
  if (watchers.has(folder)) return;
  try {
    const watcher = fsSync.watch(folder, { recursive: true }, (_event, filename) => {
      if (!filename) return;
      const full = path.join(folder, filename.toString());
      const prev = timers.get(full);
      if (prev) clearTimeout(prev);
      timers.set(full, setTimeout(async () => {
        timers.delete(full);
        if (running.has(full)) return;
        running.add(full);
        try { await applyRulesToFile(full); } finally { running.delete(full); }
      }, WATCH_DELAY_MS));
    });
    watchers.set(folder, watcher);
    console.log(`[Rules] Watching ${folder}`);
  } catch (e) {
    console.error(`[Rules] Cannot watch ${folder}:`, e);
  }
}

/** Starts watchers for all enabled rules. Safe to call again after a change. */
export function startRuleWatchers(): void {
  const wanted = new Set(listRules().filter((r) => r.enabled).map((r) => r.sourceFolder));
  for (const [folder, watcher] of watchers.entries()) {
    if (!wanted.has(folder)) {
      watcher.close();
      watchers.delete(folder);
    }
  }
  for (const folder of wanted) watchFolder(folder);
}

export function stopRuleWatchers(): void {
  for (const watcher of watchers.values()) watcher.close();
  watchers.clear();
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
}

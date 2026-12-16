import { app, ipcMain } from 'electron';
import fsSync from 'fs';
import path from 'path';
import { parseExtensions, type Rule } from './ruleMatcher';

// User rules: "when a file in this folder looks like this, move or copy it here".
// Stored in userData, applied by the watcher in ruleEngine.ts.

let rules: Rule[] = [];
let loaded = false;

function storePath(): string {
  return path.join(app.getPath('userData'), 'sfm-rules.json');
}

function saveStore(): void {
  try {
    fsSync.writeFileSync(storePath(), JSON.stringify(rules, null, 2), 'utf-8');
  } catch (e) {
    console.error('[Rules] Failed to save:', e);
  }
}

function normalize(input: Partial<Rule>): Rule | null {
  const sourceFolder = (input.sourceFolder || '').trim();
  const destFolder = (input.destFolder || '').trim();
  if (!sourceFolder || !destFolder) return null;

  return {
    id: input.id || `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: (input.name || '').trim() || 'Rule',
    enabled: input.enabled !== false,
    sourceFolder,
    destFolder,
    action: input.action === 'copy' ? 'copy' : 'move',
    extensions: Array.isArray(input.extensions)
      ? input.extensions.map((e) => e.replace(/^\./, '').toLowerCase()).filter(Boolean)
      : parseExtensions(String((input as { extensionsText?: string }).extensionsText || '')),
    nameContains: (input.nameContains || '').trim(),
    olderThanDays: Math.max(0, Number(input.olderThanDays) || 0),
    minSizeMB: Math.max(0, Number(input.minSizeMB) || 0),
    createdAt: input.createdAt || Date.now(),
  };
}

export function initRules(): void {
  if (loaded) return;
  loaded = true;
  try {
    const parsed = JSON.parse(fsSync.readFileSync(storePath(), 'utf-8'));
    if (Array.isArray(parsed)) {
      rules = parsed.map((r) => normalize(r)).filter((r): r is Rule => r !== null);
    }
  } catch {
    rules = [];
  }
}

export function listRules(): Rule[] {
  return [...rules];
}

export function saveRule(input: Partial<Rule>): Rule | null {
  const clean = normalize(input);
  if (!clean) return null;
  const index = input.id ? rules.findIndex((r) => r.id === input.id) : -1;
  if (index >= 0) rules[index] = { ...clean, createdAt: rules[index].createdAt };
  else rules.push(clean);
  saveStore();
  return index >= 0 ? rules[index] : clean;
}

export function deleteRule(id: string): boolean {
  const before = rules.length;
  rules = rules.filter((r) => r.id !== id);
  if (rules.length === before) return false;
  saveStore();
  return true;
}

export function setRuleEnabled(id: string, enabled: boolean): boolean {
  const rule = rules.find((r) => r.id === id);
  if (!rule) return false;
  rule.enabled = enabled;
  saveStore();
  return true;
}

// The watcher lives in ruleEngine, which imports this store, so it is loaded
// only when a rule changes — that keeps the module graph acyclic at start.
function restartWatchers(): void {
  try { require('./ruleEngine').startRuleWatchers(); } catch (e) { console.error('[Rules] Watcher restart failed:', e); }
}

export function registerRulesHandlers(): void {
  ipcMain.handle('rules:list', () => listRules());
  ipcMain.handle('rules:save', (_e, data: Partial<Rule>) => {
    const saved = saveRule(data);
    restartWatchers();
    return saved;
  });
  ipcMain.handle('rules:delete', (_e, id: string) => {
    const ok = deleteRule(id);
    restartWatchers();
    return ok;
  });
  ipcMain.handle('rules:toggle', (_e, id: string, enabled: boolean) => {
    const ok = setRuleEnabled(id, enabled);
    restartWatchers();
    return ok;
  });
}

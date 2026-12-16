import fs from 'fs';
import path from 'path';
import { app } from 'electron';

interface HistoryEntry {
  id: string;
  type: 'rename' | 'move' | 'delete' | 'group';
  timestamp: number;
  entries: Array<{ from: string; to: string | null }>;
  folder: string;
  template?: string;
}

const MAX_ENTRIES = 1000;
let historyPath = '';
let history: HistoryEntry[] = [];

export function initHistory(): void {
  historyPath = path.join(app.getPath('userData'), 'operation-history.json');
  try {
    if (fs.existsSync(historyPath)) {
      const raw = fs.readFileSync(historyPath, 'utf-8');
      history = JSON.parse(raw);
      console.log(`[History] Loaded ${history.length} entries`);
    }
  } catch (e) {
    console.error('[History] Failed to load:', e);
    history = [];
  }
}

export function saveHistory(): void {
  if (!historyPath) return;
  try {
    fs.writeFileSync(historyPath, JSON.stringify(history.slice(0, MAX_ENTRIES)), 'utf-8');
  } catch (e) {
    console.error('[History] Failed to save:', e);
  }
}

export function addHistoryEntry(entry: Omit<HistoryEntry, 'id' | 'timestamp'>): HistoryEntry {
  const full: HistoryEntry = {
    ...entry,
    id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
  };
  history = [full, ...history].slice(0, MAX_ENTRIES);
  saveHistory();
  return full;
}

export function getHistory(limit = 100): HistoryEntry[] {
  return history.slice(0, limit);
}

export function getHistoryEntry(id: string): HistoryEntry | undefined {
  return history.find((e) => e.id === id);
}

export function clearHistory(): void {
  history = [];
  saveHistory();
}

import fs from 'fs';
import path from 'path';
import { app } from 'electron';

interface LearningEntry {
  original: string;
  corrected: string;
  language: string;
  timestamp: number;
  accepted: boolean;
}

let learnerPath = '';
let entries: LearningEntry[] = [];

export function initLearner(): void {
  learnerPath = path.join(app.getPath('userData'), 'typo-learner.json');
  try {
    if (fs.existsSync(learnerPath)) {
      const raw = fs.readFileSync(learnerPath, 'utf-8');
      entries = JSON.parse(raw);
    }
  } catch {
    entries = [];
  }
}

function save(): void {
  if (!learnerPath) return;
  try {
    // Keep last 1000 entries
    fs.writeFileSync(learnerPath, JSON.stringify(entries.slice(0, 1000)), 'utf-8');
  } catch {}
}

export function recordCorrection(original: string, corrected: string, language: string, accepted: boolean): void {
  entries.unshift({
    original: original.toLowerCase(),
    corrected: corrected.toLowerCase(),
    language,
    timestamp: Date.now(),
    accepted,
  });
  if (entries.length > 1000) entries = entries.slice(0, 1000);
  save();
}

export function getLearnedCorrection(original: string, language: string): string | null {
  const lower = original.toLowerCase();
  const match = entries.find(
    (e) => e.original === lower && e.language === language && e.accepted
  );
  return match?.corrected || null;
}

export function getTopCorrections(language: string, limit = 10): Array<{ original: string; corrected: string; count: number }> {
  const counts = new Map<string, { corrected: string; count: number }>();
  for (const e of entries) {
    if (e.language === language && e.accepted) {
      const key = e.original;
      const existing = counts.get(key);
      if (existing) {
        existing.count++;
      } else {
        counts.set(key, { corrected: e.corrected, count: 1 });
      }
    }
  }
  return [...counts.entries()]
    .map(([original, data]) => ({ original, ...data }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

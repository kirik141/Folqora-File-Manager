import { ipcMain } from 'electron';
import { detectLanguage, getCommonTypos, getKeyboardNeighbors } from './dictionaryManager';
import { recordCorrection, getLearnedCorrection, initLearner } from './behaviorLearner';
import { levenshtein } from '../search/levenshtein';

function suggestTypoCorrection(query: string, knownWords?: Set<string>): string | null {
  const lower = query.toLowerCase().trim();
  const lang = detectLanguage(lower);

  // 1. Check learned corrections first
  const learned = getLearnedCorrection(lower, lang);
  if (learned && learned !== lower) return learned;

  // 2. Check common typos
  const typos = getCommonTypos(lang);
  for (const [typo, correct] of Object.entries(typos)) {
    if (lower.includes(typo) && typo !== correct) {
      return lower.replace(typo, correct);
    }
  }

  // 3. Check keyboard neighbors
  const neighbors = getKeyboardNeighbors(lang);
  if (lower.length >= 3) {
    for (let i = 0; i < lower.length; i++) {
      const ch = lower[i];
      const neighborsForChar = neighbors[ch];
      if (neighborsForChar) {
        for (const n of neighborsForChar) {
          const candidate = lower.slice(0, i) + n + lower.slice(i + 1);
          if (knownWords) {
            for (const word of knownWords) {
              if (levenshtein(candidate, word.toLowerCase()) <= 1 && candidate !== word.toLowerCase()) {
                return word;
              }
            }
          }
        }
      }
    }
  }

  return null;
}

export function registerTypoHandlers() {
  initLearner();

  ipcMain.handle('typo:suggest', (_e, query: string, knownWordsJson?: string) => {
    let knownWords: Set<string> | undefined;
    if (knownWordsJson) {
      try {
        const arr = JSON.parse(knownWordsJson) as string[];
        knownWords = new Set(arr.map((w) => w.toLowerCase()));
      } catch {}
    }
    return suggestTypoCorrection(query, knownWords);
  });

  ipcMain.handle('typo:learn', (_e, original: string, corrected: string, language: string, accepted: boolean) => {
    recordCorrection(original, corrected, language, accepted);
  });
}

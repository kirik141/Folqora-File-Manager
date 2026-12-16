// Suggest similar file names — "Связанные файлы"

import { levenshtein } from './levenshtein';

export interface FileSuggestion {
  name: string;
  path: string;
  score: number;
  reason: 'contains' | 'fuzzy' | 'partial' | 'related';
}

export function suggestSimilarFiles(
  query: string,
  files: Array<{ name: string; path: string }>,
  maxResults: number = 5
): FileSuggestion[] {
  const q = query.toLowerCase().trim();
  // Don't suggest for very short queries
  if (!q || q.length < 3 || files.length === 0) return [];

  const suggestions: FileSuggestion[] = [];

  for (const file of files) {
    const nameLower = file.name.toLowerCase();
    const nameNoExt = nameLower.replace(/\.[^.]+$/, '');

    // 1. Exact substring match — query appears in the name
    if (nameLower.includes(q)) {
      suggestions.push({ name: file.name, path: file.path, score: 90, reason: 'contains' });
      continue;
    }

    // 2. All query words appear in the name (for multi-word queries)
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1) {
      const allWordsMatch = words.every((w) => nameLower.includes(w));
      if (allWordsMatch) {
        suggestions.push({ name: file.name, path: file.path, score: 80, reason: 'partial' });
        continue;
      }
    }

    // 3. Fuzzy match — Levenshtein distance
    if (q.length >= 4 && nameNoExt.length >= 3) {
      const dist = levenshtein(q, nameNoExt);
      const maxLen = Math.max(q.length, nameNoExt.length);
      const similarity = 1 - dist / maxLen;
      if (similarity >= 0.6) {
        suggestions.push({ name: file.name, path: file.path, score: Math.round(similarity * 70), reason: 'fuzzy' });
      }
    }
  }

  // Sort by score descending, deduplicate, limit
  suggestions.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  return suggestions.filter((s) => {
    if (seen.has(s.path)) return false;
    seen.add(s.path);
    return true;
  }).slice(0, maxResults);
}

export function highlightMatch(text: string, query: string): { text: string; highlighted: boolean }[] {
  if (!query || !text) return [{ text, highlighted: false }];

  const lower = text.toLowerCase();
  const qLower = query.toLowerCase();
  const words = qLower.split(/\s+/).filter(Boolean);
  const result: { text: string; highlighted: boolean }[] = [];
  let lastIndex = 0;

  const matches: { start: number; end: number }[] = [];
  for (const word of words) {
    let idx = lower.indexOf(word, lastIndex);
    while (idx !== -1) {
      matches.push({ start: idx, end: idx + word.length });
      idx = lower.indexOf(word, idx + 1);
    }
  }

  matches.sort((a, b) => a.start - b.start);

  for (const match of matches) {
    if (match.start > lastIndex) {
      result.push({ text: text.slice(lastIndex, match.start), highlighted: false });
    }
    result.push({ text: text.slice(match.start, match.end), highlighted: true });
    lastIndex = match.end;
  }

  if (lastIndex < text.length) {
    result.push({ text: text.slice(lastIndex), highlighted: false });
  }

  return result.length > 0 ? result : [{ text, highlighted: false }];
}

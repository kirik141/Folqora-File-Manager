export function generateSnippet(
  content: string,
  query: string,
  contextSize: number = 80
): string {
  if (!content || !query) return '';

  const lower = content.toLowerCase();
  const queryLower = query.toLowerCase();
  const words = queryLower.split(/\s+/).filter(Boolean);

  // Try exact phrase first
  const phraseIdx = lower.indexOf(queryLower);
  if (phraseIdx !== -1) {
    const start = Math.max(0, phraseIdx - contextSize);
    const end = Math.min(content.length, phraseIdx + query.length + contextSize);
    let snippet = content.slice(start, end).replace(/\s+/g, ' ').trim();
    if (start > 0) snippet = '…' + snippet;
    if (end < content.length) snippet = snippet + '…';
    return snippet;
  }

  // Try to find all words near each other (proximity match)
  if (words.length > 1) {
    const positions: number[] = [];
    for (const word of words) {
      const idx = lower.indexOf(word);
      if (idx !== -1) positions.push(idx);
    }
    if (positions.length === words.length) {
      const minPos = Math.min(...positions);
      const maxPos = Math.max(...positions);
      // If all words are within a reasonable window, show that context
      if (maxPos - minPos <= 300) {
        const start = Math.max(0, minPos - contextSize);
        const end = Math.min(content.length, maxPos + contextSize);
        let snippet = content.slice(start, end).replace(/\s+/g, ' ').trim();
        if (start > 0) snippet = '…' + snippet;
        if (end < content.length) snippet = snippet + '…';
        return snippet;
      }
    }
  }

  // Fall back to first matching word
  for (const word of words) {
    const idx = lower.indexOf(word);
    if (idx !== -1) {
      const start = Math.max(0, idx - contextSize);
      const end = Math.min(content.length, idx + word.length + contextSize);
      let snippet = content.slice(start, end).replace(/\s+/g, ' ').trim();
      if (start > 0) snippet = '…' + snippet;
      if (end < content.length) snippet = snippet + '…';
      return snippet;
    }
  }

  return content.slice(0, 200).replace(/\s+/g, ' ').trim();
}



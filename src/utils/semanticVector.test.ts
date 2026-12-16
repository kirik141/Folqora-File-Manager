import { describe, expect, it } from 'vitest';
import { buildTfIdf, rankQuery } from '../../electron/main/search/semanticVector';

describe('semantic ranking', () => {
  it('ranks a matching document above a non-matching one', () => {
    const index = buildTfIdf([
      { key: 'a', tokens: ['sea', 'sunset', 'photo', 'beach'] },
      { key: 'b', tokens: ['contract', 'payment', 'signature', 'terms'] },
    ]);
    const hits = rankQuery(['beach'], index);
    expect(hits).toHaveLength(1);
    expect(hits[0].key).toBe('a');
    expect(hits[0].score).toBeGreaterThan(0);
  });

  it('returns nothing when no document has the word', () => {
    const index = buildTfIdf([{ key: 'a', tokens: ['sea', 'sunset'] }]);
    expect(rankQuery(['invoice'], index)).toEqual([]);
  });

  it('puts the better match first', () => {
    const index = buildTfIdf([
      { key: 'many', tokens: ['report', 'report', 'report', 'report', 'report'] },
      { key: 'one', tokens: ['report', 'holiday', 'photo', 'music', 'video'] },
    ]);
    const hits = rankQuery(['report'], index);
    expect(hits[0].key).toBe('many');
  });

  it('handles an empty index', () => {
    const index = buildTfIdf([]);
    expect(rankQuery(['anything'], index)).toEqual([]);
  });
});

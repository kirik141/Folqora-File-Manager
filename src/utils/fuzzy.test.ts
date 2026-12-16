import { describe, it, expect } from 'vitest';
import { suggestCorrection } from '../../src/utils/fuzzy';

describe('fuzzy search', () => {
  it('should fix doubled ending (расходыы → расходы)', () => {
    const result = suggestCorrection('расходыы');
    expect(result).toBe('расходы');
  });

  it('should fix common typos (расходы → расход)', () => {
    const result = suggestCorrection('расходы');
    expect(result).toBe('расход');
  });

  it('should fix отчет → отчёт', () => {
    const result = suggestCorrection('отчет');
    expect(result).toBe('отчёт');
  });

  it('should return null for unknown words', () => {
    const result = suggestCorrection('xyz');
    expect(result).toBeNull();
  });

  it('should handle empty input', () => {
    const result = suggestCorrection('');
    expect(result).toBeNull();
  });

  it('should not suggest if already correct', () => {
    const result = suggestCorrection('расход');
    expect(result).toBeNull();
  });
});

import { describe, it, expect } from 'vitest';
import { buildDiff, summarize, DATE_TOLERANCE_MS, type CompareFileMeta, type CompareOptions } from '../../electron/main/compare/diff';

const meta = (size: number, modified: number, hash?: string): CompareFileMeta => ({ size, modified, hash });
const opts = (overrides: Partial<CompareOptions> = {}): CompareOptions => ({
  bySize: true,
  byDate: false,
  byHash: false,
  ...overrides,
});

describe('buildDiff', () => {
  it('marks files that exist on one side only', () => {
    const rows = buildDiff({ 'a.txt': meta(10, 1000) }, { 'b.txt': meta(20, 1000) }, opts());
    expect(rows.map((r) => [r.relativePath, r.status])).toEqual([
      ['a.txt', 'leftOnly'],
      ['b.txt', 'rightOnly'],
    ]);
  });

  it('reports equal size and date as same', () => {
    const rows = buildDiff({ 'a.txt': meta(10, 1000) }, { 'a.txt': meta(10, 1000) }, opts({ byDate: true }));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('same');
    expect(rows[0].reasons).toEqual([]);
  });

  it('ignores small date differences inside the tolerance', () => {
    const left = { 'a.txt': meta(10, 1000) };
    const right = { 'a.txt': meta(10, 1000 + DATE_TOLERANCE_MS) };
    expect(buildDiff(left, right, opts({ byDate: true }))[0].status).toBe('same');
  });

  it('reports date differences outside the tolerance', () => {
    const rows = buildDiff({ 'a.txt': meta(10, 1000) }, { 'a.txt': meta(10, 9000) }, opts({ byDate: true }));
    expect(rows[0].status).toBe('different');
    expect(rows[0].reasons).toContain('date');
  });

  it('reports size differences when size comparison is on', () => {
    const rows = buildDiff({ 'a.txt': meta(10, 1000) }, { 'a.txt': meta(99, 1000) }, opts());
    expect(rows[0].status).toBe('different');
    expect(rows[0].reasons).toEqual(['size']);
  });

  it('never calls files equal when sizes differ, even with size off', () => {
    const rows = buildDiff({ 'a.txt': meta(10, 1000) }, { 'a.txt': meta(99, 1000) }, opts({ bySize: false, byHash: true }));
    expect(rows[0].status).toBe('different');
  });

  it('reports hash differences only when both hashes are present', () => {
    const withHash = buildDiff(
      { 'a.txt': meta(10, 1000, 'aaa') },
      { 'a.txt': meta(10, 1000, 'bbb') },
      opts({ byHash: true }),
    );
    expect(withHash[0].status).toBe('different');
    expect(withHash[0].reasons).toEqual(['hash']);

    const withoutHash = buildDiff({ 'a.txt': meta(10, 1000) }, { 'a.txt': meta(10, 1000) }, opts({ byHash: true }));
    expect(withoutHash[0].status).toBe('same');
  });

  it('sorts differences before unchanged files', () => {
    const rows = buildDiff(
      { 'same.txt': meta(1, 1), 'diff.txt': meta(1, 1), 'gone.txt': meta(1, 1) },
      { 'same.txt': meta(1, 1), 'diff.txt': meta(2, 1), 'new.txt': meta(1, 1) },
      opts(),
    );
    expect(rows.map((r) => r.status)).toEqual(['different', 'leftOnly', 'rightOnly', 'same']);
  });

  it('handles nested relative paths with forward slashes', () => {
    const rows = buildDiff({ 'docs/2024/a.txt': meta(1, 1) }, { 'docs/2024/a.txt': meta(2, 1) }, opts());
    expect(rows[0].relativePath).toBe('docs/2024/a.txt');
    expect(rows[0].status).toBe('different');
  });
});

describe('summarize', () => {
  it('counts statuses and totals sizes', () => {
    const rows = buildDiff(
      { 'a.txt': meta(10, 1), 'b.txt': meta(20, 1) },
      { 'a.txt': meta(10, 1), 'c.txt': meta(5, 1) },
      opts(),
    );
    const summary = summarize(rows);
    expect(summary.total).toBe(3);
    expect(summary.same).toBe(1);
    expect(summary.leftOnly).toBe(1);
    expect(summary.rightOnly).toBe(1);
    expect(summary.different).toBe(0);
    expect(summary.leftSize).toBe(30);
    expect(summary.rightSize).toBe(15);
  });
});

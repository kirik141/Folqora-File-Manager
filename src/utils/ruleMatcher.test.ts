import { describe, expect, it } from 'vitest';
import { matchesRule, parseExtensions, uniqueName, type Rule } from '../../electron/main/rules/ruleMatcher';

const base: Rule = {
  id: 'r1',
  name: 'PDF to archive',
  enabled: true,
  sourceFolder: 'C:\\Inbox',
  destFolder: 'C:\\Archive',
  action: 'move',
  extensions: ['pdf'],
  nameContains: '',
  olderThanDays: 0,
  minSizeMB: 0,
  createdAt: 0,
};

const pdf = { name: 'report.pdf', ext: '.pdf', size: 2048, modified: 1_000_000 };

describe('matchesRule', () => {
  it('matches a file with the right extension', () => {
    expect(matchesRule(base, pdf)).toBe(true);
  });

  it('rejects another extension', () => {
    expect(matchesRule(base, { ...pdf, name: 'photo.jpg', ext: '.jpg' })).toBe(false);
  });

  it('does nothing when the rule is off', () => {
    expect(matchesRule({ ...base, enabled: false }, pdf)).toBe(false);
  });

  it('checks the word in the name', () => {
    const rule = { ...base, nameContains: 'отчёт' };
    expect(matchesRule(rule, { ...pdf, name: 'Отчёт 2026.pdf' })).toBe(true);
    expect(matchesRule(rule, { ...pdf, name: 'Договор.pdf' })).toBe(false);
  });

  it('checks the age in days', () => {
    const now = 10 * 24 * 60 * 60 * 1000;
    const rule = { ...base, olderThanDays: 5 };
    expect(matchesRule(rule, pdf, now)).toBe(true);
    expect(matchesRule(rule, { ...pdf, modified: now - 2 * 24 * 60 * 60 * 1000 }, now)).toBe(false);
  });

  it('checks the size in megabytes', () => {
    const rule = { ...base, minSizeMB: 1 };
    expect(matchesRule(rule, { ...pdf, size: 2 * 1024 * 1024 })).toBe(true);
    expect(matchesRule(rule, { ...pdf, size: 1024 })).toBe(false);
  });

  it('ignores files that are still being downloaded', () => {
    expect(matchesRule(base, { ...pdf, name: 'report.pdf.crdownload' })).toBe(false);
  });
});

describe('helpers', () => {
  it('parses an extension list', () => {
    expect(parseExtensions('pdf, .JPG ; png')).toEqual(['pdf', 'jpg', 'png']);
  });

  it('adds a counter when the name is taken', () => {
    expect(uniqueName('a.txt', new Set())).toBe('a.txt');
    expect(uniqueName('a.txt', new Set(['a.txt']))).toBe('a (2).txt');
    expect(uniqueName('a.txt', new Set(['a.txt', 'a (2).txt']))).toBe('a (3).txt');
  });
});

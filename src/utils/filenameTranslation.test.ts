import { describe, expect, it } from 'vitest';
import { translateFileNameToLang } from './translation';

describe('translateFileNameToLang', () => {
  it('translates a known Russian folder name to English', () => {
    expect(translateFileNameToLang('Снимки', 'en')).toBe('photos');
  });

  it('does not transliterate an unknown Russian name', () => {
    const result = translateFileNameToLang('АбракадабраИкс', 'en');
    expect(result).toBeNull();
  });

  it('keeps the file extension out of the label', () => {
    const result = translateFileNameToLang('Договор.pdf', 'en');
    expect(result).toBe('contract');
  });

  it('returns null for a plain English name when the target is English', () => {
    expect(translateFileNameToLang('notes.txt', 'en')).toBeNull();
  });

  it('does not translate a name that is already in the user language', () => {
    expect(translateFileNameToLang('Договор.pdf', 'ru')).toBeNull();
    expect(translateFileNameToLang('Мои документы', 'ru')).toBeNull();
    expect(translateFileNameToLang('Rechnung.pdf', 'de')).toBeNull();
    expect(translateFileNameToLang('Documents', 'en')).toBeNull();
  });

  it('translates a name from another language into the user language', () => {
    expect(translateFileNameToLang('contract.pdf', 'ru')).toBe('договор');
  });

  it('drops a translation that repeats the name', () => {
    expect(translateFileNameToLang('Plan.pdf', 'en')).toBeNull();
  });
});

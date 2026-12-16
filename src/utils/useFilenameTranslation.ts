import { useEffect, useState } from 'react';
import { translateName } from '../api/client';

// Перевод имён файлов держит большую таблицу слов, поэтому файл грузится
// отдельным куском приложения. Пока он не пришёл, подсказка просто не видна.
type Translator = typeof import('./translation')['translateFileNameToLang'];

let translator: Translator | null = null;
let loading = false;
const listeners = new Set<() => void>();

function load(): void {
  if (loading || translator) return;
  loading = true;
  import('./translation')
    .then((mod) => {
      translator = mod.translateFileNameToLang;
      for (const fn of listeners) fn();
      listeners.clear();
    })
    .catch(() => { loading = false; });
}

/** Returns the translator when the file is loaded and the setting is on. */
export function useFilenameTranslator(enabled: boolean): Translator | null {
  const [, setReady] = useState(!!translator);

  useEffect(() => {
    if (!enabled || translator) return;
    load();
    const fn = () => setReady(true);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, [enabled]);

  return enabled ? translator : null;
}

// ==================== AI FALLBACK ====================
// Словарь знает не все слова. Если словарь имя не перевёл, имя переводит
// локальная модель в главном процессе. Ответы кешируются.

const aiCache = new Map<string, string | null>();
const pending = new Set<string>();
const keyListeners = new Map<string, Set<() => void>>();
const queue: Array<{ key: string; name: string; lang: string }> = [];
let active = 0;
const MAX_ACTIVE = 1;

function notify(key: string): void {
  const set = keyListeners.get(key);
  if (set) for (const fn of set) fn();
}

function pump(): void {
  while (active < MAX_ACTIVE && queue.length > 0) {
    const job = queue.shift()!;
    active++;
    translateName(job.name, job.lang)
      .then((res) => {
        aiCache.set(job.key, typeof res === 'string' && res && res !== job.name ? res : null);
      })
      .catch(() => { aiCache.set(job.key, null); })
      .finally(() => {
        active--;
        pending.delete(job.key);
        notify(job.key);
        pump();
      });
  }
}

function enqueue(key: string, name: string, lang: string): void {
  if (aiCache.has(key) || pending.has(key)) return;
  pending.add(key);
  queue.push({ key, name, lang });
  pump();
}

// Имя уже на языке пользователя: модель не нужна.
// Для языков с латинскими буквами это решает словарь.
function alreadyInLang(name: string, lang: string): boolean {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const cyr = /[а-яёіїєґ]/i.test(base);
  const lat = /[a-z]/i.test(base);
  const zh = /[\u4e00-\u9fff]/.test(base);
  const ja = /[\u3040-\u30ff]/.test(base);
  const ko = /[\uac00-\ud7af]/.test(base);
  const ar = /[\u0600-\u06ff]/.test(base);
  const other = lat || zh || ja || ko || ar;

  if (lang === 'ru') return cyr && !/[іїєґ]/i.test(base) && !other;
  if (lang === 'uk') return cyr && !other;
  if (lang === 'zh') return zh && !cyr && !lat && !ja && !ko && !ar;
  if (lang === 'ja') return ja && !cyr && !lat && !zh && !ko && !ar;
  if (lang === 'ko') return ko && !cyr && !lat && !zh && !ja && !ar;
  if (lang === 'ar') return ar && !cyr && !lat && !zh && !ja && !ko;
  if (lang === 'en') return lat && !cyr && !zh && !ja && !ko && !ar;
  return false;
}

// ==================== HOOK ====================

/**
 * Translated file name for display. The dictionary is used first; when it has
 * no answer, the local model translates the name in the main process.
 */
export function useTranslatedFilename(name: string, lang: string, enabled: boolean): string | null {
  const translateFilename = useFilenameTranslator(enabled);
  const key = `${lang}|${name}`;
  const [, force] = useState(0);
  const dictValue = enabled && translateFilename ? translateFilename(name, lang) : null;

  useEffect(() => {
    if (!enabled) return;
    let set = keyListeners.get(key);
    if (!set) {
      set = new Set();
      keyListeners.set(key, set);
    }
    const fn = () => force((v) => v + 1);
    set.add(fn);
    return () => {
      set!.delete(fn);
      if (set!.size === 0) keyListeners.delete(key);
    };
  }, [key, enabled]);

  useEffect(() => {
    if (!enabled || !translateFilename || dictValue) return;
    if (alreadyInLang(name, lang)) return;
    enqueue(key, name, lang);
  }, [enabled, translateFilename, dictValue, key, name, lang]);

  if (!enabled) return null;
  if (dictValue) return dictValue;
  const ai = aiCache.get(key);
  return ai && ai !== name ? ai : null;
}

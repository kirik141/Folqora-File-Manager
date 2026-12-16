import path from 'path';
import { listModels, loadConfig } from './ollamaClient';

// ==================== LANGUAGE HELPERS ====================

export const LANG_NAMES: Record<string, string> = {
  ru: 'Russian', en: 'English', zh: 'Chinese', es: 'Spanish', ja: 'Japanese', de: 'German',
  fr: 'French', ar: 'Arabic', pt: 'Portuguese', it: 'Italian', ko: 'Korean', pl: 'Polish',
  tr: 'Turkish', nl: 'Dutch', sv: 'Swedish', uk: 'Ukrainian',
};

const LATIN_LANGS = new Set(['en', 'de', 'fr', 'es', 'pt', 'it', 'nl', 'sv', 'pl', 'tr']);

/** True when the name is written in the letters of the user's language. */
export function isNameInLang(name: string, lang: string): boolean {
  const letters = name.replace(/[^\p{L}]/gu, '');
  if (!letters) return true;
  const hasCyr = /[а-яёіїєґ]/i.test(letters);
  const hasRu = /[а-яё]/i.test(letters);
  const hasUk = /[іїєґ]/i.test(letters);
  const hasLatin = /[a-z]/i.test(letters);
  const hasZh = /[\u4e00-\u9fff]/.test(letters);
  const hasJa = /[\u3040-\u30ff]/.test(letters);
  const hasKo = /[\uac00-\ud7af]/.test(letters);
  const hasAr = /[\u0600-\u06ff]/.test(letters);
  const otherScripts = hasLatin || hasZh || hasJa || hasKo || hasAr;

  // The name is in the user's language only when all its letters use the
  // letters of that language. Mixed names like "отчет_final" are translated.
  if (lang === 'ru') return hasRu && !hasUk && !otherScripts;
  if (lang === 'uk') return hasCyr && !otherScripts;
  if (lang === 'zh') return hasZh && !hasCyr && !hasLatin && !hasJa && !hasKo && !hasAr;
  if (lang === 'ja') return hasJa && !hasCyr && !hasLatin && !hasZh && !hasKo && !hasAr;
  if (lang === 'ko') return hasKo && !hasCyr && !hasLatin && !hasZh && !hasJa && !hasAr;
  if (lang === 'ar') return hasAr && !hasCyr && !hasLatin && !hasZh && !hasJa && !hasKo;
  // Latin letters are shared by many languages, so the alphabet does not tell the language.
  if (LATIN_LANGS.has(lang)) return false;
  return false;
}

// ==================== CLEANUP ====================

/** Turn a model answer into a safe file name. */
export function cleanTranslatedName(raw: string, original: string): string {
  if (!raw) return '';
  let text = raw.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) || '';
  text = text.replace(/^(перевод|translation|translated|название|name)\s*[:\-—]\s*/i, '');
  text = text.replace(/^["'«»`*#\s]+|["'«»`*.\s]+$/g, '');
  text = text.replace(/\.[a-z0-9]{2,5}$/i, '');
  text = text.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ');
  text = text.replace(/[.,;:!?]+/g, '');
  text = text.replace(/\s+/g, '_').replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '');
  if (text.length > 60) text = text.slice(0, 60).replace(/_+$/, '');
  if (!text) return '';
  if (text.toLowerCase() === original.toLowerCase()) return '';
  return text;
}

// ==================== LOCAL MODEL ====================

const VISION_HINTS = ['llava', 'bakllava', 'moondream', 'qwen2.5vl', 'qwen2.5-vl', 'qwen2-vl', 'qwen2vl', 'minicpm-v', 'gemma3', 'llama3.2-vision', 'internvl', 'granite3.2-vision'];

export async function pickTextModel(): Promise<string | null> {
  try {
    const config = loadConfig();
    const models = await listModels(config.url);
    if (models.length === 0) return null;
    const names = models.map((m) => m.name);
    if (names.includes(config.model)) return config.model;
    const text = models.find((m) => !VISION_HINTS.some((h) => m.name.toLowerCase().includes(h)));
    return text ? text.name : null;
  } catch {
    return null;
  }
}

export interface TranslationStatus {
  available: boolean;
  model: string | null;
  installCommand: string;
}

export async function getTranslationStatus(): Promise<TranslationStatus> {
  const model = await pickTextModel();
  return { available: Boolean(model), model, installCommand: 'ollama pull qwen2.5:1.5b' };
}

function examplesFor(targetLang: string): string {
  if (targetLang === 'ru') return 'spiderfoot -> паучья лапа\ncontract -> договор\nreport -> отчёт\nmeeting_notes -> заметки о встрече';
  if (targetLang === 'uk') return 'spiderfoot -> павуча лапа\ncontract -> договір\nreport -> звіт';
  if (targetLang === 'en') return 'договор -> contract\nотчёт -> report\nпаучья лапа -> spider paw';
  return '';
}

async function askModel(base: string, targetLang: string, model: string): Promise<string> {
  const config = loadConfig();
  const langName = LANG_NAMES[targetLang] || 'Russian';
  const examples = examplesFor(targetLang);
  const prompt = `Translate the file name below into ${langName}.\n` +
    `Give a natural ${langName} name for a file: 1 to 3 words, translation of the meaning, not letter by letter.\n` +
    `Write only in ${langName}. Do not explain. No quotes. No file extension.\n` +
    (examples ? `Examples:\n${examples}\n` : '') +
    `File name: ${base}\nTranslation:`;
  const res = await fetch(`${config.url}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      options: { temperature: 0.1, num_predict: 32, top_p: 0.9 },
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Ollama error: ${res.status}`);
  const data = await res.json() as { response?: string };
  return data.response || '';
}

// ==================== DICTIONARY FALLBACK ====================

const EN_RU: Record<string, string> = {
  contract: 'договор', agreement: 'соглашение', invoice: 'счёт', receipt: 'квитанция',
  report: 'отчёт', summary: 'сводка', application: 'заявка', request: 'запрос',
  presentation: 'презентация', protocol: 'протокол', certificate: 'сертификат',
  instruction: 'инструкция', guide: 'руководство', note: 'заметка', list: 'список',
  table: 'таблица', database: 'база_данных', expense: 'расходы', income: 'доходы',
  profit: 'прибыль', budget: 'бюджет', finance: 'финансы', tax: 'налог',
  photo: 'фото', picture: 'картинка', image: 'изображение', audio: 'аудио', music: 'музыка',
  video: 'видео', movie: 'фильм', archive: 'архив', code: 'код', script: 'скрипт',
  program: 'программа', project: 'проект', task: 'задача', meeting: 'встреча',
  conference: 'конференция', plan: 'план', strategy: 'стратегия',
  analysis: 'анализ', research: 'исследование', review: 'обзор', template: 'шаблон',
  test: 'тест', error: 'ошибка', issue: 'проблема', feature: 'функция', license: 'лицензия',
  terms: 'условия', description: 'описание', title: 'название', author: 'автор',
  date: 'дата', time: 'время', version: 'версия', name: 'имя', type: 'тип',
  file: 'файл', folder: 'папка', document: 'документ', text: 'текст', data: 'данные',
  settings: 'настройки', help: 'помощь', search: 'поиск', copy: 'копировать',
  paste: 'вставить', delete: 'удалить', create: 'создать', edit: 'редактировать',
  save: 'сохранить', open: 'открыть', close: 'закрыть', start: 'старт', stop: 'стоп',
  cancel: 'отмена', spider: 'паук', foot: 'нога', spiderfoot: 'паучья_лапа',
  january: 'январь', february: 'февраль', march: 'март', april: 'апрель', may: 'май',
  june: 'июнь', july: 'июль', august: 'август', september: 'сентябрь', october: 'октябрь',
  november: 'ноябрь', december: 'декабрь',
};

const RU_EN: Record<string, string> = {};
for (const [en, ru] of Object.entries(EN_RU)) {
  for (const variant of ru.split('_')) if (variant && !RU_EN[variant]) RU_EN[variant] = en.split('_').join(' ');
}

function translateByDict(base: string, targetLang: string): string {
  const dict = targetLang === 'ru' ? EN_RU : targetLang === 'en' ? RU_EN : null;
  if (!dict) return '';
  const words = base.split(/[\s_\-.,;!?()]+/).filter(Boolean);
  let any = false;
  const out = words.map((w) => {
    const hit = dict[w.toLowerCase()];
    if (hit) { any = true; return hit; }
    return w;
  });
  if (!any) return '';
  return cleanTranslatedName(out.join(' '), base);
}

// ==================== PUBLIC API ====================

export interface NameTranslationResult {
  name: string;
  changed: boolean;
  source: 'ai' | 'dictionary' | 'same' | 'none';
}

/**
 * Translate a file name into the user's language.
 * A name already written in that language stays as it is.
 */
export async function translateFileName(name: string, targetLang = 'ru'): Promise<NameTranslationResult> {
  const ext = path.extname(name);
  const base = ext ? name.slice(0, name.length - ext.length) : name;
  if (!base.trim()) return { name, changed: false, source: 'same' };
  if (!LANG_NAMES[targetLang]) return { name, changed: false, source: 'none' };

  // The name is already in the user's language: no second translation.
  if (isNameInLang(base, targetLang)) return { name, changed: false, source: 'same' };

  try {
    const model = await pickTextModel();
    if (model) {
      const answer = await askModel(base, targetLang, model);
      const cleaned = cleanTranslatedName(answer, base);
      // Keep an answer only when it is really written in the user's language.
      const accepted = cleaned && (LATIN_LANGS.has(targetLang)
        ? /[a-z]/i.test(cleaned) && !/[а-яё\u4e00-\u9fff\uac00-\ud7af]/.test(cleaned)
        : isNameInLang(cleaned, targetLang));
      if (accepted) return { name: `${cleaned}${ext}`, changed: true, source: 'ai' };
    }
  } catch (err) {
    console.error('[NameTranslate] Model failed:', err);
  }

  const byDict = translateByDict(base, targetLang);
  if (byDict) return { name: `${byDict}${ext}`, changed: true, source: 'dictionary' };

  return { name, changed: false, source: 'none' };
}

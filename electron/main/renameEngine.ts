import path from 'path';
import { ocrImage, isOcrCandidate } from './ocr';

// ==================== STOP WORDS ====================
const STOP_WORDS_RU = new Set([
  'и', 'в', 'на', 'не', 'с', 'по', 'для', 'от', 'до', 'из', 'за', 'что', 'как',
  'это', 'его', 'её', 'их', 'при', 'об', 'после', 'перед', 'между', 'через',
  'также', 'может', 'быть', 'было', 'был', 'будет', 'есть', 'нет', 'да', 'то',
  'ни', 'уже', 'ещё', 'еще', 'все', 'всё', 'вся', 'всех', 'этот', 'эта', 'эти',
  'тот', 'та', 'те', 'кто', 'где', 'когда', 'почему', 'зачем', 'который', 'которая',
  'которое', 'которые', 'такой', 'такая', 'такие', 'такого', 'такой', 'такую',
  'другой', 'другая', 'другие', 'другого', 'другую',
  'каждый', 'каждая', 'каждое', 'каждого', 'каждую',
  'первый', 'второй', 'третий', 'четвертый', 'пятый',
  'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять',
  'более', 'менее', 'самый', 'самая', 'самое', 'самого', 'самую',
  'очень', 'довольно', 'достаточно', 'слишком', 'чрезмерно',
  'почти', 'примерно', 'около', 'приблизительно',
  'именно', 'особенно', 'в частности', 'в частности',
  'например', 'таким образом', 'следовательно', 'поэтому',
  'однако', 'но', 'а', 'или', 'либо', 'ни', 'не', 'то',
  'если', 'когда', 'пока', 'пока не', 'пока что',
  'где', 'куда', 'откуда', 'откуда', 'откуда',
  'зачем', 'почему', 'как', 'сколько',
  'да', 'нет', 'пожалуйста', 'спасибо', 'извините',
  'ваш', 'ваша', 'ваше', 'ваши', 'вашего', 'вашей', 'ваших',
  'мой', 'моя', 'мое', 'мои', 'моего', 'моей', 'моих',
  'наш', 'наша', 'наше', 'наши', 'нашего', 'нашей', 'наших',
  'их', 'его', 'её', 'им', 'ним', 'ней', 'нем',
  'этот', 'эта', 'это', 'эти', 'этого', 'этой', 'этих', 'этому', 'этим',
  'тот', 'та', 'те', 'того', 'той', 'тех', 'тому', 'тем',
  'кто', 'что', 'какой', 'какая', 'какое', 'какие', 'какого', 'какой', 'какую',
  'чей', 'чья', 'чьё', 'чьи', 'чьего', 'чьей', 'чьих',
  'сам', 'сама', 'само', 'сами', 'самого', 'самой', 'самих',
  'весь', 'вся', 'всё', 'все', 'всего', 'всей', 'всех', 'всем', 'всю',
  'каждый', 'каждая', 'каждое', 'каждого', 'каждой', 'каждых', 'каждому', 'каждым',
  'любой', 'любая', 'любое', 'любого', 'любой', 'любую', 'любых', 'любому', 'любым',
  'некоторый', 'некоторая', 'некоторое', 'некоторого', 'некоторой', 'некоторых',
  'несколько', 'много', 'мало', 'немного', 'чуть', 'немножко',
  'очень', 'весьма', 'крайне', 'чрезвычайно', 'исключительно',
  'вполне', 'довольно', 'достаточно', 'слишком', 'чересчур',
  'почти', 'едва', 'еле', 'еле-еле',
  'просто', 'лишь', 'только', 'лишь', 'всего', 'лишь',
  'уже', 'ещё', 'еще', 'пока', 'сейчас', 'теперь', 'потом', 'затем',
  'сначала', 'наконец', 'наконец-то', 'в конце концов',
  'вдруг', 'внезапно', 'неожиданно', 'случайно',
  'обязательно', 'конечно', 'разумеется', 'безусловно',
  'возможно', 'вероятно', 'пожалуй', 'кажется', 'похоже',
  'действительно', 'на самом деле', 'в действительности',
  'фактически', 'реально', 'практически', 'по сути',
  'по правде говоря', 'честно говоря', 'мягко говоря',
  'короче', 'одним словом', 'в общем', 'в общем-то',
  'кстати', 'между прочим', 'к слову',
  'кроме того', 'помимо этого', 'а также', 'и также',
  'в addition', 'moreover', 'furthermore', 'besides',
  'however', 'nevertheless', 'nonetheless', 'still',
  'therefore', 'consequently', 'thus', 'hence',
  'for example', 'for instance', 'such as', 'like',
  'in other words', 'that is', 'i.e.', 'e.g.',
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can',
  'had', 'her', 'was', 'one', 'our', 'out', 'has', 'have', 'with',
  'this', 'that', 'from', 'they', 'been', 'said', 'each', 'which',
  'their', 'will', 'other', 'about', 'many', 'then', 'them', 'these',
  'some', 'would', 'make', 'like', 'into', 'time', 'very', 'when',
  'come', 'could', 'more', 'than', 'also', 'back', 'after', 'use',
  'two', 'how', 'our', 'work', 'first', 'well', 'way', 'even', 'new',
  'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  'has', 'have', 'had', 'having', 'do', 'does', 'did', 'doing',
  'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'can', 'could',
  'a', 'an', 'the', 'this', 'that', 'these', 'those',
  'i', 'me', 'my', 'myself', 'we', 'our', 'ours', 'ourselves',
  'you', 'your', 'yours', 'yourself', 'yourselves',
  'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself',
  'it', 'its', 'itself', 'they', 'them', 'their', 'theirs', 'themselves',
  'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'having', 'do', 'does', 'did', 'doing',
  'a', 'an', 'the', 'and', 'but', 'if', 'or', 'because', 'as', 'until', 'while',
  'of', 'at', 'by', 'for', 'with', 'about', 'against', 'between', 'through',
  'during', 'before', 'after', 'above', 'below', 'to', 'from', 'up', 'down',
  'in', 'out', 'on', 'off', 'over', 'under', 'again', 'further', 'then', 'once',
  'here', 'there', 'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each',
  'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only',
  'own', 'same', 'so', 'than', 'too', 'very', 's', 't', 'can', 'will', 'just',
  'don', 'should', 'now',
]);

// ==================== DATE PATTERNS ====================
const DATE_PATTERNS = [
  /(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})/,
  /(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/,
  /(\d{4})年(\d{1,2})月(\d{1,2})日/,
  /(\d{1,2})\s+(янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек)\w*\s+(\d{4})/i,
  /(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+(\d{4})/i,
];

// ==================== DOCUMENT TYPE PATTERNS ====================
const DOC_TYPE_PATTERNS: [RegExp, string, number][] = [
  // Academic works (highest priority)
  [/курсов(?:ая|ой|ую)|coursework/i, 'Курсовая', 110],
  [/диплом(?:ная|ой|ную)|diplom|thesis/i, 'Дипломная', 110],
  [/реферат|essay/i, 'Реферат', 105],
  [/диссертация|dissertation/i, 'Диссертация', 110],
  [/(?:отчёт|отчет|report).*(?:практике|practice)|отчёт.*практи/i, 'Отчёт_по_практике', 108],
  [/лабораторн(?:ая|ой|ую)|lab.*work/i, 'Лабораторная', 105],
  [/контрольн(?:ая|ой|ую)|test.*work/i, 'Контрольная', 105],
  [/самостоятельн(?:ая|ой|ую)|homework/i, 'Самостоятельная', 100],
  [/эссе|essay/i, 'Эссе', 105],
  [/научн(?:ая|ой|ую).*(?:стат|paper)|научная.*статья/i, 'Научная_статья', 100],
  [/учебн(?:ая|ой|ую).*(?:план|programma)|учебная.*программа/i, 'Учебный_план', 100],
  [/методичк|methodolog|методическ/i, 'Методичка', 100],
  
  // Contracts and agreements
  [/договор|contract|соглашение|agreement/i, 'Договор', 95],
  [/дополнительное соглашение|addendum/i, 'Дополнение_к_договору', 90],
  [/аренда|rent|lease/i, 'Договор_аренды', 90],
  [/поставк|supply|доставк/i, 'Договор_поставки', 90],
  [/подряд|contractor/i, 'Договор_подряда', 90],
  
  // Financial documents
  [/счёт|счет|invoice|квитанция|receipt|оплат/i, 'Счёт', 85],
  [/расход|expense|трат/i, 'Расходы', 80],
  [/доход|income|прибыл|profit/i, 'Доходы', 80],
  [/бюджет|budget|финанс/i, 'Бюджет', 80],
  [/налог|tax|сбор/i, 'Налоги', 80],
  [/зарплат|salary|wage|оклад/i, 'Зарплата', 80],
  [/акт.*приёмк|acceptance.*act|приёмочный/i, 'Акт_приёмки', 85],
  [/накладн|waybill|товар/i, 'Накладная', 85],
  
  // Reports and summaries
  [/отчёт|отчет|report|summary/i, 'Отчёт', 75],
  [/анализ|analysis/i, 'Анализ', 70],
  [/исследование|research/i, 'Исследование', 70],
  
  // Applications and requests
  [/заявк[аеуой]|application|запрос|request/i, 'Заявка', 75],
  [/приказ|order|распоряжение/i, 'Приказ', 75],
  
  // Resumes and CVs
  [/резюме|resume|cv|биограф/i, 'Резюме', 75],
  
  // Presentations
  [/презентация|presentation|slides/i, 'Презентация', 75],
  
  // Protocols
  [/протокол|protocol|заседан/i, 'Протокол', 75],
  
  // Certificates
  [/справк[аеуой]|certificate|сертификат/i, 'Справка', 75],
  [/диплом|diploma/i, 'Диплом', 75],
  [/удостоверение|identification/i, 'Удостоверение', 75],
  
  // Instructions
  [/инструкция|instruction|руководство|manual|guide/i, 'Инструкция', 70],
  
  // Notes and memos
  [/заметк[аеуой]|note|memo|напоминан/i, 'Заметка', 65],
  
  // Lists and catalogs
  [/список|list|реестр|catalog/i, 'Список', 65],
  
  // Tables and data
  [/таблица|table|данные|data/i, 'Таблица', 65],
  
  // Plans and strategies
  [/план[аеуойы]|plan|стратегия|strategy/i, 'План', 70],
  
  // Reviews and feedback
  [/обзор|review|отзыв|feedback/i, 'Обзор', 65],
  
  // Templates and forms
  [/шаблон|template|форма|form/i, 'Шаблон', 65],
  
  // Tasks and projects
  [/задач[аеуойы]|task|проект|project/i, 'Задача', 65],
  
  // Meetings and conferences
  [/встреча|meeting|конференция|conference/i, 'Встреча', 65],
  
  // Specifications
  [/спецификация|specification|требования|requirements/i, 'Спецификация', 70],
  
  // Design
  [/дизайн|design|макет|mockup/i, 'Дизайн', 65],
  
  // Testing
  [/тест[аеуойы]|test|тестирование|testing/i, 'Тест', 65],
  
  // Bugs and issues
  [/баг|bug|ошибка|error|issue|проблема/i, 'Ошибка', 65],
  
  // Features and improvements
  [/функция|feature|улучшение|improvement/i, 'Функция', 65],
  
  // Changelogs and READMEs
  [/журнал изменений|changelog/i, 'Журнал_изменений', 60],
  [/описание|readme/i, 'Описание', 60],
  
  // Licenses
  [/лицензия|license/i, 'Лицензия', 60],
  
  // Code files
  [/import.*from|export.*default|function\s+\w+|class\s+\w+|const\s+\w+\s*=/i, 'Код', 50],
  [/def\s+\w+|class\s+\w+|from\s+\w+\s+import/i, 'Код', 50],
  [/<html|<div|<component|<template|<script/i, 'Код', 50],
  
  // Config files
  [/config|configuration|настройки|settings/i, 'Настройки', 55],
  [/package\.json|requirements\.txt|pyproject\.toml|Cargo\.toml/i, 'Конфигурация', 55],
  
  // Data files
  [/data|данные|database|база\s+данных/i, 'Данные', 50],
  [/json|xml|yaml|csv|toml/i, 'Данные', 50],
  
  // Documentation
  [/readme|описание|документац|manual|руководство/i, 'Документация', 60],
  [/changelog|журнал\s+изменений|история/i, 'Журнал_изменений', 55],
  [/license|лицензия|COPYING/i, 'Лицензия', 55],
  
  // Media metadata
  [/EXIF|metadata|метаданные/i, 'Метаданные', 45],
  [/resolution|разрешение|width.*height/i, 'Изображение', 45],
  [/duration|длительность|bitrate|битрейт/i, 'Медиа', 45],
  
  // Common patterns
  [/draft|черновик|вариант|version/i, 'Черновик', 45],
  [/final|финал|итоговый|последний/i, 'Финал', 45],
  [/temp|временный|temporary|test/i, 'Временный', 40],
  [/backup|резервн|копия|copy/i, 'Бэкап', 40],
];

// ==================== TOPIC EXTRACTION ====================
function extractTopicWords(content: string, stopWords: Set<string>, maxWords: number = 3): string[] {
  // Take first 3000 chars for analysis (title/first paragraphs are most relevant)
  const sample = content.slice(0, 3000);

  const words = sample
    .replace(/[^\p{L}\p{N}\s]+/gu, '')
    .split(/\s+/)
    .filter((w) => {
      const lower = w.toLowerCase();
      // Filter: length 2-20, not stop word, not pure numbers, not single letters
      return w.length >= 2 && w.length <= 20 && !stopWords.has(lower) && !/^\d+$/.test(w) && w.length > 1;
    });

  // Count word frequency with title boost
  const freq = new Map<string, number>();
  const titleArea = sample.slice(0, 1000).toLowerCase();
  const firstParagraph = sample.slice(0, 2000).toLowerCase();

  for (const w of words) {
    const lower = w.toLowerCase();
    const baseCount = 1;
    // Strong boost for words in title (first 1000 chars)
    const titleBoost = titleArea.includes(lower) ? 8 : 0;
    // Medium boost for words in first paragraph
    const paraBoost = firstParagraph.includes(lower) ? 3 : 0;
    // Boost for capitalized words (likely important)
    const capBoost = w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase() ? 3 : 0;
    // Boost for words appearing multiple times
    const countInText = (lower.match(new RegExp(lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length;
    const freqBoost = countInText >= 5 ? 5 : countInText >= 3 ? 3 : countInText >= 2 ? 1 : 0;
    // Boost for longer words (more specific)
    const lengthBoost = lower.length >= 6 ? 2 : lower.length >= 4 ? 1 : 0;
    freq.set(lower, (freq.get(lower) || 0) + baseCount + titleBoost + paraBoost + capBoost + freqBoost + lengthBoost);
  }

  // Sort by frequency and return top words
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxWords)
    .map(([word]) => word);
}

// ==================== EXTRACT MEANINGFUL SENTENCE ====================
function extractMeaningfulSentence(content: string): string {
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  
  // Skip lines that look like headers, metadata, or noise
  const skipPatterns = [
    /^(страница|page|стараница|титул|title|header|footer)/i,
    /^(создан|создатель|автор|author|дата|date|время|time)/i,
    /^(версия|version|номер|number|№|#)/i,
    /^(год|год|году|year)/i,
    /^(мес|month|день|day)/i,
    /^\d+$/i,
    /^[^\p{L}]+$/u,
    /^(https?|ftp|file|www\.|C:\\|\/|<?xml|<!DOCTYPE)/i,
    /^[\s=*\-#]+$/,
  ];

  for (const line of lines.slice(0, 20)) {
    if (line.length < 5 || line.length > 80) continue;
    if (skipPatterns.some((p) => p.test(line))) continue;
    
    // Check if line contains meaningful content
    const words = line.split(/\s+/).filter((w) => w.length > 2);
    if (words.length >= 3) {
      return line;
    }
  }
  
  return '';
}

// ==================== MAIN RENAME FUNCTION ====================
export function generateSmartName(
  content: string,
  ext: string,
  currentName: string,
  options: {
    addDate?: boolean;
    addType?: boolean;
    maxWords?: number;
  } = {}
): string {
  const {
    addDate = false,
    addType = true,
    maxWords = 3,
  } = options;

  const trimmed = content.trim();
  if (!trimmed) return '';

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const fullText = trimmed.toLowerCase();

  // 1. Detect document type
  let detectedType = '';
  let typeScore = 0;
  for (const [pattern, type, score] of DOC_TYPE_PATTERNS) {
    if (pattern.test(fullText)) {
      detectedType = type;
      typeScore = score;
      break;
    }
  }

  // 2. Extract topic words (excluding type words)
  const stopWords = STOP_WORDS_RU;
  const topicWords = extractTopicWords(trimmed, stopWords, maxWords);
  
  // Filter out type words from topic words
  const filteredTopicWords = topicWords.filter((w) => {
    if (!detectedType) return true;
    return !detectedType.toLowerCase().includes(w.toLowerCase());
  });

  // 3. Extract date (only if explicitly requested)
  let dateStr = '';
  if (addDate) {
    for (const pat of DATE_PATTERNS) {
      const m = trimmed.match(pat);
      if (m) {
        dateStr = m[0].replace(/[.\-/]/g, '-').slice(0, 10);
        break;
      }
    }
  }

  // 4. Build the name
  let result = '';

  if (detectedType && addType) {
    result = detectedType;
    if (filteredTopicWords.length > 0) {
      result += '_' + filteredTopicWords
        .slice(0, 2)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join('_');
    }
  } else if (filteredTopicWords.length > 0) {
    result = filteredTopicWords
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join('_');
  }

  // Add date if requested and not already present
  if (dateStr && !result.includes(dateStr)) {
    result += '_' + dateStr;
  }

  // Fallback: meaningful sentence
  if (!result || result.length < 3) {
    const sentence = extractMeaningfulSentence(trimmed);
    if (sentence) {
      result = sentence;
    }
  }

  // Last resort: first N words from content
  if (!result || result.length < 3) {
    const fallbackWords = trimmed
      .replace(/[^\p{L}\p{N}\s]+/gu, '')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopWords.has(w.toLowerCase()))
      .slice(0, maxWords);
    
    if (fallbackWords.length > 0) {
      result = fallbackWords
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join('_');
    }
  }

  // If still empty, use original name
  if (!result || result.length < 3) {
    result = path.basename(currentName, ext);
  }

  return sanitizeFileName(result) || '';
}

// ==================== RENAME MODES ====================
export function renameByDate(
  currentName: string,
  ext: string,
  modifiedMs: number,
  options: { format?: 'date' | 'datetime' | 'timestamp' } = {}
): string {
  const { format = 'date' } = options;
  const base = path.basename(currentName, ext);
  const date = new Date(modifiedMs);
  
  let dateStr: string;
  switch (format) {
    case 'datetime':
      dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}_${String(date.getHours()).padStart(2, '0')}-${String(date.getMinutes()).padStart(2, '0')}`;
      break;
    case 'timestamp':
      dateStr = String(Math.floor(modifiedMs / 1000));
      break;
    default:
      dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  
  // Don't add date if already present
  if (base.includes(dateStr) || /\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(base)) {
    return base;
  }
  
  return `${base}_${dateStr}`;
}

export function renameByType(
  currentName: string,
  ext: string,
  options: { prefix?: boolean; suffix?: boolean } = {}
): string {
  const { prefix = true, suffix = false } = options;
  const base = path.basename(currentName, ext);
  
  const typeMap: Record<string, string> = {
    // Images
    '.jpg': 'Фото', '.jpeg': 'Фото', '.png': 'Фото', '.gif': 'Фото',
    '.webp': 'Фото', '.bmp': 'Фото', '.svg': 'Вектор', '.ico': 'Иконка',
    // Documents
    '.pdf': 'Документ', '.doc': 'Документ', '.docx': 'Документ',
    '.odt': 'Документ', '.rtf': 'Документ', '.epub': 'Книга',
    // Text
    '.txt': 'Текст', '.md': 'Текст', '.csv': 'Таблица',
    // Audio
    '.mp3': 'Аудио', '.wav': 'Аудио', '.flac': 'Аудио',
    '.ogg': 'Аудио', '.m4a': 'Аудио', '.aac': 'Аудио',
    // Video
    '.mp4': 'Видео', '.avi': 'Видео', '.mkv': 'Видео',
    '.mov': 'Видео', '.webm': 'Видео', '.wmv': 'Видео',
    // Archives
    '.zip': 'Архив', '.rar': 'Архив', '.7z': 'Архив',
    '.tar': 'Архив', '.gz': 'Архив', '.bz2': 'Архив',
    // Code
    '.js': 'Код', '.ts': 'Код', '.py': 'Код', '.java': 'Код',
    '.cpp': 'Код', '.c': 'Код', '.h': 'Код', '.cs': 'Код',
    '.html': 'Код', '.css': 'Код', '.json': 'Данные',
    '.yaml': 'Данные', '.yml': 'Данные', '.xml': 'Данные',
    // Spreadsheets
    '.xls': 'Таблица', '.xlsx': 'Таблица',
    // Presentations
    '.ppt': 'Презентация', '.pptx': 'Презентация',
    // Executables
    '.exe': 'Программа', '.msi': 'Установщик',
  };
  
  const type = typeMap[ext.toLowerCase()] || 'Файл';
  
  // Don't add type if already present
  if (base.toLowerCase().startsWith(type.toLowerCase())) {
    return base;
  }
  
  if (prefix) {
    return `${type}_${base}`;
  }
  if (suffix) {
    return `${base}_${type}`;
  }
  return `${type}_${base}`;
}

export function renameNumbered(
  currentName: string,
  ext: string,
  index: number,
  options: { start?: number; pad?: number } = {}
): string {
  const { start = 1, pad = 3 } = options;
  const base = path.basename(currentName, ext);
  return `${base}_${String(index + start).padStart(pad, '0')}`;
}

// ==================== SANITIZE ====================
function sanitizeFileName(name: string): string {
  return name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 80) || 'file';
}

// ==================== NAME CONFLICT RESOLUTION ====================
// Automatically resolve name collisions by adding (1), (2), etc.
export function resolveNameConflict(
  desiredName: string,
  ext: string,
  existingNames: Set<string>
): string {
  const base = desiredName;
  if (!existingNames.has((base + ext).toLowerCase())) {
    return base;
  }
  // Try adding (1), (2), ... (99)
  for (let i = 1; i <= 99; i++) {
    const candidate = `${base}(${i})`;
    if (!existingNames.has((candidate + ext).toLowerCase())) {
      return candidate;
    }
  }
  // Last resort: add timestamp
  const ts = Date.now().toString(36);
  return `${base}_${ts}`;
}

// ==================== BATCH RENAME WITH CONFLICT RESOLUTION ====================
export function resolveBatchConflicts(
  suggestions: Array<{ oldPath: string; newName: string; ext: string }>
): Array<{ oldPath: string; newName: string; ext: string; conflict: boolean }> {
  const usedNames = new Set<string>();
  const result: Array<{ oldPath: string; newName: string; ext: string; conflict: boolean }> = [];

  for (const s of suggestions) {
    const key = (s.newName + s.ext).toLowerCase();
    if (usedNames.has(key)) {
      // Conflict — resolve it
      const resolved = resolveNameConflict(s.newName, s.ext, usedNames);
      result.push({ ...s, newName: resolved, conflict: true });
      usedNames.add((resolved + s.ext).toLowerCase());
    } else {
      result.push({ ...s, conflict: false });
      usedNames.add(key);
    }
  }

  return result;
}

// ==================== REGISTER/TRANSLITERATION MODES ====================
export function renameToUpper(currentName: string, ext: string): string {
  const base = path.basename(currentName, ext);
  return base.toUpperCase();
}

export function renameToLower(currentName: string, ext: string): string {
  const base = path.basename(currentName, ext);
  return base.toLowerCase();
}

export function renameToTitle(currentName: string, ext: string): string {
  const base = path.basename(currentName, ext);
  return base.replace(/\b\w/g, (c) => c.toUpperCase());
}

// ==================== OCR-BASED RENAME ====================
export async function generateNameFromOcr(
  filePath: string,
  ext: string,
  currentName: string,
  options: { langs?: string[]; addType?: boolean } = {}
): Promise<string> {
  const { langs = ['rus', 'eng'], addType = true } = options;

  if (!isOcrCandidate(filePath)) {
    return path.basename(currentName, ext);
  }

  try {
    const ocrText = await ocrImage(filePath, langs);
    if (!ocrText || ocrText.trim().length < 5) {
      return path.basename(currentName, ext);
    }
    return generateSmartName(ocrText, ext, currentName, { addType });
  } catch (err) {
    console.error('[OCR] Failed to generate name:', err);
    return path.basename(currentName, ext);
  }
}

// ==================== EXPORTS ====================
export const RENAME_MODES = {
  smart: 'Умное (по содержимому)',
  template: 'Шаблон',
  date: 'По дате',
  datetime: 'По дате и времени',
  upper: 'UPPER CASE',
  lower: 'lower case',
  title: 'Title Case',
  ocr: 'OCR (изображение)',
  vision: 'По содержанию (фото/видео)',
  translate: 'Перевод имени на мой язык',
} as const;

export type RenameMode = keyof typeof RENAME_MODES;

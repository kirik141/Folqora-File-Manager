const STOP_WORDS_RU = new Set(['и', 'в', 'на', 'не', 'с', 'по', 'для', 'от', 'до', 'из', 'за', 'что', 'как', 'это', 'его', 'её', 'их', 'при', 'об', 'после', 'перед', 'между', 'через']);
const STOP_WORDS_EN = new Set(['the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one', 'our', 'out', 'has', 'have', 'with', 'this', 'that', 'from', 'they', 'been', 'said', 'each', 'which']);
const STOP_WORDS_DE = new Set(['der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'den', 'dem', 'des', 'nicht', 'sich', 'auch', 'auf', 'aus', 'bei', 'nach', 'zum', 'zur', 'von', 'mit']);
const STOP_WORDS_ZH = new Set(['的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这']);

const COMMON_TYPOS_RU: Record<string, string> = {
  'расход': 'расходы', 'расходы': 'расход',
  'декабр': 'декабрь', 'январ': 'январь', 'феврал': 'февраль',
  'договор': 'договор', 'документ': 'документ',
  'отчет': 'отчёт', 'счет': 'счёт',
  'презентация': 'презентация', 'протокол': 'протокол',
  'заявка': 'заявка', 'справка': 'справка',
};

const COMMON_TYPOS_EN: Record<string, string> = {
  'recieve': 'receive', 'seperate': 'separate', 'occured': 'occurred',
  'definately': 'definitely', 'accomodate': 'accommodate',
  'wierd': 'weird', 'untill': 'until', 'acheive': 'achieve',
  'occurence': 'occurrence', 'independant': 'independent',
};

const KEYBOARD_NEIGHBORS_RU: Record<string, string[]> = {
  'ф': ['а', 'г'], 'а': ['ф', 'о', 'с'], 'с': ['а', 'в', 'ы', 'ь'], 'в': ['с', 'д', 'м'],
  'д': ['в', 'е', 'л'], 'е': ['д', 'н', 'г'], 'н': ['е', 'о', 'ь'], 'о': ['н', 'п', 'р'],
  'п': ['о', 'р'], 'р': ['п', 'о', 'л'], 'л': ['р', 'д', 'о'], 'я': ['ч', 'з'],
  'ч': ['я', 'з', 'с'], 'з': ['ч', 'с', 'э'], 'э': ['з', 'ъ'], 'ъ': ['э'],
  'й': ['у', 'к'], 'у': ['й', 'к', 'е'], 'к': ['у', 'е', 'л'],
  'г': ['ф', 'е'], 'ь': ['н', 'с'], 'ы': ['с', 'ь'],
};

const KEYBOARD_NEIGHBORS_EN: Record<string, string[]> = {
  'q': ['w', 'a'], 'w': ['q', 'e', 's'], 'e': ['w', 'r', 'd'], 'r': ['e', 't', 'f'],
  't': ['r', 'y', 'g'], 'y': ['t', 'u', 'h'], 'u': ['y', 'i', 'j'], 'i': ['u', 'o', 'k'],
  'o': ['i', 'p', 'l'], 'p': ['o'], 'a': ['q', 's', 'z'], 's': ['a', 'w', 'd', 'x', 'z'],
  'd': ['s', 'e', 'f', 'c', 'x'], 'f': ['d', 'r', 'g', 'v', 'c'],
  'g': ['f', 't', 'h', 'b', 'v'], 'h': ['g', 'y', 'j', 'n', 'b'],
  'j': ['h', 'u', 'k', 'm', 'n'], 'k': ['j', 'i', 'l', 'm'],
  'l': ['k', 'o', 'p'], 'z': ['a', 's', 'x'], 'x': ['z', 's', 'd', 'c'],
  'c': ['x', 'd', 'f', 'v'], 'v': ['c', 'f', 'g', 'b'], 'b': ['v', 'g', 'h', 'n'],
  'n': ['b', 'h', 'j', 'm'], 'm': ['n', 'j', 'k'],
};

export function getStopWords(lang: string): Set<string> {
  switch (lang) {
    case 'ru': return STOP_WORDS_RU;
    case 'en': return STOP_WORDS_EN;
    case 'de': return STOP_WORDS_DE;
    case 'zh': return STOP_WORDS_ZH;
    default: return STOP_WORDS_EN;
  }
}

export function getCommonTypos(lang: string): Record<string, string> {
  switch (lang) {
    case 'ru': return COMMON_TYPOS_RU;
    case 'en': return COMMON_TYPOS_EN;
    default: return {};
  }
}

export function getKeyboardNeighbors(lang: string): Record<string, string[]> {
  switch (lang) {
    case 'ru': return KEYBOARD_NEIGHBORS_RU;
    case 'en': return KEYBOARD_NEIGHBORS_EN;
    default: return {};
  }
}

export function detectLanguage(text: string): string {
  if (/[а-яё]/i.test(text)) return 'ru';
  if (/[äöüß]/i.test(text)) return 'de';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  if (/[а-яё]/i.test(text)) return 'ru';
  return 'en';
}

// Tokenizer, Stemmer (Porter EN + Snowball RU), BM25 scoring

// ==================== TOKENIZER ====================
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length > 1);
}

// ==================== STOP WORDS ====================
const STOP_WORDS_RU = new Set([
  'и', 'в', 'во', 'не', 'что', 'он', 'на', 'я', 'с', 'со', 'как', 'а', 'то',
  'все', 'она', 'так', 'его', 'но', 'да', 'ты', 'к', 'у', 'же', 'вы', 'за',
  'бы', 'по', 'только', 'её', 'мне', 'было', 'вот', 'от', 'меня', 'ещё',
  'нет', 'о', 'из', 'ему', 'теперь', 'когда', 'даже', 'ну', 'ли', 'если',
  'уже', 'или', 'ни', 'быть', 'был', 'него', 'до', 'вас', 'нибудь',
  'опять', 'уж', 'вам', 'ведь', 'там', 'потом', 'себя', 'ничего', 'ей',
  'может', 'они', 'тут', 'где', 'есть', 'надо', 'ней', 'для', 'мы', 'тебя',
  'их', 'чем', 'была', 'сам', 'чтоб', 'без', 'будто', 'чего', 'раз',
  'тоже', 'себе', 'под', 'будет', 'ж', 'тогда', 'кто', 'этот', 'того',
  'потому', 'этого', 'какой', 'совсем', 'ним', 'здесь', 'этом', 'один',
  'почти', 'мой', 'тем', 'чтобы', 'нее', 'сейчас', 'были', 'куда',
  'зачем', 'всех', 'никогда', 'можно', 'при', 'наконец', 'два', 'об',
  'другой', 'хоть', 'после', 'над', 'больше', 'тот', 'через', 'эти',
  'нас', 'про', 'всего', 'них', 'какая', 'много', 'разве', 'три',
  'эту', 'моя', 'впрочем', 'хорошо', 'свою', 'этой', 'перед',
  'иногда', 'лучше', 'чуть', 'том', 'нельзя', 'такой', 'им',
  'более', 'всегда', 'уже', 'конечно', 'всю', 'между', 'это',
]);

const STOP_WORDS_EN = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'am', 'are', 'was', 'were', 'be',
  'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
  'would', 'could', 'should', 'may', 'might', 'shall', 'can', 'need',
  'it', 'its', 'he', 'she', 'they', 'them', 'this', 'that', 'these',
  'those', 'not', 'no', 'so', 'if', 'then', 'than', 'too', 'very',
  'just', 'about', 'up', 'out', 'into', 'over', 'after', 'before',
  'between', 'under', 'again', 'there', 'here', 'when', 'where',
  'why', 'how', 'all', 'each', 'every', 'both', 'few', 'more',
  'most', 'other', 'some', 'such', 'only', 'own', 'same',
]);

const ALL_STOP_WORDS = new Set([...STOP_WORDS_RU, ...STOP_WORDS_EN]);

export function isStopWord(word: string): boolean {
  return ALL_STOP_WORDS.has(word.toLowerCase());
}

export function filterStopWords(words: string[]): string[] {
  return words.filter(w => !isStopWord(w));
}

// ==================== STEMMER (Porter-like for EN, Snowball-like for RU) ====================
// LRU cache with max 10000 entries to prevent memory leak
const MAX_CACHE_SIZE = 10000;
const stemCache = new Map<string, string>();

function cacheGet(key: string): string | undefined {
  const val = stemCache.get(key);
  if (val !== undefined) {
    // Move to end (most recently used)
    stemCache.delete(key);
    stemCache.set(key, val);
  }
  return val;
}

function cacheSet(key: string, value: string): void {
  if (stemCache.has(key)) {
    stemCache.delete(key);
  } else if (stemCache.size >= MAX_CACHE_SIZE) {
    // Delete oldest (first) entry
    const firstKey = stemCache.keys().next().value;
    if (firstKey !== undefined) stemCache.delete(firstKey);
  }
  stemCache.set(key, value);
}

// Porter stemmer steps for English
const EN_STEP1_SUFFIXES: [RegExp, string, number][] = [
  [/ational$/, 'ate', 0], [/tional$/, 'tion', 0], [/enci$/, 'ence', 0], [/anci$/, 'ance', 0],
  [/izer$/, 'ize', 0], [/abli$/, 'able', 0], [/alli$/, 'al', 0], [/entli$/, 'ent', 0],
  [/eli$/, 'e', 0], [/ousli$/, 'ous', 0], [/ization$/, 'ize', 0], [/ation$/, 'ate', 0],
  [/ator$/, 'ate', 0], [/alism$/, 'al', 0], [/iveness$/, 'ive', 0], [/fulness$/, 'ful', 0],
  [/ousness$/, 'ous', 0], [/aliti$/, 'al', 0], [/iviti$/, 'ive', 0], [/biliti$/, 'ble', 0],
  [/logi$/, 'log', 0],
];

const EN_STEP2_SUFFIXES: [RegExp, string][] = [
  [/ational$/, 'ate'], [/tional$/, 'tion'], [/enci$/, 'ence'], [/anci$/, 'ance'],
  [/izer$/, 'ize'], [/abli$/, 'able'], [/alli$/, 'al'], [/entli$/, 'ent'],
  [/eli$/, 'e'], [/ousli$/, 'ous'], [/ization$/, 'ize'], [/ation$/, 'ate'],
  [/ator$/, 'ate'], [/alism$/, 'al'], [/iveness$/, 'ive'], [/fulness$/, 'ful'],
  [/ousness$/, 'ous'], [/aliti$/, 'al'], [/iviti$/, 'ive'], [/biliti$/, 'ble'],
];

const EN_VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y']);

function hasVowel(word: string): boolean {
  for (const ch of word) { if (EN_VOWELS.has(ch)) return true; }
  return false;
}

function countVC(word: string): number {
  let vc = 0;
  let prevVowel = false;
  for (const ch of word) {
    const isVowel = EN_VOWELS.has(ch);
    if (isVowel && !prevVowel) vc++;
    prevVowel = isVowel;
  }
  return vc;
}

function endsDoubleConsonant(word: string): boolean {
  if (word.length < 2) return false;
  const last = word[word.length - 1];
  const prev = word[word.length - 2];
  return last === prev && !EN_VOWELS.has(last);
}

function stemEnglish(word: string): string {
  if (word.length <= 2) return word;

  // Step 1a
  if (word.endsWith('sses')) word = word.slice(0, -2);
  else if (word.endsWith('ies')) word = word.slice(0, -2);
  else if (word.endsWith('ss')) { /* keep */ }
  else if (word.endsWith('s') && !word.endsWith('ss')) word = word.slice(0, -1);

  // Step 1b
  let step1b = false;
  if (word.endsWith('eed')) {
    if (countVC(word.slice(0, -3)) > 0) word = word.slice(0, -2);
  } else if (word.endsWith('ed')) {
    const stem = word.slice(0, -2);
    if (hasVowel(stem)) { word = stem; step1b = true; }
  } else if (word.endsWith('ing')) {
    const stem = word.slice(0, -3);
    if (hasVowel(stem)) { word = stem; step1b = true; }
  }
  if (step1b) {
    if (word.endsWith('at') || word.endsWith('bl') || word.endsWith('iz')) word += 'e';
    else if (endsDoubleConsonant(word) && !['l', 's', 'z'].includes(word[word.length - 1])) word = word.slice(0, -1);
    else if (countVC(word) === 1 && word.endsWith('y')) word = word.slice(0, -1) + 'i';
  }

  // Step 1c
  if (word.endsWith('y') && hasVowel(word.slice(0, -1))) word = word.slice(0, -1) + 'i';

  // Step 2
  for (const [suffix, replacement] of EN_STEP2_SUFFIXES) {
    if (suffix.test(word)) {
      const matchedLen = word.match(suffix)![0].length;
      const stem = word.slice(0, -matchedLen);
      if (hasVowel(stem)) { word = stem + replacement; break; }
    }
  }

  // Step 3
  const step3Suffixes: [RegExp, string][] = [
    [/ational$/, 'ate'], [/tional$/, 'tion'], [/enci$/, 'ence'], [/anci$/, 'ance'],
    [/izer$/, 'ize'], [/alli$/, 'al'], [/entli$/, 'ent'], [/eli$/, 'e'],
    [/ousli$/, 'ous'], [/ization$/, 'ize'], [/ation$/, 'ate'], [/ator$/, 'ate'],
    [/alism$/, 'al'], [/iveness$/, 'ive'], [/fulness$/, 'ful'], [/ousness$/, 'ous'],
    [/aliti$/, 'al'], [/iviti$/, 'ive'], [/biliti$/, 'ble'],
  ];
  for (const [suffix, replacement] of step3Suffixes) {
    if (suffix.test(word)) {
      const matchedLen = word.match(suffix)![0].length;
      const stem = word.slice(0, -matchedLen);
      if (hasVowel(stem)) { word = stem + replacement; break; }
    }
  }

  // Step 4
  const step4Suffixes = ['al', 'ance', 'ence', 'er', 'ic', 'able', 'ible', 'ant', 'ement', 'ment', 'ent', 'ion', 'ou', 'ism', 'ate', 'iti', 'ous', 'ive', 'ize'];
  for (const suffix of step4Suffixes) {
    if (word.endsWith(suffix)) {
      const stem = word.slice(0, -suffix.length);
      if (countVC(stem) > 1) { word = stem; break; }
      if (suffix === 'ion' && stem.length > 0 && (stem[stem.length - 1] === 's' || stem[stem.length - 1] === 't')) {
        word = stem; break;
      }
    }
  }

  // Step 5a
  if (word.endsWith('e')) {
    const stem = word.slice(0, -1);
    if (countVC(stem) > 1) word = stem;
    else if (countVC(stem) === 1 && !endsDoubleConsonant(stem)) word = stem;
  }

  // Step 5b
  if (word.endsWith('ll') && countVC(word.slice(0, -2)) > 1) word = word.slice(0, -1);

  return word;
}

// Snowball-like stemmer for Russian
const RU_STEM_SUFFIXES = [
  'ейшие', 'ейшими', 'ейший', 'ейшая', 'ейшее', 'ейшие',
  'ейше', 'ющими', 'ющими', 'ющими', 'ющими',
  ['ениями', 'ение'], ['ениями', 'ение'], ['ениях', 'ение'], ['ения', 'ение'],
  ['ями', 'я'], ['ами', 'а'], ['иях', 'ие'], ['ях', 'я'],
  ['ов', ''], ['ев', ''], ['ий', ''], ['ый', ''], ['ой', ''],
  ['ая', ''], ['ое', ''], ['ые', ''], ['ие', ''], ['ью', 'я'],
  ['ам', 'а'], ['ом', 'о'], ['ем', 'е'], ['ах', 'а'],
  ['ию', 'й'], ['ь', ''],
];

function stemRussian(word: string): string {
  if (word.length <= 3) return word;

  for (const suffix of RU_STEM_SUFFIXES) {
    if (Array.isArray(suffix)) {
      if (word.endsWith(suffix[0]) && word.length > suffix[0].length + 2) {
        return word.slice(0, -suffix[0].length) + suffix[1];
      }
    } else {
      if (word.endsWith(suffix) && word.length > suffix.length + 2) {
        return word.slice(0, -suffix.length);
      }
    }
  }
  return word;
}

export function stemToken(token: string): string {
  const cached = cacheGet(token);
  if (cached !== undefined) return cached;

  const word = token.toLowerCase();
  const result = /[а-яё]/i.test(word) ? stemRussian(word) : stemEnglish(word);
  cacheSet(token, result);
  return result;
}

export function stemTokens(tokens: string[]): string[] {
  return tokens.map(stemToken);
}

// ==================== BM25 SCORING ====================
export function buildBM25Scores(
  documents: { id: string; text: string; name: string }[],
  query: string,
  k1 = 1.5,
  b = 0.75
): Map<string, number> {
  const scores = new Map<string, number>();
  if (documents.length === 0) return scores;

  const queryTokens = stemTokens(tokenize(query));
  if (queryTokens.length === 0) return scores;

  // Build document frequencies
  const df = new Map<string, number>();
  const docTokensList: string[][] = [];
  const docLengths: number[] = [];

  for (const doc of documents) {
    const tokens = stemTokens(tokenize(doc.text));
    docTokensList.push(tokens);
    docLengths.push(tokens.length);
    const unique = new Set(tokens);
    for (const token of unique) {
      df.set(token, (df.get(token) || 0) + 1);
    }
  }

  const N = documents.length;
  const avgdl = docLengths.reduce((s, l) => s + l, 0) / N || 1;

  // Calculate BM25 scores
  for (let i = 0; i < documents.length; i++) {
    const tokens = docLengths[i];
    const tf = new Map<string, number>();
    for (const t of docTokensList[i]) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }

    let score = 0;
    for (const term of queryTokens) {
      const termFreq = tf.get(term) || 0;
      if (termFreq === 0) continue;

      const docFreq = df.get(term) || 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const tfNorm = (termFreq * (k1 + 1)) / (termFreq + k1 * (1 - b + b * docLengths[i] / avgdl));
      score += idf * tfNorm;
    }

    if (score > 0) {
      scores.set(documents[i].id, score);
    }
  }
  return scores;
}

// BM25 scoring with pre-tokenized documents — avoids re-tokenizing on every query
export function buildBM25ScoresFromTokens(
  documents: { id: string; tokens: string[] }[],
  query: string,
  k1 = 1.5,
  b = 0.75
): Map<string, number> {
  const scores = new Map<string, number>();
  if (documents.length === 0) return scores;

  const queryTokens = stemTokens(tokenize(query));
  if (queryTokens.length === 0) return scores;

  const df = new Map<string, number>();
  const docLengths: number[] = [];

  for (const doc of documents) {
    docLengths.push(doc.tokens.length);
    const unique = new Set(doc.tokens);
    for (const token of unique) {
      df.set(token, (df.get(token) || 0) + 1);
    }
  }

  const N = documents.length;
  const avgdl = docLengths.reduce((s, l) => s + l, 0) / N || 1;

  for (let i = 0; i < documents.length; i++) {
    const tf = new Map<string, number>();
    for (const t of documents[i].tokens) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }

    let score = 0;
    for (const term of queryTokens) {
      const termFreq = tf.get(term) || 0;
      if (termFreq === 0) continue;
      const docFreq = df.get(term) || 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const tfNorm = (termFreq * (k1 + 1)) / (termFreq + k1 * (1 - b + b * docLengths[i] / avgdl));
      score += idf * tfNorm;
    }

    if (score > 0) {
      scores.set(documents[i].id, score);
    }
  }
  return scores;
}



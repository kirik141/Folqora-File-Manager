// Fuzzy search utilities for typo correction

// Common search typos for Russian — one-way corrections only
const COMMON_TYPOS: Record<string, string> = {
  'расходы': 'расход',
  'декабр': 'декабрь', 'январ': 'январь', 'феврал': 'февраль',
  'апрел': 'апрель', 'сентябр': 'сентябрь', 'октябр': 'октябрь', 'ноябр': 'ноябрь',
  'отчет': 'отчёт', 'счет': 'счёт',
  'презентация': 'презентация', 'протокол': 'протокол',
  'договор': 'договор', 'документ': 'документ',
  'заявка': 'заявка', 'справка': 'справка',
  'совещание': 'совещание',
};

// Check if word is just a doubled last character (e.g. "расходыы")
function isDoubledEnding(word: string): string | null {
  if (word.length < 4) return null;
  const last = word[word.length - 1];
  const secondLast = word[word.length - 2];
  if (last === secondLast && /[а-яёa-z]/i.test(last)) {
    return word.slice(0, -1);
  }
  return null;
}

export function suggestCorrection(query: string): string | null {
  const lower = query.toLowerCase().trim();
  if (!lower) return null;

  // 1. Check doubled ending (расходыы → расходы)
  const doubled = isDoubledEnding(lower);
  if (doubled) return doubled;

  // 2. Check common typos (one-way)
  for (const [typo, correct] of Object.entries(COMMON_TYPOS)) {
    if (typo !== correct && lower.includes(typo)) {
      return lower.replace(typo, correct);
    }
  }

  return null;
}

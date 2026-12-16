import type { Lang } from '../i18n';

const SIZE_UNITS_RU = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];
const SIZE_UNITS_EN = ['B', 'KB', 'MB', 'GB', 'TB'];

export function formatSize(bytes: number, lang?: Lang, isDirectory?: boolean): string {
  // For directories with unknown size, show "—" (not icon)
  if (isDirectory && bytes === 0) return '—';
  if (bytes === 0) return '—';
  const units = lang === 'en' ? SIZE_UNITS_EN : SIZE_UNITS_RU;
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
  return `${size.toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

const LOCALE_MAP: Record<Lang, string> = {
  ru: 'ru-RU', en: 'en-US', zh: 'zh-CN', es: 'es-ES',
  ja: 'ja-JP', de: 'de-DE', fr: 'fr-FR', ar: 'ar-SA',
  pt: 'pt-BR', it: 'it-IT', ko: 'ko-KR', pl: 'pl-PL',
  tr: 'tr-TR', nl: 'nl-NL', sv: 'sv-SE', uk: 'uk-UA',
};

// Формат даты создаём один раз на язык: повторное создание тормозит на больших папках.
const DATE_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function getDateFormatter(locale: string): Intl.DateTimeFormat {
  let formatter = DATE_FORMATTERS.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
    DATE_FORMATTERS.set(locale, formatter);
  }
  return formatter;
}

export function formatDate(ts: number, lang?: Lang): string {
  if (!ts || ts === 0) return '—';
  try {
    const date = new Date(ts);
    if (isNaN(date.getTime())) return '—';
    const locale = lang ? LOCALE_MAP[lang] || 'ru-RU' : 'ru-RU';
    return getDateFormatter(locale).format(date);
  } catch {
    return '—';
  }
}

const FILE_ICON_MAP: Record<string, string> = {
  '.jpg': '🖼️', '.jpeg': '🖼️', '.png': '🖼️', '.gif': '🖼️', '.webp': '🖼️', '.bmp': '🖼️', '.svg': '🖼️',
  '.ico': '🖼️', '.tiff': '🖼️', '.tif': '🖼️', '.raw': '🖼️', '.cr2': '🖼️', '.nef': '🖼️', '.arw': '🖼️', '.dng': '🖼️',
  '.pdf': '📕', '.doc': '📘', '.docx': '📘', '.odt': '📘', '.rtf': '📝', '.epub': '📘',
  '.xls': '📗', '.xlsx': '📗', '.csv': '📗',
  '.ppt': '📙', '.pptx': '📙',
  '.txt': '📝', '.md': '📝', '.log': '📝',
  '.mp3': '🎵', '.wav': '🎵', '.flac': '🎵', '.ogg': '🎵', '.m4a': '🎵', '.aac': '🎵', '.wma': '🎵',
  '.mp4': '🎬', '.avi': '🎬', '.mkv': '🎬', '.mov': '🎬', '.webm': '🎬', '.wmv': '🎬', '.flv': '🎬',
  '.zip': '📦', '.rar': '📦', '.7z': '📦', '.tar': '📦', '.gz': '📦',
  '.js': '📜', '.ts': '📜', '.jsx': '📜', '.tsx': '📜', '.py': '📜', '.java': '📜',
  '.c': '📜', '.cpp': '📜', '.h': '📜', '.cs': '📜', '.go': '📜', '.rs': '📜',
  '.rb': '📜', '.php': '📜', '.swift': '📜', '.kt': '📜', '.dart': '📜',
  '.html': '🌐', '.css': '🌐', '.scss': '🌐',
  '.json': '📋', '.xml': '📋', '.yaml': '📋', '.yml': '📋', '.toml': '📋',
  '.sql': '🗃️', '.db': '🗃️',
  '.exe': '⚙️', '.msi': '⚙️', '.dll': '⚙️', '.bat': '⚙️', '.sh': '⚙️',
  '.iso': '💿',
  '.ttf': '🔤', '.otf': '🔤',
};

export function getFileIcon(ext: string): string {
  return FILE_ICON_MAP[ext.toLowerCase()] || '📄';
}

const FILE_TYPE_LABELS: Record<string, string> = {
  '.jpg': 'JPEG Image', '.jpeg': 'JPEG Image', '.png': 'PNG Image',
  '.gif': 'GIF Image', '.webp': 'WebP Image', '.bmp': 'BMP Image',
  '.svg': 'SVG Vector', '.ico': 'Icon',
  '.pdf': 'PDF Document', '.doc': 'Microsoft Word', '.docx': 'Microsoft Word',
  '.odt': 'OpenDocument', '.rtf': 'Rich Text RTF',
  '.xls': 'Microsoft Excel', '.xlsx': 'Microsoft Excel',
  '.ppt': 'Presentation', '.pptx': 'Presentation',
  '.txt': 'Text Document', '.md': 'Markdown Document',
  '.mp3': 'MP3 Audio', '.wav': 'WAV Audio', '.flac': 'FLAC Audio', '.m4a': 'M4A Audio',
  '.mp4': 'MP4 Video', '.avi': 'AVI Video', '.mkv': 'MKV Video', '.mov': 'MOV Video',
  '.zip': 'ZIP Archive', '.rar': 'RAR Archive', '.7z': '7-Zip Archive',
  '.js': 'JavaScript', '.ts': 'TypeScript', '.py': 'Python',
  '.java': 'Java', '.html': 'HTML Document', '.css': 'CSS Stylesheet',
  '.json': 'JSON File', '.xml': 'XML Document',
  '.exe': 'Application', '.msi': 'Windows Installer', '.dll': 'DLL Library',
  '.sql': 'SQL Script', '.sh': 'Shell Script', '.bat': 'Windows Batch',
};

export function getFileTypeLabel(ext: string): string {
  return FILE_TYPE_LABELS[ext.toLowerCase()] || 'File';
}

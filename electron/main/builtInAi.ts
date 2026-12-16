import { parseIntent, detectInputLanguage, getLocalizedResponse } from './ai/intentParser';
import { levenshtein } from './search/levenshtein';

// Transliteration helpers let the assistant find files even when the user
// types a name in the wrong script (e.g. Russian instead of English).
const RU_TO_LAT: Record<string, string> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
  'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
  'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'h', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch',
  'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
};
const LAT_TO_RU: Record<string, string> = {
  shch: 'щ', sh: 'ш', ch: 'ч', ts: 'ц', zh: 'ж', ya: 'я', yu: 'ю', yo: 'ё',
  a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', y: 'й',
  k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т',
  u: 'у', f: 'ф', h: 'х', c: 'ц', j: 'ж', q: 'к', w: 'в', x: 'кс',
};

function toLatin(s: string): string {
  let out = '';
  for (const ch of s.toLowerCase()) out += RU_TO_LAT[ch] ?? ch;
  return out;
}

function toCyrillic(s: string): string {
  let out = '';
  let i = 0;
  const lower = s.toLowerCase();
  while (i < lower.length) {
    let matched = false;
    for (const len of [4, 3, 2, 1]) {
      const part = lower.slice(i, i + len);
      if (LAT_TO_RU[part]) { out += LAT_TO_RU[part]; i += len; matched = true; break; }
    }
    if (!matched) { out += lower[i]; i++; }
  }
  return out;
}

function fuzzyNameMatch(name: string, query: string): boolean {
  if (!query.trim()) return false;
  const n = name.toLowerCase();
  const q = query.toLowerCase().trim();
  if (n.includes(q)) return true;
  // Try the query in the other script.
  const qLat = toLatin(q);
  const qCyr = toCyrillic(q);
  if (qLat && n.includes(qLat)) return true;
  if (qCyr && n.includes(qCyr)) return true;
  // Fuzzy match on whole name or individual words to absorb typos.
  const nameWords = n.split(/[^a-zа-я0-9]+/i).filter(Boolean);
  const queryWords = q.split(/\s+/).filter(Boolean);
  for (const qw of queryWords) {
    for (const nw of nameWords.length ? nameWords : [n]) {
      if (nw.length < 2 || qw.length < 2) continue;
      const dist = levenshtein(nw, qw);
      const threshold = Math.max(1, Math.floor(qw.length / 4));
      if (dist <= threshold) return true;
      // Also compare transliterated forms.
      if (levenshtein(toLatin(nw), toLatin(qw)) <= threshold) return true;
      if (levenshtein(toCyrillic(nw), toCyrillic(qw)) <= threshold) return true;
    }
  }
  return false;
}


interface FileEntry { name: string; path: string; isDirectory: boolean; size: number; modified: number; extension: string; }

export interface AiResponse {
  text: string;
  actions: Array<{ type: string; label: string; params: Record<string, string> }>;
}

function countByExt(files: FileEntry[]) {
  const exts: Record<string, number> = {};
  files.filter((f) => !f.isDirectory).forEach((f) => { const e = f.extension || '?'; exts[e] = (exts[e] || 0) + 1; });
  return exts;
}

function fmt(bytes: number): string {
  if (bytes === 0) return '0';
  const u = ['B','KB','MB','GB'];
  let i = 0; let s = bytes;
  while (s >= 1024 && i < u.length - 1) { s /= 1024; i++; }
  return s.toFixed(1) + ' ' + u[i];
}

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

const SIZE_LABELS: Record<string, Record<string, string>> = {
  ru: { folders: 'Папок', files: 'Файлов', totalSize: 'Общий размер', noLarge: 'Нет файлов больше 10 МБ', largeFiles: 'Самые большие файлы (>10 МБ)', noSmall: 'Нет файлов меньше 1 КБ', smallFiles: 'Маленькие файлы (<1 КБ)', noRecent: 'Нет недавних файлов', recentFiles: 'Недавние файлы', noOld: 'Нет старых файлов', oldFiles: 'Старые файлы', noAudio: 'Нет аудиофайлов', audioFiles: 'Аудиофайлы', noVideo: 'Нет видеофайлов', videoFiles: 'Видео', noImages: 'Нет изображений', imagesFiles: 'Изображения', noDocuments: 'Нет документов', docFiles: 'Документы', topFormats: 'Топ форматов', cleanTip: 'Может, пора почистить?', createdFolder: 'Папка создана', movedFiles: 'Файлы перемещены', openFolder: 'Открываю папку', noMatchingFiles: 'Не найдено файлов по запросу', foundFiles: 'Найдены файлы', groupByType: 'Группировка по типу выполнена' },
  en: { folders: 'Folders', files: 'Files', totalSize: 'Total size', noLarge: 'No files larger than 10 MB', largeFiles: 'Largest files (>10 MB)', noSmall: 'No files smaller than 1 KB', smallFiles: 'Small files (<1 KB)', noRecent: 'No recent files', recentFiles: 'Recent files', noOld: 'No old files', oldFiles: 'Old files', noAudio: 'No audio files', audioFiles: 'Audio files', noVideo: 'No video files', videoFiles: 'Video', noImages: 'No images', imagesFiles: 'Images', noDocuments: 'No documents', docFiles: 'Documents', topFormats: 'Top formats', cleanTip: 'Time to clean up?', createdFolder: 'Folder created', movedFiles: 'Files moved', openFolder: 'Opening folder', noMatchingFiles: 'No matching files found', foundFiles: 'Files found', groupByType: 'Grouped by type' },
  de: { folders: 'Ordner', files: 'Dateien', totalSize: 'Gesamtgroesse', noLarge: 'Keine Dateien groesser als 10 MB', largeFiles: 'Groeßte Dateien (>10 MB)', noSmall: 'Keine Dateien kleiner als 1 KB', smallFiles: 'Kleine Dateien (<1 KB)', noRecent: 'Keine neuesten Dateien', recentFiles: 'Neueste Dateien', noOld: 'Keine alten Dateien', oldFiles: 'Alte Dateien', noAudio: 'Keine Audiodateien', audioFiles: 'Audiodateien', noVideo: 'Keine Videodateien', videoFiles: 'Video', noImages: 'Keine Bilder', imagesFiles: 'Bilder', noDocuments: 'Keine Dokumente', docFiles: 'Dokumente', topFormats: 'Top Formate', cleanTip: 'Zeit aufzuraumen?', createdFolder: 'Ordner erstellt', movedFiles: 'Dateien verschoben', openFolder: 'Ordner oeffnen', noMatchingFiles: 'Keine passenden Dateien gefunden', foundFiles: 'Dateien gefunden', groupByType: 'Nach Typ gruppiert' },
  fr: { folders: 'Dossiers', files: 'Fichiers', totalSize: 'Taille totale', noLarge: 'Aucun fichier plus grand que 10 Mo', largeFiles: 'Grands fichiers (>10 Mo)', noSmall: 'Aucun fichier plus petit que 1 Ko', smallFiles: 'Petits fichiers (<1 Ko)', noRecent: 'Aucun fichier recent', recentFiles: 'Fichiers recents', noOld: 'Aucun ancien fichier', oldFiles: 'Anciens fichiers', noAudio: 'Aucun fichier audio', audioFiles: 'Fichiers audio', noVideo: 'Aucune video', videoFiles: 'Video', noImages: 'Aucune image', imagesFiles: 'Images', noDocuments: 'Aucun document', docFiles: 'Documents', topFormats: 'Top formats', cleanTip: 'Temps de nettoyer?', createdFolder: 'Dossier cree', movedFiles: 'Fichiers deplaces', openFolder: 'Ouverture du dossier', noMatchingFiles: 'Aucun fichier correspondant', foundFiles: 'Fichiers trouves', groupByType: 'Groupe par type' },
  es: { folders: 'Carpetas', files: 'Archivos', totalSize: 'Tamano total', noLarge: 'No hay archivos mayores de 10 MB', largeFiles: 'Archivos grandes (>10 MB)', noSmall: 'No hay archivos menores de 1 KB', smallFiles: 'Archivos pequenos (<1 KB)', noRecent: 'No hay archivos recientes', recentFiles: 'Archivos recientes', noOld: 'No hay archivos antiguos', oldFiles: 'Archivos antiguos', noAudio: 'No hay archivos de audio', audioFiles: 'Archivos de audio', noVideo: 'No hay videos', videoFiles: 'Video', noImages: 'No hay imagenes', imagesFiles: 'Imagenes', noDocuments: 'No hay documentos', docFiles: 'Documentos', topFormats: 'Top formatos', cleanTip: 'Hora de limpiar?', createdFolder: 'Carpeta creada', movedFiles: 'Archivos movidos', openFolder: 'Abriendo carpeta', noMatchingFiles: 'No se encontraron archivos', foundFiles: 'Archivos encontrados', groupByType: 'Agrupados por tipo' },
  ja: { folders: 'フォルダ', files: 'ファイル', totalSize: '合計サイズ', noLarge: '10 MB以上のファイルはありません', largeFiles: '大きいファイル (>10 MB)', noSmall: '1 KB未満のファイルはありません', smallFiles: '小さいファイル (<1 KB)', noRecent: '最近のファイルはありません', recentFiles: '最近のファイル', noOld: '古いファイルはありません', oldFiles: '古いファイル', noAudio: 'オーディオファイルはありません', audioFiles: 'オーディオファイル', noVideo: 'ビデオファイルはありません', videoFiles: 'ビデオ', noImages: '画像はありません', imagesFiles: '画像', noDocuments: 'ドキュメントはありません', docFiles: 'ドキュメント', topFormats: 'トップフォーマット', cleanTip: '整理の時間です', createdFolder: 'フォルダを作成しました', movedFiles: 'ファイルを移動しました', openFolder: 'フォルダを開きます', noMatchingFiles: '一致するファイルが見つかりません', foundFiles: 'ファイルが見つかりました', groupByType: 'タイプ別にグループ化しました' },
  zh: { folders: '文件夹', files: '文件', totalSize: '总大小', noLarge: '没有超过10 MB的文件', largeFiles: '最大文件 (>10 MB)', noSmall: '没有小于1 KB的文件', smallFiles: '小文件 (<1 KB)', noRecent: '没有最近的文件', recentFiles: '最近的文件', noOld: '没有旧文件', oldFiles: '旧文件', noAudio: '没有音频文件', audioFiles: '音频文件', noVideo: '没有视频文件', videoFiles: '视频', noImages: '没有图片', imagesFiles: '图片', noDocuments: '没有文档', docFiles: '文档', topFormats: '热门格式', cleanTip: '该清理了？', createdFolder: '文件夹已创建', movedFiles: '文件已移动', openFolder: '正在打开文件夹', noMatchingFiles: '未找到匹配的文件', foundFiles: '找到文件', groupByType: '按类型分组' },
  ar: { folders: 'مجلدات', files: 'ملفات', totalSize: 'الحجم الإجمالي', noLarge: 'لا ملفات أكبر من 10 ميجا', largeFiles: 'أكبر الملفات (>10 MB)', noSmall: 'لا ملفات أصغر من 1 كيلو', smallFiles: 'ملفات صغيرة (<1 KB)', noRecent: 'لا ملفات حديثة', recentFiles: 'الملفات الحديثة', noOld: 'لا ملفات قديمة', oldFiles: 'الملفات القديمة', noAudio: 'لا ملفات صوتية', audioFiles: 'ملفات صوتية', noVideo: 'لا فيديو', videoFiles: 'فيديو', noImages: 'لا صور', imagesFiles: 'صور', noDocuments: 'لا مستندات', docFiles: 'مستندات', topFormats: 'أفضل الصيغ', cleanTip: 'وقت التنظيف؟', createdFolder: 'تم إنشاء المجلد', movedFiles: 'تم نقل الملفات', openFolder: 'جاري فتح المجلد', noMatchingFiles: 'لم يتم العثور على ملفات مطابقة', foundFiles: 'تم العثور على ملفات', groupByType: 'تم التجميع حسب النوع' },
};

export function builtInAiChat(
  input: string,
  files: FileEntry[],
  selectedFiles: FileEntry[] = [],
  currentPath = '',
  forcedLang?: string,
): AiResponse | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;

  const lang = forcedLang || detectInputLanguage(input);
  const parsed = parseIntent(input);
  const L = (key: string) => (SIZE_LABELS[lang] || SIZE_LABELS.en)[key] || key;

  // === GREETING ===
  if (parsed.intent === 'greeting') {
    return { text: getLocalizedResponse('greeting', lang) || 'Hello! 👋', actions: [] };
  }

  // === OPEN FILE/FOLDER ===
  if (parsed.intent === 'open_folder') {
    const folderName = parsed.slots.folderName;
    const folders = files.filter((f) => f.isDirectory);
    if (!folderName) {
      if (folders.length === 0) {
        return { text: lang === 'ru' ? '📁 В этой папке нет вложенных папок.' : '📁 This folder has no subfolders.', actions: [] };
      }
      return {
        text: lang === 'ru' ? '📁 Какую папку открыть?' : '📁 Which folder should I open?',
        actions: folders.slice(0, 8).map((f) => ({ type: 'open_folder', label: `📁 ${f.name}`, params: { path: f.path } })),
      };
    }
    const folder = folders.find((f) => fuzzyNameMatch(f.name, folderName));
    if (folder) {
      return { text: `📁 ${folder.name}`, actions: [{ type: 'open_folder', label: `📁 ${folder.name}`, params: { path: folder.path } }] };
    }
    // Show what is available instead of a dead end.
    return {
      text: lang === 'ru' ? `📁 Папка «${folderName}» не найдена. Доступные папки:` : `📁 Folder "${folderName}" not found. Available folders:`,
      actions: folders.slice(0, 8).map((f) => ({ type: 'open_folder', label: `📁 ${f.name}`, params: { path: f.path } })),
    };
  }

  // === CREATE FOLDER ===
  if (parsed.intent === 'create_folder') {
    const folderName = parsed.slots.folderName;
    if (!folderName) {
      return { text: lang === 'ru' ? 'Как назвать папку?' : 'What should I name the folder?', actions: [] };
    }
    return { text: lang === 'ru' ? `Создаю папку «${folderName}»` : `Creating folder "${folderName}"`, actions: [{ type: 'create_folder', label: `📁 ${folderName}`, params: { name: folderName } }] };
  }

  // === SORT ===
  if (q.match(/(sort|сортир|отсортир)/)) {
    if (q.match(/(size|размер|больш|мал)/)) {
      return { text: lang === 'ru' ? 'Сортировка по размеру — нажмите заголовок «Размер» в таблице' : 'Sort by size — click the "Size" column header', actions: [] };
    }
    if (q.match(/(date|дат|нов|стар)/)) {
      return { text: lang === 'ru' ? 'Сортировка по дате — нажмите заголовок «Изменён» в таблице' : 'Sort by date — click the "Modified" column header', actions: [] };
    }
    if (q.match(/(name|имя|алфавит|а-я|a-z)/)) {
      return { text: lang === 'ru' ? 'Сортировка по имени — нажмите заголовок «Имя» в таблице' : 'Sort by name — click the "Name" column header', actions: [] };
    }
  }

  // === RENAME HELP ===
  if (q.match(/(переимен|rename|умн|smart.*renam)/)) {
    const targets = (selectedFiles.length > 0 ? selectedFiles : files).filter((f) => !f.isDirectory).slice(0, 5);
    if (targets.length === 0) {
      return { text: lang === 'ru' ? '✏️ В этой папке нет файлов для переименования.' : '✏️ There are no files to rename in this folder.', actions: [] };
    }
    const actions: AiResponse['actions'] = targets.map((f) => ({
      type: 'smart_rename',
      label: `✏️ ${f.name}`,
      params: { path: f.path },
    }));
    const head = selectedFiles.length > 0
      ? (lang === 'ru' ? `✏️ Умное переименование выбранного (${targets.length}). Нажмите файл, чтобы принять предложение:` : `✏️ Smart rename for the selection (${targets.length}). Click a file to accept the suggestion:`)
      : (lang === 'ru' ? '✏️ Выберите файл для умного переименования:' : '✏️ Choose a file for smart rename:');
    return { text: head, actions };
  }

  // === FILTER ===
  if (q.match(/(только|only|покажи|show|find|найди).*(фото|image|pic|video|видео|audio|аудио|doc|документ|pdf|music|музык)/)) {
    const typeMap: Record<string, string[]> = {
      photo: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg', '.ico'],
      image: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg', '.ico'],
      video: ['.mp4', '.avi', '.mkv', '.mov', '.webm', '.wmv', '.flv'],
      audio: ['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac', '.wma'],
      doc: ['.pdf', '.doc', '.docx', '.txt', '.md', '.rtf', '.odt'],
    };
    for (const [type, exts] of Object.entries(typeMap)) {
      if (q.includes(type)) {
        const matched = files.filter((f) => !f.isDirectory && exts.some((e) => f.extension === e));
        if (matched.length === 0) return { text: L('noMatchingFiles'), actions: [] };
        let r = `${matched.length}:\n\n`;
        const actions: AiResponse['actions'] = [];
        matched.slice(0, 8).forEach((f) => {
          r += `  📄 ${f.name}\n`;
          actions.push({ type: 'open_file', label: `📄 ${f.name}`, params: { path: f.path } });
        });
        return { text: r, actions };
      }
    }
  }

  // === HELP ===
  if (parsed.intent === 'help') {
    return { text: getLocalizedResponse('help', lang) || 'Hello! 👋', actions: [] };
  }

  // === STATS ===
  if (parsed.intent === 'stats') {
    const folders = files.filter((f) => f.isDirectory).length;
    const fileCount = files.filter((f) => !f.isDirectory).length;
    const totalSize = files.filter((f) => !f.isDirectory).reduce((s, f) => s + f.size, 0);
    const exts = countByExt(files);
    const top = Object.entries(exts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const r = `📊 ${L('folders')}: ${folders}\n📄 ${L('files')}: ${fileCount}\n💾 ${L('totalSize')}: ${fmt(totalSize)}`
      + (currentPath ? `\n📍 ${currentPath}` : '')
      + (selectedFiles.length > 0
        ? `\n✓ ${lang === 'ru' ? 'Выбрано' : 'Selected'}: ${selectedFiles.length}`
        : '');
    if (top.length) {
      return { text: r + '\n\n🏆 ' + L('topFormats') + ':\n' + top.map(([e, c], i) => `  ${i+1}. ${e} — ${c}`).join('\n'), actions: [] };
    }
    return { text: r, actions: [] };
  }

  // === LARGE FILES ===
  if (parsed.intent === 'large_files') {
    const big = files.filter((f) => !f.isDirectory && f.size > 10 * 1024 * 1024).sort((a, b) => b.size - a.size);
    if (!big.length) return { text: '📏 ' + L('noLarge'), actions: [] };
    let r = '📏 ' + L('largeFiles') + ':\n\n';
    big.slice(0, 8).forEach((f, i) => { r += `  ${i+1}. ${f.name} — ${fmt(f.size)}\n`; });
    if (big.length > 8) r += `\n...+${big.length - 8}`;
    return { text: r, actions: [] };
  }

  // === SMALL FILES ===
  if (parsed.intent === 'small_files') {
    const small = files.filter((f) => !f.isDirectory && f.size > 0 && f.size < 1024);
    if (!small.length) return { text: '📐 ' + L('noSmall'), actions: [] };
    let r = '📐 ' + L('smallFiles') + ':\n\n';
    small.slice(0, 8).forEach((f) => { r += `  • ${f.name} (${f.size} B)\n`; });
    return { text: r, actions: [] };
  }

  // === RECENT ===
  if (parsed.intent === 'recent') {
    const recent = [...files].filter((f) => !f.isDirectory).sort((a, b) => b.modified - a.modified).slice(0, 8);
    if (!recent.length) return { text: '🆕 ' + L('noRecent'), actions: [] };
    let r = '🆕 ' + L('recentFiles') + ':\n\n';
    recent.forEach((f) => { r += `  • ${f.name} — ${new Date(f.modified).toLocaleDateString()}\n`; });
    return { text: r, actions: [] };
  }

  // === OLD FILES ===
  if (parsed.intent === 'old_files') {
    const old = [...files].filter((f) => !f.isDirectory).sort((a, b) => a.modified - b.modified).slice(0, 8);
    if (!old.length) return { text: '📜 ' + L('noOld'), actions: [] };
    let r = '📜 ' + L('oldFiles') + ':\n\n';
    old.forEach((f) => { r += `  • ${f.name} — ${new Date(f.modified).toLocaleDateString()}\n`; });
    return { text: r, actions: [] };
  }

  // === AUDIO ===
  if (parsed.intent === 'audio') {
    const items = files.filter((f) => !f.isDirectory && ['.mp3','.wav','.flac','.ogg','.m4a','.aac','.wma'].includes(f.extension));
    if (!items.length) return { text: '🎵 ' + L('noAudio'), actions: [] };
    let r = '🎵 ' + L('audioFiles') + ' (' + items.length + '):\n\n';
    items.slice(0, 10).forEach((f) => { r += `  🎶 ${f.name}\n`; });
    return { text: r, actions: [] };
  }

  // === VIDEO ===
  if (parsed.intent === 'video') {
    const items = files.filter((f) => !f.isDirectory && ['.mp4','.avi','.mkv','.mov','.webm','.wmv','.flv'].includes(f.extension));
    if (!items.length) return { text: '🎬 ' + L('noVideo'), actions: [] };
    let r = '🎬 ' + L('videoFiles') + ' (' + items.length + '):\n\n';
    items.slice(0, 10).forEach((f) => { r += `  🎬 ${f.name}\n`; });
    return { text: r, actions: [] };
  }

  // === IMAGES ===
  if (parsed.intent === 'images') {
    const items = files.filter((f) => !f.isDirectory && ['.jpg','.jpeg','.png','.gif','.webp','.bmp','.svg','.ico'].includes(f.extension));
    if (!items.length) return { text: '🖼 ' + L('noImages'), actions: [] };
    let r = '🖼 ' + L('imagesFiles') + ' (' + items.length + '):\n\n';
    items.slice(0, 10).forEach((f) => { r += `  🖼 ${f.name}\n`; });
    return { text: r, actions: [] };
  }

  // === DOCUMENTS ===
  if (parsed.intent === 'documents') {
    const DOC_EXT = ['.pdf','.doc','.docx','.txt','.md','.rtf','.odt','.xls','.xlsx','.ppt','.pptx','.epub','.djvu','.csv','.json','.xml','.html','.css','.js','.ts','.py','.java'];
    const items = files.filter((f) => !f.isDirectory && DOC_EXT.includes(f.extension));
    if (!items.length) {
      // Instead of "no documents", suggest searching
      return {
        text: lang === 'ru'
          ? '📝 В текущей папке нет документов. Хотите, чтобы я искал по содержимому? Используйте «найди [ключевое слово]»'
          : '📝 No documents in current folder. Want me to search by content? Use "find [keyword]"',
        actions: [],
      };
    }
    let r = '📝 ' + L('docFiles') + ' (' + items.length + '):\n\n';
    const actions: AiResponse['actions'] = [];
    items.slice(0, 10).forEach((f) => { r += `  📝 ${f.name}\n`; });
    return { text: r, actions };
  }

  // === DUPLICATES ===
  if (parsed.intent === 'duplicates') {
    const names = new Map<string, FileEntry[]>();
    files.filter((f) => !f.isDirectory).forEach((f) => { const b = f.name.replace(/\s*\(\d+\)/, '').toLowerCase(); const arr = names.get(b) || []; arr.push(f); names.set(b, arr); });
    const dupes = [...names.entries()].filter(([, a]) => a.length > 1);
    if (!dupes.length) return { text: lang === 'ru' ? '🔎 Дубликатов не нашлось!' : '🔎 No duplicates found!', actions: [] };
    let r = lang === 'ru' ? '🔎 Нашёл возможные дубликаты:\n\n' : '🔎 Found possible duplicates:\n\n';
    dupes.slice(0, 5).forEach(([n, f]) => { r += `  • ${n}: ${f.length}\n`; });
    return { text: r, actions: [] };
  }

  // === EXTENSIONS ===
  if (parsed.intent === 'extensions') {
    const exts = countByExt(files);
    const sorted = Object.entries(exts).sort((a, b) => b[1] - a[1]);
    if (!sorted.length) return { text: lang === 'ru' ? '📋 Пока нет файлов' : '📋 No files yet', actions: [] };
    let r = lang === 'ru' ? '📋 Форматы файлов:\n\n' : '📋 File formats:\n\n';
    sorted.forEach(([e, c]) => { r += `  • ${e} — ${c}\n`; });
    return { text: r, actions: [] };
  }

  // === ORGANIZE ===
  if (parsed.intent === 'organize') {
    const total = files.filter((f) => !f.isDirectory).length;
    const folders = files.filter((f) => f.isDirectory).length;
    let r = `${L('folders')}: ${folders}\n${L('files')}: ${total}\n\n`;
    const actions: AiResponse['actions'] = [];
    if (total > 20) {
      r += lang === 'ru' ? '💡 Слишком много файлов. Хотите, чтобы я сгруппировал их по типам?' : '💡 Too many files. Want me to group them by type?';
      actions.push({ type: 'group_by_type', label: lang === 'ru' ? '📂 Сгруппировать по типу' : '📂 Group by type', params: {} });
    } else if (folders < 3 && total > 10) {
      r += lang === 'ru' ? '💡 Мало папок — стоит разделить файлы по категориям.' : '💡 Few folders — worth splitting files by category.';
    } else {
      r += lang === 'ru' ? '✅ Всё в порядке!' : '✅ Everything looks good!';
    }
    return { text: r, actions };
  }

  // === MOVE TO FOLDER ===
  if (parsed.intent === 'move_to_folder') {
    const dest = parsed.slots.destination;
    if (!dest) {
      return {
        text: lang === 'ru' ? '📦 Куда переместить? Укажите имя папки.' : '📦 Where to move? Specify the folder name.',
        actions: [],
      };
    }
    // Find matching folder
    const folder = files.find((f) => f.isDirectory && fuzzyNameMatch(f.name, dest));
    if (folder) {
      return {
        text: `📦 ${L('movedFiles')} → ${folder.name}`,
        actions: [{ type: 'move_to_folder', label: `📦 → ${folder.name}`, params: { destination: folder.path, folderName: folder.name } }],
      };
    }
    return {
      text: lang === 'ru' ? `📦 Папка «${dest}» не найдена. Создать?` : `📦 Folder "${dest}" not found. Create it?`,
      actions: [{ type: 'create_folder', label: lang === 'ru' ? `📂 Создать «${dest}»` : `📂 Create "${dest}"`, params: { name: dest } }],
    };
  }

  // === RENAME FILE ===
  if (parsed.intent === 'rename_file') {
    const selectedFiles = files.filter((f) => !f.isDirectory).slice(0, 5);
    if (selectedFiles.length === 0) {
      return {
        text: lang === 'ru' ? '✏️ Выберите файл для переименования.' : '✏️ Select a file to rename.',
        actions: [],
      };
    }
    const r = lang === 'ru' ? '✏️ Выберите файл и нажмите F2 для переименования:' : '✏️ Select a file and press F2 to rename:';
    const actions: AiResponse['actions'] = [];
    selectedFiles.forEach((f) => {
      actions.push({ type: 'open_file', label: `📄 ${f.name}`, params: { path: f.path } });
    });
    return { text: r, actions };
  }

  // === DELETE FILES ===
  if (parsed.intent === 'delete_files') {
    return {
      text: lang === 'ru'
        ? '🗑️ Для удаления выберите файлы и нажмите Delete. Все удалённые файлы можно восстановить через Отмену (Ctrl+Z).'
        : '🗑️ To delete, select files and press Delete. All deleted files can be restored via Undo (Ctrl+Z).',
      actions: [],
    };
  }

  // === SORT BY SIZE ===
  if (q.match(/(сортир|отсортир|sort).*(размер|size|больш)/)) {
    return {
      text: lang === 'ru' ? '📊 Нажмите заголовок «Размер» для сортировки.' : '📊 Click the "Size" column header to sort.',
      actions: [],
    };
  }

  // === SORT BY DATE ===
  if (q.match(/(сортир|отсортир|sort).*(дат|date|нов|стар)/)) {
    return {
      text: lang === 'ru' ? '📊 Нажмите заголовок «Изменён» для сортировки.' : '📊 Click the "Modified" column header to sort.',
      actions: [],
    };
  }

  // === SORT BY NAME ===
  if (q.match(/(сортир|отсортир|sort).*(имя|name|алфавит)/)) {
    return {
      text: lang === 'ru' ? '📊 Нажмите заголовок «Имя» для сортировки.' : '📊 Click the "Name" column header to sort.',
      actions: [],
    };
  }

  // === GROUP BY TYPE ===
  if (parsed.intent === 'group_by_type') {
    return {
      text: `📂 ${L('groupByType')}`,
      actions: [{ type: 'group_by_type', label: '📂 ' + L('groupByType'), params: {} }],
    };
  }

  // === JOKE ===
  if (parsed.intent === 'joke') {
    const jokes = {
      ru: ['😄 Почему программисты путают Хэллоуин и Рождество?\nПотому что Oct 31 == Dec 25!', '😄 Что сказал 0 числу 8?\n— Классный пояс!'],
      en: ['😄 Why do programmers confuse Halloween and Christmas?\nBecause Oct 31 == Dec 25!', '😄 What did 0 say to 8?\nNice belt!'],
    };
    return { text: pick((jokes as Record<string, string[]>)[lang] || jokes.en), actions: [] };
  }

  // === TIME ===
  if (parsed.intent === 'time') {
    const now = new Date();
    return { text: `🕐 ${now.toLocaleTimeString()}\n📅 ${now.toLocaleDateString()}`, actions: [] };
  }

  // === SEARCH / CONTENT SEARCH ===
  if ((parsed.intent === 'search' || parsed.intent === 'content_search') && parsed.slots.query) {
    const query = parsed.slots.query.toLowerCase();
    const extFilter = parsed.slots.extension;
    const sizeFilter = parsed.slots.sizeFilter;

    let found = files.filter((f) => fuzzyNameMatch(f.name, query));

    // Apply extension filter if specified
    if (extFilter) {
      found = found.filter((f) => f.extension === `.${extFilter}`);
    }

    // Apply size filter if specified
    if (sizeFilter) {
      const sizeMatch = sizeFilter.match(/(\d+)(мб|mb|гб|gb|кб|kb)/i);
      if (sizeMatch) {
        const val = parseInt(sizeMatch[1]);
        const unit = sizeMatch[2].toLowerCase();
        let bytes = val;
        if (unit === 'кб' || unit === 'kb') bytes = val * 1024;
        else if (unit === 'мб' || unit === 'mb') bytes = val * 1024 * 1024;
        else if (unit === 'гб' || unit === 'gb') bytes = val * 1024 * 1024 * 1024;

        const isBigger = q.includes('больше') || q.includes('меньше') ? q.includes('больше') : true;
        found = found.filter((f) => isBigger ? f.size >= bytes : f.size <= bytes);
      }
    }

    if (!found.length) return { text: `🔍 ${L('noMatchingFiles')} «${query}»`, actions: [] };
    let r = `🔍 ${L('foundFiles')} (${found.length}):\n\n`;
    const actions: AiResponse['actions'] = [];
    found.slice(0, 8).forEach((f) => {
      r += `  ${f.isDirectory ? '📁' : '📄'} ${f.name}\n`;
      if (f.isDirectory) {
        actions.push({ type: 'open_folder', label: `📁 ${f.name}`, params: { path: f.path } });
      } else {
        actions.push({ type: 'open_file', label: `📄 ${f.name}`, params: { path: f.path } });
      }
    });

    // Add contextual actions
    if (found.length > 1) {
      actions.push({ type: 'group_by_type', label: lang === 'ru' ? '📂 Сгруппировать' : '📂 Group', params: {} });
    }

    return { text: r, actions };
  }

  // === FUZZY FILE SEARCH (default) ===
  if (q.length >= 2) {
    const found = files.filter((f) => fuzzyNameMatch(f.name, q));
    if (found.length > 0) {
      let r = `🔍 ${found.length}:\n\n`;
      const actions: AiResponse['actions'] = [];
      found.slice(0, 8).forEach((f) => {
        r += `  ${f.isDirectory ? '📁' : '📄'} ${f.name}\n`;
        if (f.isDirectory) {
          actions.push({ type: 'open_folder', label: `📁 ${f.name}`, params: { path: f.path } });
        }
      });
      return { text: r, actions };
    }
  }

  // === MOVE/COPY/DELETE/RENAME COMMANDS ===
  if (q.match(/(перемести|move|скопируй|copy|удали|delete|переименуй|rename)/)) {
    // Find matching files/folders
    const matches = files.filter(f => {
      if (q.includes('папк') || q.includes('folder')) return f.isDirectory;
      return !f.isDirectory;
    }).slice(0, 3);

    if (matches.length > 0) {
      const actions: AiResponse['actions'] = matches.map(f => ({
        type: 'open_file',
        label: `${f.isDirectory ? '📁' : '📄'} ${f.name}`,
        params: { path: f.path },
      }));

      return {
        text: lang === 'ru'
          ? `📂 Найдены файлы. Выберите действие:\n${matches.map(f => `• ${f.isDirectory ? '📁' : '📄'} ${f.name}`).join('\n')}`
          : `📂 Found files. Choose action:\n${matches.map(f => `• ${f.isDirectory ? '📁' : '📄'} ${f.name}`).join('\n')}`,
        actions,
      };
    }

    return {
      text: lang === 'ru'
        ? `💡 Для выполнения операций:\n• F2: Переименовать\n• Delete: Удалить\n• Ctrl+X/C/V: Вырезать/Копировать/Вставить`
        : `💡 For operations:\n• F2: Rename\n• Delete: Delete\n• Ctrl+X/C/V: Cut/Copy/Paste`,
      actions: [],
    };
  }

  // === SMART RENAME COMMAND ===
  if (q.match(/(умн|smart|предложи имя|suggest name|переимен)/)) {
    const renameable = files.filter(f => !f.isDirectory).slice(0, 5);
    if (renameable.length > 0) {
      return {
        text: lang === 'ru'
          ? `🧠 Файлы для переименования:\n${renameable.map(f => `• 📄 ${f.name}`).join('\n')}\n\nВыберите файл и нажмите F2 для умного переименования.`
          : `🧠 Files for renaming:\n${renameable.map(f => `• 📄 ${f.name}`).join('\n')}\n\nSelect a file and press F2 for smart rename.`,
        actions: renameable.map(f => ({
          type: 'open_file',
          label: `📄 ${f.name}`,
          params: { path: f.path },
        })),
      };
    }
    return {
      text: lang === 'ru' ? '📝 Нет файлов для переименования в текущей папке.' : '📝 No files to rename in current folder.',
      actions: [],
    };
  }

  // === WHAT CAN YOU DO ===
  if (q.match(/(что можешь|what can|что умеешь|capabilities|функции|help|помощь)/)) {
    return {
      text: getLocalizedResponse('help', lang) || 'Hello! 👋',
      actions: [],
    };
  }

  // === DEFAULT RESPONSE ===
  // Try to find relevant files based on the query
  const queryWords = q.split(/\s+/).filter((w: string) => w.length > 2);
  const relevantFiles = files.filter(f => {
    const nameLower = f.name.toLowerCase();
    return queryWords.some((w: string) => fuzzyNameMatch(f.name, w));
  }).slice(0, 5);

  if (relevantFiles.length > 0) {
    const actions: AiResponse['actions'] = relevantFiles.map(f => ({
      type: f.isDirectory ? 'open_folder' : 'open_file',
      label: `${f.isDirectory ? '📁' : '📄'} ${f.name}`,
      params: { path: f.path },
    }));

    return {
      text: lang === 'ru'
        ? `🔍 Найдены файлы по запросу:\n${relevantFiles.map(f => `• ${f.isDirectory ? '📁' : '📄'} ${f.name}`).join('\n')}`
        : `🔍 Found files matching your query:\n${relevantFiles.map(f => `• ${f.isDirectory ? '📁' : '📄'} ${f.name}`).join('\n')}`,
      actions,
    };
  }

  return {
    text: lang === 'ru'
      ? `🤖 Я могу помочь с:\n\n• 🔍 Поиск файлов\n• 📊 Статистика папки\n• 📁 Навигация\n• ✏️ Переименование\n• 📦 Копирование/перемещение\n\nПопробуйте: "сколько файлов", "найди [имя]", "открой папку [имя]"`
      : `🤖 I can help with:\n\n• 🔍 Search files\n• 📊 Folder statistics\n• 📁 Navigation\n• ✏️ Rename\n• 📦 Copy/Move\n\nTry: "how many files", "find [name]", "open folder [name]"`,
    actions: [],
  };
}

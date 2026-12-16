// Multi-language intent parser for AI assistant — cleaned up version

export interface ParsedIntent {
  intent: string;
  slots: Record<string, string>;
  confidence: number;
  actions: AiAction[];
  originalInput: string;
}

export interface AiAction {
  type: 'search' | 'navigate' | 'filter' | 'rename' | 'stats' | 'create_folder' | 'move_to_folder' | 'open_folder' | 'content_search' | 'group_by_type' | 'move_file' | 'copy_file' | 'delete_file' | 'batch_rename' | 'smart_rename';
  params: Record<string, string>;
}

const INTENT_SYNONYMS: Record<string, Record<string, string[]>> = {
  greeting: {
    ru: ['привет', 'здравствуй', 'хай', 'йо', 'добрый', 'доброе', 'день', 'вечер', 'доброе утро', 'добрый вечер'],
    en: ['hello', 'hi', 'hey', 'good morning', 'good evening', 'howdy', 'greetings'],
    de: ['hallo', 'hi', 'hey', 'guten tag', 'guten morgen', 'guten abend'],
    fr: ['bonjour', 'salut', 'coucou', 'bonsoir', 'bonne nuit'],
    es: ['hola', 'buenos dias', 'buenas', 'que tal', 'buenas tardes'],
    ja: ['こんにちは', 'やあ', 'おはよう', 'こんばんは'],
    zh: ['你好', '您好', '嗨', '早上好', '晚上好'],
    ar: ['مرحبا', 'أهلا', 'سلام', 'صباح الخير', 'مساء الخير'],
  },
  stats: {
    ru: ['сколько файлов', 'сколько папок', 'статистика', 'всего файлов', 'всего', 'подсчитай', 'сколько', 'считай', 'посчитай'],
    en: ['how many files', 'statistics', 'count', 'total files', 'how many', 'stats', 'count files', 'list files'],
    de: ['wie viele dateien', 'statistik', 'anzahl', 'gesamt', 'dateien zählen'],
    fr: ['combien de fichiers', 'statistiques', 'nombre', 'total', 'compter'],
    es: ['cuantos archivos', 'estadisticas', 'total', 'cuantos', 'contar'],
    ja: ['ファイル数', '統計', '全部', 'いくつ', 'ファイルを数えて'],
    zh: ['多少文件', '统计', '总共', '文件数', '计算文件'],
    ar: ['عدد الملفات', 'إحصائيات', 'المجموع', 'عدّ الملفات'],
  },
  large_files: {
    ru: ['большие файлы', 'огромные', 'крупные', 'тяжёлые', 'большой размер', 'самые большие'],
    en: ['large files', 'big files', 'huge files', 'large size', 'heaviest', 'biggest'],
    de: ['große dateien', 'große', 'schwere', 'größte'],
    fr: ['gros fichiers', 'grands fichiers', 'lourds', 'les plus gros'],
    es: ['archivos grandes', 'grandes', 'pesados', 'los más grandes'],
    ja: ['大きいファイル', '大きなファイル', '大きい'],
    zh: ['大文件', '大文件夹', '最大的'],
    ar: ['ملفات كبيرة', 'كبيرة', 'الأكبر'],
  },
  small_files: {
    ru: ['маленькие файлы', 'крошечные', 'малые', 'маленький размер', 'самые маленькие'],
    en: ['small files', 'tiny files', 'small size', 'smallest'],
    de: ['kleine dateien', 'kleine', 'kleinste'],
    fr: ['petits fichiers', 'petits', 'les plus petits'],
    es: ['archivos pequenos', 'pequenos', 'los más pequeños'],
    ja: ['小さいファイル', '小さなファイル', '小さい'],
    zh: ['小文件', '最小的'],
    ar: ['ملفات صغيرة', 'صغيرة', 'الأصغر'],
  },
  recent: {
    ru: ['последние файлы', 'новые', 'свежие', 'недавние', 'только что', 'недавно изменённые'],
    en: ['recent files', 'new files', 'latest', 'fresh', 'recently modified', 'newest'],
    de: ['neueste dateien', 'neue', 'aktuelle', 'kürzlich geänderte'],
    fr: ['fichiers recents', 'nouveaux', 'derniers', 'récemment modifiés'],
    es: ['archivos recientes', 'nuevos', 'ultimos', 'recién modificados'],
    ja: ['最近のファイル', '新しいファイル', '最近'],
    zh: ['最近的文件', '新文件', '最近修改的'],
    ar: ['الملفات الأخيرة', 'جديدة', 'الأحدث'],
  },
  old_files: {
    ru: ['старые файлы', 'древние', 'старые', 'самые старые', 'давние'],
    en: ['old files', 'oldest', 'ancient', 'very old', 'oldest files'],
    de: ['alte dateien', 'älteste', 'sehr alte'],
    fr: ['anciens fichiers', 'les plus anciens', 'très anciens'],
    es: ['archivos antiguos', 'antiguos', 'más antiguos'],
    ja: ['古いファイル', '古い', '一番古い'],
    zh: ['旧文件', '最旧的'],
    ar: ['الملفات القديمة', 'قديمة', 'الأقدم'],
  },
  audio: {
    ru: ['аудио', 'музыка', 'песни', 'треки', 'альбом', 'звуковые'],
    en: ['audio', 'music', 'songs', 'tracks', 'album', 'sound'],
    de: ['audio', 'musik', 'lieder', 'songs'],
    fr: ['audio', 'musique', 'chansons', 'morceaux'],
    es: ['audio', 'musica', 'canciones', 'pistas'],
    ja: ['オーディオ', '音楽', '曲', 'サウンド'],
    zh: ['音频', '音乐', '歌曲', '声音'],
    ar: ['صوتيات', 'موسيقى', 'أغاني', 'أصوات'],
  },
  video: {
    ru: ['видео', 'фильмы', 'сериалы', 'клипы', 'видеофайлы'],
    en: ['video', 'movies', 'films', 'clips', 'video files'],
    de: ['video', 'filme', 'clips', 'videodateien'],
    fr: ['video', 'films', 'clips', 'fichiers vidéo'],
    es: ['video', 'peliculas', 'clips', 'archivos de video'],
    ja: ['ビデオ', '動画', '映画', 'クリップ'],
    zh: ['视频', '电影', '剪辑', '视频文件'],
    ar: ['فيديو', 'أفلام', 'مقاطع', 'ملفات فيديو'],
  },
  images: {
    ru: ['фото', 'изображения', 'картинки', 'снимки', 'фотографии'],
    en: ['photos', 'images', 'pictures', 'shots', 'photographs'],
    de: ['fotos', 'bilder', 'aufnahmen', 'fotografien'],
    fr: ['photos', 'images', 'photos', 'photographies'],
    es: ['fotos', 'imagenes', 'fotografias'],
    ja: ['写真', '画像', 'フォト', '写真ファイル'],
    zh: ['照片', '图片', '图像', '照片文件'],
    ar: ['صور', 'صور', 'مصوّرات'],
  },
  documents: {
    ru: ['документы', 'тексты', 'файлы', 'книги', 'статьи', 'заметки', 'списки', 'таблицы', 'презентации', 'отчёты'],
    en: ['documents', 'texts', 'files', 'books', 'articles', 'notes', 'lists', 'tables', 'presentations', 'reports'],
    de: ['dokumente', 'texte', 'bücher', 'artikel', 'notizen', 'listen', 'tabellen', 'präsentationen', 'berichte'],
    fr: ['documents', 'textes', 'livres', 'articles', 'notes', 'listes', 'tableaux', 'presentations', 'rapports'],
    es: ['documentos', 'textos', 'libros', 'articulos', 'notas', 'listas', 'tablas', 'presentaciones', 'informes'],
    ja: ['ドキュメント', 'テキスト', '本', '記事', 'メモ', 'リスト', '表', 'プレゼン', '報告書'],
    zh: ['文档', '文本', '书', '文章', '笔记', '列表', '表格', '演示', '报告'],
    ar: ['مستندات', 'نصوص', 'كتب', 'مقالات', 'ملاحظات', 'قوائم', 'جداول', 'عروض', 'تقارير'],
  },
  help: {
    ru: ['помощь', 'помоги', 'что умеешь', 'команды', 'функции', 'что можешь', 'как пользоваться'],
    en: ['help', 'what can you do', 'commands', 'features', 'how to use', 'capabilities'],
    de: ['hilfe', 'was kannst du', 'befehle', 'funktionen', 'wie benutzt man'],
    fr: ['aide', 'que peux-tu', 'commandes', 'fonctionnalités', 'comment utiliser'],
    es: ['ayuda', 'que puedes', 'comandos', 'funciones', 'como usar'],
    ja: ['ヘルプ', '何ができる', 'コマンド', '機能', '使い方'],
    zh: ['帮助', '你能做什么', '命令', '功能', '使用方法'],
    ar: ['مساعدة', 'ماذا يمكنك', 'أوامر', 'وظائف', 'كيفية الاستخدام'],
  },
  search: {
    ru: ['найди', 'найти', 'ищи', 'поиск', 'где файл', 'где найти', 'покажи', 'где мои', 'ищу', 'найди мне', 'найти мне', 'покажи мне', 'search', 'найти все', 'покажи все'],
    en: ['find', 'search', 'where is', 'locate', 'look for', 'show me', 'where are my', 'find me', 'show', 'search for', 'find all', 'show all'],
    de: ['finde', 'suche', 'wo ist', 'zeige mir', 'wo sind meine', 'finde mir', 'zeige alle'],
    fr: ['trouve', 'recherche', 'ou est', 'montre moi', 'ou sont mes', 'trouve moi', 'montre tout'],
    es: ['busca', 'encuentra', 'donde esta', 'muestrame', 'donde estan mis', 'buscame', 'muestra todo'],
    ja: ['探して', '検索', 'どこ', '見せて', '探してきて', 'どこにある', '全て見せて'],
    zh: ['查找', '搜索', '在哪', '给我看', '找一下', '我的', '全部显示'],
    ar: ['ابحث', 'أين', 'اعرض لي', 'أين ملفاتي', 'ابحث لي', 'اعرض الكل'],
  },
  content_search: {
    ru: ['с упоминанием', 'содержит', 'где написано', 'в тексте', 'в содержимому', 'упоминается', 'содержится'],
    en: ['mentioning', 'containing', 'with text', 'in the text', 'in content', 'mentions', 'contains'],
    de: ['erwähnt', 'enthält', 'im text', 'im inhalt', 'erwähnung', 'enthält'],
    fr: ['mentionnant', 'contenant', 'dans le texte', 'dans le contenu', 'mentionne', 'contient'],
    es: ['mencionando', 'conteniendo', 'en el texto', 'en el contenido', 'menciona', 'contiene'],
    ja: ['言及', '含む', 'テキストに', '内容に', '記載', '含む'],
    zh: ['提到', '包含', '在文本中', '在内容中', '记载', '含有'],
    ar: ['يذكر', 'يحتوي', 'في النص', 'في المحتوى', 'يحتوي على'],
  },
  create_folder: {
    ru: ['создай папку', 'создать папку', 'создай директорию', 'новая папка', 'создай новую'],
    en: ['create folder', 'make folder', 'new folder', 'create directory', 'make new folder'],
    de: ['erstelle ordner', 'neuer ordner', 'ordner erstellen', 'neuen ordner erstellen'],
    fr: ['creer dossier', 'nouveau dossier', 'creer repertoire', 'nouveau repertoire'],
    es: ['crear carpeta', 'nueva carpeta', 'crear directorio', 'nueva carpeta'],
    ja: ['フォルダを作成', '新しいフォルダ', 'フォルダ作成'],
    zh: ['创建文件夹', '新建文件夹', '创建新文件夹'],
    ar: ['انشئ مجلد', 'مجلد جديد', 'انشئ مجلد جديد'],
  },
  move_to_folder: {
    ru: ['перемести в', 'перенеси в', 'скопируй в', 'в папку', 'переместить в'],
    en: ['move to', 'copy to', 'into folder', 'to folder', 'move into'],
    de: ['verschiebe in', 'kopiere in', 'in ordner', 'verschieben in'],
    fr: ['deplace dans', 'copie dans', 'dans le dossier', 'deplacer dans'],
    es: ['mover a', 'copiar a', 'a la carpeta', 'mover a la carpeta'],
    ja: ['に移動', 'にコピー', 'フォルダに', 'に移動する'],
    zh: ['移动到', '复制到', '到文件夹', '移动到文件夹'],
    ar: ['انقل إلى', 'انسخ إلى', 'إلى مجلد', 'انقل إلى مجلد'],
  },
  open_folder: {
    ru: ['открой папку', 'открыть папку', 'перейди в', 'зайди в', 'открой'],
    en: ['open folder', 'go to', 'navigate to', 'open directory', 'go into'],
    de: ['offne ordner', 'gehe zu', 'navigiere zu', 'ordner öffnen'],
    fr: ['ouvre dossier', 'va dans', 'navigue vers', 'ouvrir le dossier'],
    es: ['abre carpeta', 've a', 'navega a', 'abrir carpeta'],
    ja: ['フォルダを開く', '移動', 'フォルダを開く'],
    zh: ['打开文件夹', '进入', '打开文件夹'],
    ar: ['افتح مجلد', 'اذهب إلى', 'افتح مجلد'],
  },
  group_by_type: {
    ru: ['сгруппируй по типу', 'разбей по типу', 'отсортируй по типу', 'группировка по типу'],
    en: ['group by type', 'sort by type', 'organize by type', 'grouping by type'],
    de: ['gruppiere nach typ', 'sortiere nach typ', 'organisiere nach typ'],
    fr: ['groupe par type', 'trier par type', 'organiser par type'],
    es: ['agrupar por tipo', 'ordenar por tipo', 'organizar por tipo'],
    ja: ['タイプ別にグループ化', 'タイプで整理'],
    zh: ['按类型分组', '按类型排序', '按类型整理'],
    ar: ['تجميع حسب النوع', 'ترتيب حسب النوع'],
  },
  rename_file: {
    ru: ['переименовать файл', 'дай другое имя', 'поменяй имя', 'переименуй файл'],
    en: ['rename file', 'change name', 'give another name', 'rename this'],
    de: ['datei umbenennen', 'namen ändern', 'anderen namen geben'],
    fr: ['renommer le fichier', 'changer le nom', 'donner un autre nom'],
    es: ['renombrar archivo', 'cambiar nombre', 'dar otro nombre'],
    ja: ['ファイル名を変更', 'リネーム', '名前を変える'],
    zh: ['重命名文件', '改名', '换个名字'],
    ar: ['إعادة تسمية الملف', 'تغيير الاسم'],
  },
  delete_files: {
    ru: ['удалить файл', 'удали', 'убери файл', 'удаление'],
    en: ['delete file', 'remove file', 'delete', 'remove'],
    de: ['datei löschen', 'entfernen', 'löschen'],
    fr: ['supprimer le fichier', 'supprimer', 'effacer'],
    es: ['eliminar archivo', 'borrar', 'eliminar'],
    ja: ['ファイルを削除', '削除', '消す'],
    zh: ['删除文件', '删除', '移除'],
    ar: ['حذف الملف', 'إزالة', 'حذف'],
  },
  duplicates: {
    ru: ['дубликаты', 'повторы', 'одинаковые', 'копии', 'дубли'],
    en: ['duplicates', 'copies', 'same files', 'duplicate'],
    de: ['duplikate', 'kopien', 'doppelte'],
    fr: ['doublons', 'copies', 'doublon'],
    es: ['duplicados', 'copias', 'duplicado'],
    ja: ['重複', 'コピー', '重複ファイル'],
    zh: ['重复', '副本', '重复文件'],
    ar: ['مكررات', 'نسخ', 'ملفات مكررة'],
  },
  extensions: {
    ru: ['расширения', 'типы файлов', 'форматы', 'какие расширения'],
    en: ['extensions', 'file types', 'formats', 'what extensions'],
    de: ['erweiterungen', 'dateitypen', 'formate', 'welche erweiterungen'],
    fr: ['extensions', 'types de fichiers', 'formats', 'quelles extensions'],
    es: ['extensiones', 'tipos de archivo', 'formatos', 'que extensiones'],
    ja: ['拡張子', 'ファイルタイプ', 'フォーマット', '何の拡張子'],
    zh: ['扩展名', '文件类型', '格式', '什么扩展名'],
    ar: ['امتدادات', 'أنواع الملفات', 'صيغ', 'ما الامتدادات'],
  },
  organize: {
    ru: ['организовать', 'упорядочить', 'сортировать', 'привести в порядок', 'организация'],
    en: ['organize', 'sort', 'arrange', 'clean up', 'organization'],
    de: ['organisieren', 'sortieren', 'aufräumen', 'organisation'],
    fr: ['organiser', 'trier', 'ranger', 'nettoyer', 'organisation'],
    es: ['organizar', 'ordenar', 'clasificar', 'limpiar', 'organización'],
    ja: ['整理', 'ソート', '整理する'],
    zh: ['整理', '排序', '清理', '整理文件'],
    ar: ['تنظيم', 'ترتيب', 'تنظيف'],
  },
  move_file: {
    ru: ['перемести файл', 'переместить', 'перекинь', 'перенеси', ' move'],
    en: ['move file', 'move', 'relocate', 'transfer'],
    de: ['datei verschieben', 'verschieben', 'verlagern'],
    fr: ['deplacer le fichier', 'deplacer', 'transférer'],
    es: ['mover archivo', 'mover', 'trasladar'],
    ja: ['ファイルを移動', '移動', '転送'],
    zh: ['移动文件', '移动', '转移'],
    ar: ['نقل الملف', 'نقل', 'تحويل'],
  },
  copy_file: {
    ru: ['скопируй файл', 'скопировать', 'сделай копию', 'дублируй'],
    en: ['copy file', 'copy', 'duplicate', 'make a copy'],
    de: ['datei kopieren', 'kopieren', 'doppeln'],
    fr: ['copier le fichier', 'copier', 'dupliquer'],
    es: ['copiar archivo', 'copiar', 'duplicar'],
    ja: ['ファイルをコピー', 'コピー', '複製'],
    zh: ['复制文件', '复制', '副本'],
    ar: ['نسخ الملف', 'نسخ', 'تكرار'],
  },
  delete_file: {
    ru: ['удали файл', 'удалить', 'убери', 'в корзину', 'удаление файла'],
    en: ['delete file', 'delete', 'remove', 'trash', 'send to trash'],
    de: ['datei löschen', 'löschen', 'entfernen', 'papierkorb'],
    fr: ['supprimer le fichier', 'supprimer', 'effacer', 'corbeille'],
    es: ['eliminar archivo', 'eliminar', 'borrar', 'papelera'],
    ja: ['ファイルを削除', '削除', '消す', 'ゴミ箱'],
    zh: ['删除文件', '删除', '移除', '回收站'],
    ar: ['حذف الملف', 'حذف', 'إزالة', 'سلة المهملات'],
  },
  batch_rename: {
    ru: ['переименовать все', 'массовое переименование', 'переименовать группу', 'пакетное переименование'],
    en: ['rename all', 'batch rename', 'rename group', 'bulk rename'],
    de: ['alle umbenennen', 'massenumbenennung', 'gruppe umbenennen'],
    fr: ['renommer tout', 'renommer en masse', 'renommer le groupe'],
    es: ['renombrar todo', 'renombrar en masa', 'renombrar grupo'],
    ja: ['すべてリネーム', '一括リネーム', 'グループリネーム'],
    zh: ['重命名全部', '批量重命名', '重命名组'],
    ar: ['إعادة تسمية الكل', 'إعادة تسمية جماعية'],
  },
  smart_rename: {
    ru: ['умное переименование', 'предложи имя', 'переименуй умно', 'AI переименование'],
    en: ['smart rename', 'suggest name', 'rename smartly', 'AI rename'],
    de: ['intelligentes umbenennen', 'namen vorschlagen', 'KI umbenennen'],
    fr: ['renommer intelligemment', 'suggérer un nom', 'renommer IA'],
    es: ['renombrar inteligentemente', 'sugerir nombre', 'renombrar IA'],
    ja: ['スマートリネーム', '名前を提案', 'AIリネーム'],
    zh: ['智能重命名', '建议名称', 'AI重命名'],
    ar: ['إعادة تسمية ذكية', 'اقتراح اسم', 'إعادة تسمية بالذكاء الاصطناعي'],
  },
  joke: {
    ru: ['шутка', 'анекдот', 'расскажи шутку', 'рассмеши', 'шутки', 'анекдоты'],
    en: ['joke', 'tell me a joke', 'funny', 'tell jokes', 'jokes'],
    de: ['witz', 'witz erzählen', 'witzig', 'witze'],
    fr: ['blague', 'raconte une blague', 'drôle', 'blagues'],
    es: ['chiste', 'cuenta un chiste', 'divertido', 'chistes'],
    ja: ['ジョーク', '面白い話', 'ジョークを言って'],
    zh: ['笑话', '讲个笑话', '有趣的', '讲笑话'],
    ar: ['نكتة', 'أخبرني بنكتة', 'مضحك', 'نكت'],
  },
  time: {
    ru: ['время', 'который час', 'сегодня', 'дата', 'какое время', 'сколько времени'],
    en: ['time', 'what time', 'today', 'date', 'what time is it', 'current time'],
    de: ['zeit', 'uhr', 'heute', 'datum', 'wie spät ist es', 'aktuelle zeit'],
    fr: ['heure', 'quelle heure', "aujourd'hui", 'date', 'quelle heure est-il'],
    es: ['hora', 'que hora', 'hoy', 'fecha', 'que hora es', 'hora actual'],
    ja: ['時間', '何時', '今日', '日付', '今何時', '現在時刻'],
    zh: ['时间', '几点', '今天', '日期', '现在几点', '当前时间'],
    ar: ['الوقت', 'كم الساعة', 'اليوم', 'التاريخ', 'كم الوقت الآن'],
  },
};

// Detect language of input
export function detectInputLanguage(text: string): string {
  const lower = text.toLowerCase();
  if (/[а-яё]/i.test(lower)) return 'ru';
  if (/[\u4e00-\u9fff]/.test(lower)) return 'zh';
  if (/[\u3040-\u309f\u30a0-\u30ff]/.test(lower)) return 'ja';
  if (/[\u0600-\u06ff]/.test(lower)) return 'ar';
  if (/\b(the|is|are|what|how|where|when|find|search|show|list|create|move|open|folder)\b/i.test(lower)) return 'en';
  if (/\b(der|die|das|ist|sind|wie|wo|was|finde|suche|zeige|erstelle|verschiebe|offne)\b/i.test(lower)) return 'de';
  if (/\b(le|la|les|est|sont|comment|ou|quoi|trouve|cherche|montre|creer|deplace|ouvre)\b/i.test(lower)) return 'fr';
  if (/\b(el|la|los|es|son|como|donde|que|busca|encuentra|muestra|crear|mover|abre)\b/i.test(lower)) return 'es';
  return 'en';
}

// Parse user input into intent + slots
export function parseIntent(input: string): ParsedIntent {
  const lang = detectInputLanguage(input);
  const lower = input.toLowerCase().trim();

  // Check each intent — find the best match (longest synonym match)
  let bestIntent = 'unknown';
  let bestScore = 0;

  for (const [intent, synonyms] of Object.entries(INTENT_SYNONYMS)) {
    const langSyns = synonyms[lang] || synonyms.en || [];
    for (const syn of langSyns) {
      if (lower.includes(syn) && syn.length > bestScore) {
        bestIntent = intent;
        bestScore = syn.length;
      }
    }
  }

  if (bestIntent !== 'unknown') {
    const slots = extractSlots(lower, bestIntent, lang);
    // Folder and file names keep the capitalisation the user typed.
    const originalSlots = extractSlots(input, bestIntent, lang);
    for (const key of ['folderName', 'destination', 'pattern']) {
      if (originalSlots[key]) slots[key] = originalSlots[key];
    }
    return {
      intent: bestIntent,
      slots,
      confidence: 0.9,
      actions: generateActions(bestIntent, lower, lang),
      originalInput: input,
    };
  }

  // Default: try to find file names in input
  return {
    intent: 'unknown',
    slots: { query: input },
    confidence: 0.3,
    actions: [],
    originalInput: input,
  };
}

// Extract slots from input
function extractSlots(text: string, intent: string, lang: string): Record<string, string> {
  const slots: Record<string, string> = {};

  // File type extraction
  const extMatch = text.match(/\.(txt|pdf|doc|docx|xls|xlsx|mp3|mp4|jpg|png|zip|rar|7z|js|ts|py|html|css|epub|djvu)/i);
  if (extMatch) slots.extension = extMatch[1].toLowerCase();

  // Size extraction
  const sizeMatch = text.match(/(\d+)\s*(мб|mb|гб|gb|кб|kb)/i);
  if (sizeMatch) slots.size = sizeMatch[1] + sizeMatch[2].toLowerCase();

  // Date extraction
  const dateMatch = text.match(/(сегодня|вчера|позавчера|на этой неделе|в этом месяце|за последн|today|yesterday|this week|this month|last week|last month)/i);
  if (dateMatch) slots.period = dateMatch[1].toLowerCase();

  // Keyword extraction for search
  if (intent === 'search' || intent === 'content_search') {
    let keywords = text;
    const removePatterns = [
      /найди|найти|ищи|где|покажи|найти|find|search|where|show|look for|где найти|найти мне|покажи мне|найди мне|найти все|покажи все|find all|show all/gi,
      /с упоминанием|содержит|где написано|в тексте|в содержимому|mentioning|containing|with text|in the text|in content|mentions|contains|упоминается|содержится/gi,
    ];
    for (const pat of removePatterns) {
      keywords = keywords.replace(pat, '');
    }
    keywords = keywords.trim();
    if (keywords) slots.query = keywords;

    // Extract file extension filter
    const extMatch = text.match(/\.(txt|pdf|doc|docx|xls|xlsx|mp3|mp4|jpg|png|zip|rar|7z|js|ts|py|html|css|epub|djvu|csv|json|xml|rtf|odt|ppt|pptx)/i);
    if (extMatch) slots.extension = extMatch[1].toLowerCase();

    // Extract folder reference
    const folderRef = text.match(/(?:в|в\s+папке|in|in\s+folder|from)\s+[«"']?([а-яёa-z0-9_\- ]+)[»"']?/i);
    if (folderRef) slots.folderName = folderRef[1].trim();

    // Extract size filter
    const sizeMatch = text.match(/(?:больше|меньше|более|менее|>|<|over|under|larger|smaller|than)\s*(\d+)\s*(мб|mb|гб|gb|кб|kb)/i);
    if (sizeMatch) {
      slots.sizeFilter = sizeMatch[1] + sizeMatch[2].toLowerCase();
    }
  }

  // Folder name extraction for create_folder
  if (intent === 'create_folder') {
    const folderPatterns = [
      /(?:создай|создать|новая?)\s+папку\s+(?:с\s+именем\s+)?[«"']?(.+?)[»"']?\s*$/i,
      /(?:create|make)\s+(?:a\s+)?folder\s+(?:called\s+|named\s+)?[«"']?(.+?)[»"']?\s*$/i,
      /папк[уа]\s+[«"']?(.+?)[»"']?\s*$/i,
    ];
    for (const pat of folderPatterns) {
      const m = text.match(pat);
      if (m) { slots.folderName = m[1].trim(); break; }
    }
  }

  // Destination extraction for move_to_folder
  if (intent === 'move_to_folder') {
    const movePatterns = [
      /(?:перемести|перенеси|скопируй)\s+(?:в|во)\s+[«"']?(.+?)[»"']?\s*$/i,
      /(?:move|copy)\s+(?:to|into)\s+[«"']?(.+?)[»"']?\s*$/i,
      /в\s+папку\s+[«"']?(.+?)[»"']?\s*$/i,
    ];
    for (const pat of movePatterns) {
      const m = text.match(pat);
      if (m) { slots.destination = m[1].trim(); break; }
    }
  }

  // Folder name extraction for open_folder
  if (intent === 'open_folder') {
    const openPatterns = [
      /(?:открой|открыть|перейди|зайди)\s+(?:в|во)\s+[«"']?(.+?)[»"']?\s*$/i,
      /(?:открой|открыть|перейди|зайди)\s+(?:папку|директорию|каталог)?\s*[«"']?(.+?)[»"']?\s*$/i,
      /(?:open|go to|navigate to)\s+(?:the\s+)?(?:folder|directory)?\s*[«"']?(.+?)[»"']?\s*$/i,
    ];
    for (const pat of openPatterns) {
      const m = text.match(pat);
      if (m) { slots.folderName = m[1].trim(); break; }
    }
  }

  // Destination extraction for move_file/copy_file
  if (intent === 'move_file' || intent === 'copy_file') {
    const movePatterns = [
      /(?:перемести|скопируй|перенеси|дублируй)\s+(?:в|во|в\s+папку)\s+[«"']?(.+?)[»"']?\s*$/i,
      /(?:move|copy)\s+(?:to|into)\s+[«"']?(.+?)[»"']?\s*$/i,
      /в\s+папку\s+[«"']?(.+?)[»"']?\s*$/i,
    ];
    for (const pat of movePatterns) {
      const m = text.match(pat);
      if (m) { slots.destination = m[1].trim(); break; }
    }
  }

  // Pattern extraction for batch_rename
  if (intent === 'batch_rename') {
    const patternPatterns = [
      /(?:по\s+шаблону|pattern|паттерн)\s+[«"']?(.+?)[»"']?\s*$/i,
      /(?:rename|переименовать)\s+(?:all|все|всё)\s+(?:by|по)\s+[«"']?(.+?)[»"']?\s*$/i,
    ];
    for (const pat of patternPatterns) {
      const m = text.match(pat);
      if (m) { slots.pattern = m[1].trim(); break; }
    }
  }

  return slots;
}

// Generate actions based on intent
function generateActions(intent: string, text: string, lang: string): AiAction[] {
  const actions: AiAction[] = [];

  switch (intent) {
    case 'search':
    case 'content_search': {
      const slots = extractSlots(text, intent, lang);
      actions.push({ type: intent === 'content_search' ? 'content_search' : 'search', params: { query: slots.query || text } });
      break;
    }
    case 'create_folder': {
      const slots = extractSlots(text, 'create_folder', lang);
      actions.push({ type: 'create_folder', params: { name: slots.folderName || '' } });
      break;
    }
    case 'move_to_folder': {
      const slots = extractSlots(text, 'move_to_folder', lang);
      actions.push({ type: 'move_to_folder', params: { destination: slots.destination || '' } });
      break;
    }
    case 'open_folder': {
      const slots = extractSlots(text, 'open_folder', lang);
      actions.push({ type: 'open_folder', params: { name: slots.folderName || '' } });
      break;
    }
    case 'group_by_type': {
      actions.push({ type: 'group_by_type', params: {} });
      break;
    }
    case 'move_file': {
      const slots = extractSlots(text, 'move_file', lang);
      actions.push({ type: 'move_file', params: { destination: slots.destination || '' } });
      break;
    }
    case 'copy_file': {
      const slots = extractSlots(text, 'copy_file', lang);
      actions.push({ type: 'copy_file', params: { destination: slots.destination || '' } });
      break;
    }
    case 'delete_file': {
      actions.push({ type: 'delete_file', params: { confirm: 'true' } });
      break;
    }
    case 'batch_rename': {
      const slots = extractSlots(text, 'batch_rename', lang);
      actions.push({ type: 'batch_rename', params: { pattern: slots.pattern || '' } });
      break;
    }
    case 'smart_rename': {
      actions.push({ type: 'smart_rename', params: {} });
      break;
    }
  }

  return actions;
}

// Get response in user's language
export function getLocalizedResponse(intent: string, lang: string, data?: Record<string, any>): string {
  const responses: Record<string, Record<string, string>> = {
    greeting: {
      ru: 'Привет! 👋 Чем могу помочь?',
      en: 'Hello! 👋 How can I help?',
      de: 'Hallo! 👋 Wie kann ich helfen?',
      fr: 'Bonjour! 👋 Comment puis-je aider?',
      es: 'Hola! 👋 En que puedo ayudar?',
      ja: 'こんにちは！ 👋 お手伝いします',
      zh: '你好！ 👋 有什么可以帮您？',
      ar: 'مرحبا! 👋 كيف يمكنني المساعدة؟',
    },
    help: {
      ru: 'Вот что я умею:\n• 🔍 Поиск файлов по имени и содержимому\n• 📊 Статистика папки\n• 📏 Большие/маленькие файлы\n• 🎵 Аудио/видео/фото\n• 📁 Навигация и открытие папок\n• ✏️ Переименование\n• 📂 Создание папок\n• 📦 Перемещение файлов\n• 📋 Копирование файлов\n• 🗑️ Удаление файлов (с отменой)\n• 🔗 Группировка по типу\n• 🌐 Перевод содержимого файлов\n• 🧠 Умное переименование\n• 💡 Умные подсказки',
      en: 'Here is what I can do:\n• 🔍 Search files by name and content\n• 📊 Folder stats\n• 📏 Large/small files\n• 🎵 Audio/video/photos\n• 📁 Navigation and open folders\n• ✏️ Rename\n• 📂 Create folders\n• 📦 Move files\n• 📋 Copy files\n• 🗑️ Delete files (with undo)\n• 🔗 Group by type\n• 🌐 Translate file content\n• 🧠 Smart rename\n• 💡 Smart suggestions',
      de: 'Hier ist was ich kann:\n• 🔍 Dateien suchen\n• 📊 Ordnerstatistik\n• 📏 Große/kleine Dateien\n• 🎵 Audio/Video/Fotos\n• 📁 Navigation\n• ✏️ Umbenennen\n• 📂 Ordner erstellen\n• 📦 Dateien verschieben\n• 📋 Dateien kopieren\n• 🗑️ Dateien löschen (mit Rückgängig)\n• 🔗 Nach Typ gruppieren\n• 🌐 Inhalt übersetzen\n• 🧠 Intelligentes Umbenennen',
      fr: 'Voici ce que je peux faire:\n• 🔍 Rechercher des fichiers\n• 📊 Statistiques\n• 📏 Grands/petits fichiers\n• 🎵 Audio/video/photos\n• 📁 Navigation\n• ✏️ Renommer\n• 📂 Creer des dossiers\n• 📦 Deplacer des fichiers\n• 📋 Copier des fichiers\n• 🗑️ Supprimer des fichiers (avec annulation)\n• 🔗 Grouper par type\n• 🌐 Traduire le contenu\n• 🧠 Renommer intelligemment',
      es: 'Esto es lo que puedo hacer:\n• 🔍 Buscar archivos\n• 📊 Estadisticas\n• 📏 Archivos grandes/pequenos\n• 🎵 Audio/video/fotos\n• 📁 Navegacion\n• ✏️ Renombrar\n• 📂 Crear carpetas\n• 📦 Mover archivos\n• 📋 Copiar archivos\n• 🗑️ Eliminar archivos (con deshacer)\n• 🔗 Agrupar por tipo\n• 🌐 Traducir contenido\n• 🧠 Renombrar inteligentemente',
      ja: 'できること:\n• 🔍 ファイル検索\n• 📊 フォルダ統計\n• 📏 大きい/小さいファイル\n• 🎵 オーディオ/ビデオ/写真\n• 📁 ナビゲーション\n• ✏️ リネーム\n• 📂 フォルダ作成\n• 📦 ファイル移動\n• 📋 ファイルコピー\n• 🗑️ ファイル削除（元に戻せる）\n• 🔗 タイプ別グループ化\n• 🌐 コンテンツ翻訳\n• 🧠 スマートリネーム',
      zh: '我能做什么:\n• 🔍 搜索文件\n• 📊 文件夹统计\n• 📏 大/小文件\n• 🎵 音频/视频/照片\n• 📁 导航\n• ✏️ 重命名\n• 📂 创建文件夹\n• 📦 移动文件\n• 📋 复制文件\n• 🗑️ 删除文件（可撤销）\n• 🔗 按类型分组\n• 🌐 翻译文件内容\n• 🧠 智能重命名',
      ar: 'ما يمكنني فعله:\n• 🔍 البحث عن ملفات\n• 📊 إحصائيات المجلد\n• 📏 ملفات كبيرة/صغيرة\n• 🎵 صوتيات/فيديو/صور\n• 📁 التنقل\n• ✏️ إعادة تسمية\n• 📂 إنشاء مجلدات\n• 📦 نقل ملفات\n• 📋 نسخ ملفات\n• 🗑️ حذف ملفات (مع التراجع)\n• 🔗 تجميع حسب النوع\n• 🌐 ترجمة المحتوى\n• 🧠 إعادة تسمية ذكية',
    },
  };

  return responses[intent]?.[lang] || responses[intent]?.['en'] || '';
}

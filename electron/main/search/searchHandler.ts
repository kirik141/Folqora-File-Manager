import { ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import fsAsync from 'fs/promises';
import { applyFilters, type SearchFilters } from './filterEngine';
import { generateSnippet } from './snippetGenerator';
import { startIndexing, stopIndexing, getIsIndexing } from './backgroundIndexer';
import { searchByName as storeSearchByName, searchByContent as storeSearchByContent, searchByDescription as storeSearchByDescription, searchDevice as storeSearchDevice, getFileContent, searchFilesystem, cancelActiveSearch, setSearchStreamCallback } from '../indexStore';
import { suggestSimilarFiles } from './fileSuggester';
import { levenshtein } from './levenshtein';
import { validatePath, sanitizeInput, sendToRenderer } from '../utils';
import { semanticSearch } from './semanticSearch';
import { isWSearchAvailable, searchByNameViaWSearch } from './wsearch';

// Cross-language search translations
const FILE_TRANSLATIONS: Record<string, string[]> = {
  // Documents
  'document': ['документ', '文件', 'dokument', 'documento'],
  'text': ['текст', '文本', 'text', 'texto'],
  'report': ['отчёт', 'отчет', '报告', 'bericht', 'informe'],
  'letter': ['письмо', '信', 'brief', 'carta'],
  'resume': ['резюме', '简历', 'lebenslauf', 'cv'],
  'invoice': ['счёт', 'счет', '发票', 'rechnung', 'factura'],
  'contract': ['договор', '合同', 'vertrag', 'contrato'],
  'certificate': ['сертификат', '证书', 'zertifikat', 'certificado'],
  'diploma': ['диплом', '文凭', 'diplom', 'diploma'],
  'presentation': ['презентация', 'презентации', 'презентацию', 'презентаций', 'präsentation', 'presentación', 'présentation'],
  'spreadsheet': ['таблица', 'таблицу', 'таблиц', 'tabelle', 'hoja de cálculo', 'tableur'],
  'archive': ['архив', 'архива', 'архиве', 'archiv', 'archivo', 'archive'],
  'database': ['база данных', 'базы данных', 'базу данных', 'datenbank', 'base de datos', 'base de données'],
  'form': ['форма', 'бланк', 'форму', 'formular', 'formulario', 'formulaire'],
  'application': ['заявление', 'заявления', 'заявление', 'antrag', 'solicitud', 'demande'],
  'practice': ['практика', 'практики', 'практику', 'praktikum', 'práctica', 'stage'],
  'protocol': ['протокол', 'протокола', 'протоколу', 'protokoll', 'protocolo', 'protocole'],
  'order': ['приказ', 'приказа', 'приказу', 'befehl', 'orden', 'ordre'],
  'statement': ['заявление', 'заявления', 'ausweis', 'declaración', 'déclaration'],
  'note': ['заметка', 'заметки', 'заметку', 'notiz', 'nota', 'note'],

  // Media
  'photo': ['фото', 'фото', 'фотография', 'фотографии', 'фотографию', 'foto', 'photo', 'bild'],
  'image': ['изображение', 'изображения', 'изображению', 'bild', 'imagen', 'image'],
  'video': ['видео', '视频', 'video', 'vidéo'],
  'music': ['музыка', '音乐', 'musik', 'música', 'musique'],
  'audio': ['аудио', '音频', 'audio', 'sonido'],
  'song': ['песня', '歌曲', 'lied', 'canción'],
  'movie': ['фильм', '电影', 'film', 'películа'],
  'album': ['альбом', '专辑', 'album', 'álbum'],

  // Windows folders
  'desktop': ['рабочий стол', 'рабочего стола', 'рабочему столу', '桌面', 'schreibtisch', 'escritorio', 'bureau'],
  'documents': ['документы', 'документов', 'документам', '文档', 'dokumente', 'documentos', 'documents'],
  'downloads': ['загрузки', 'загрузок', 'загрузкам', '下载', 'downloads', 'descargas'],
  'pictures': ['изображения', 'изображений', 'изображениям', 'картинки', 'bilder', 'imágenes', 'images'],
  'videos': ['видео', 'видео', 'videos', 'vidéos'],
  'favorites': ['избранное', 'избранного', 'избранному', '收藏夹', 'favoriten', 'favoritos', 'favoris'],
  'music_folder': ['музыка', 'музыки', 'музыку', 'musik', 'música'],

  // System folders
  'system': ['система', '系统', 'system', 'système', 'sistema'],
  'windows': ['виндовс', 'windows'],
  'program files': ['программы', '程序文件', 'programme', 'archivos de programa'],
  'appdata': ['данные приложений', '应用数据', 'appdata', 'datos de aplicación'],
  'temp': ['временный', '临时', 'temporär', 'temporal', 'temporaire'],
  'backup': ['резервная копия', '备份', 'sicherung', 'copia de seguridad', 'sauvegarde'],
  'recycle bin': ['корзина', '回收站', 'papierkorb', 'papelera', 'corbeille'],

  // Work folders
  'project': ['проект', 'проекта', 'проекту', 'проекте', '项目', 'projekt', 'proyecto', 'projet'],
  'work': ['работа', 'работы', 'работе', 'работу', 'arbeit', 'trabajo', 'travail'],
  'study': ['учёба', 'учеба', 'учёбы', 'учебы', '学习', 'studium', 'estudio'],
  'game': ['игра', 'игры', 'игре', 'игру', '游戏', 'spiel', 'juego', 'jeu'],
  'school': ['школа', 'школы', 'школу', 'школе', '学校', 'schule', 'escuela', 'école'],
  'university': ['университет', 'университета', 'университету', 'универ', '大学', 'universität', 'universidad'],
  'meeting': ['встреча', 'встречи', 'встречу', 'совещание', 'совещания', 'встречу', 'treffen', 'reunión', 'réunion'],
  'task': ['задача', 'задачи', 'задачу', 'задание', 'задания', 'aufgabe', 'tarea', 'tâche'],

  // Common file names
  'new': ['новый', 'новая', 'новое', 'neu', 'nuevo', 'nouveau'],
  'old': ['старый', 'старая', 'старое', 'alt', 'viejo', 'ancien'],
  'copy': ['копия', 'копии', 'kopie', 'copia', 'copie'],
  'final': ['финальный', 'финальная', 'final', 'finale'],
  'draft': ['черновик', 'черновика', 'entwurf', 'borrador', 'brouillon'],
  'template': ['шаблон', 'шаблона', 'vorlage', 'plantilla', 'modèle'],
  'test': ['тест', 'теста', 'test', 'prueba'],
  'demo': ['демо', 'демонстрация', 'demo', 'demostración', 'démo'],
  'sample': ['пример', 'примера', 'beispiel', 'ejemplo', 'exemple'],

  // Time-related
  'today': ['сегодня', 'heute', 'hoy', "aujourd'hui"],
  'yesterday': ['вчера', 'gestern', 'ayer', 'hier'],
  'week': ['неделя', 'недели', 'неделю', 'неделе', 'woche', 'semana', 'semaine'],
  'month': ['месяц', 'месяца', 'месяцу', 'месяце', 'monat', 'mes', 'mois'],
  'year': ['год', 'года', 'году', 'годе', 'jahr', 'año', 'an'],

  // Months
  'january': ['январь', 'января', 'январе', 'январю', 'januar', 'enero', 'janvier'],
  'february': ['февраль', 'февраля', 'феврале', 'февралю', 'februar', 'febrero', 'février'],
  'march': ['март', 'марта', 'марте', 'марту', 'märz', 'marzo', 'mars'],
  'april': ['апрель', 'апреля', 'апреле', 'апрелю', 'april', 'abril', 'avril'],
  'may': ['май', 'мая', 'мае', 'маю', 'mai', 'mayo', 'mai'],
  'june': ['июнь', 'июня', 'июне', 'июню', 'juni', 'junio', 'juin'],
  'july': ['июль', 'июля', 'июле', 'июлю', 'juli', 'julio', 'juillet'],
  'august': ['август', 'августа', 'августе', 'августу', 'august', 'agosto', 'août'],
  'september': ['сентябрь', 'сентября', 'сентябре', 'сентябрю', 'september', 'septiembre', 'septembre'],
  'october': ['октябрь', 'октября', 'октябре', 'октябрю', 'oktober', 'octubre', 'octobre'],
  'november': ['ноябрь', 'ноября', 'ноябре', 'ноябрю', 'november', 'noviembre', 'novembre'],
  'december': ['декабрь', 'декабря', 'декабре', 'декабрю', 'dezember', 'diciembre', 'décembre'],
};

/**
 * Translate search query to multiple languages
 * Checks each word of the query against translation dictionaries
 */
function translateSearchQuery(query: string): string[] {
  const lower = query.toLowerCase().trim()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')  // Remove punctuation before splitting
    .replace(/\s+/g, ' ')
    .trim();
  const words = lower.split(/\s+/).filter(w => w.length > 0);
  const translations: string[] = [lower];
  
  // Build a reverse lookup: translation -> english key
  const reverseLookup = new Map<string, string>();
  for (const [english, transList] of Object.entries(FILE_TRANSLATIONS)) {
    reverseLookup.set(english.toLowerCase(), english);
    for (const t of transList) {
      reverseLookup.set(t.toLowerCase(), english);
    }
  }
  
  for (const word of words) {
    const englishKey = reverseLookup.get(word);
    if (englishKey) {
      const transList = FILE_TRANSLATIONS[englishKey];
      if (transList) {
        if (!translations.includes(englishKey.toLowerCase())) translations.push(englishKey.toLowerCase());
        for (const t of transList) {
          const tl = t.toLowerCase();
          if (tl !== word && !translations.includes(tl)) {
            translations.push(tl);
          }
        }
      }
    }
  }
  
  // Limit to 15 translations max for performance
  return [...new Set(translations)].slice(0, 15);
}

// Number of the live name scan that is allowed to send results. A new search
// or a cancel raises it, and older scans stop at once.
let nameScanSeq = 0;

/** Stop the live disk scan (called when a new search starts or the user cancels). */
export function cancelLiveNameScan(): void {
  nameScanSeq++;
}

export function registerSearchHandlers() {
  // Unified search handler with incremental results
  ipcMain.handle('search:execute', async (_e, params: {
    query: string;
    mode: string;
    rootPath?: string;
    searchPath?: string;
    deviceWide?: boolean;
    filters?: SearchFilters;
  }) => {
    try {
      const { query, mode, rootPath, searchPath, deviceWide, filters } = params;
      const sanitizedQuery = sanitizeInput(query);
      if (!sanitizedQuery || sanitizedQuery.length < 2) return { results: [], correction: null };

      // Cancel any previous in-flight filesystem search
      cancelActiveSearch();
      const scanSeq = ++nameScanSeq;

    let results: any[] = [];
    let lastSentCount = 0;
    let searchTimedOut = false;
    const SEARCH_TIMEOUT = 120000; // 2 minute timeout for filesystem search

    const sendIncremental = () => {
      if (results.length > lastSentCount) {
        sendToRenderer('search:results', results.slice(lastSentCount));
        lastSentCount = results.length;
      }
    };

    // Streaming callback: send results to renderer as filesystem search finds them
    setSearchStreamCallback((newResults: any[]) => {
      sendToRenderer('search:results', newResults);
    });

    try {
    if (mode === 'name') {
      // Name search: search with the original query only (no translations — they cause false positives)
      // Then scan filesystem for additional results (streaming)

      // Get results from index (fast) — use original query, NOT translations
      try {
        const idxResults = storeSearchByName(sanitizedQuery, deviceWide ? undefined : rootPath);
        const seenPaths = new Set(results.map((r) => r.path));
        for (const r of idxResults) {
          if (!seenPaths.has(r.path)) { seenPaths.add(r.path); results.push(r); }
        }
        sendIncremental(); // Show indexed results immediately
      } catch {}

      // Windows Search index: faster than walking the disk. Merge its hits
      // before the live scan, so indexed files show up at once.
      try {
        if (isWSearchAvailable()) {
          const ws = await searchByNameViaWSearch(sanitizedQuery, 200);
          const seenPaths = new Set(results.map((r) => r.path));
          for (const r of ws) {
            if (!r.path || seenPaths.has(r.path)) continue;
            seenPaths.add(r.path);
            results.push(r);
          }
          sendIncremental();
        }
      } catch {}

      // Then scan the disk for additional results. Results stream to the window
      // as soon as they are found. The current folder is scanned first.
      try {
        const live = await scanAllDrivesForName(sanitizedQuery, (newResults) => {
          if (scanSeq !== nameScanSeq) return;
          sendToRenderer('search:results', newResults);
        }, {
          searchPath: searchPath || rootPath,
          deviceWide,
          isCancelled: () => scanSeq !== nameScanSeq,
        });
        searchTimedOut = live.timedOut;
        const seenPaths = new Set(results.map((r) => r.path));
        for (const r of live.results) {
          if (!seenPaths.has(r.path)) { seenPaths.add(r.path); results.push(r); }
        }
      } catch {}
      
      sendIncremental();
    } else if (mode === 'content') {
      // Content search: only search indexed content (no filesystem scan)
      try {
        results = await storeSearchByContent(sanitizedQuery, deviceWide ? undefined : searchPath || rootPath);
      } catch {}
      sendIncremental();
    } else {
      try {
        results = await storeSearchByDescription(sanitizedQuery);
      } catch {}
      // Content index may be empty (nothing was indexed yet). Then look at the
      // file names on disk, so a file that is really there is still found.
      if (results.length === 0) {
        try {
          const live = await scanAllDrivesForName(sanitizedQuery, (newResults) => {
            if (scanSeq !== nameScanSeq) return;
            sendToRenderer('search:results', newResults);
          }, {
            searchPath: searchPath || rootPath,
            deviceWide,
            isCancelled: () => scanSeq !== nameScanSeq,
          });
          searchTimedOut = live.timedOut;
          results = live.results;
        } catch {}
      }
      sendIncremental();
    }
    } finally {
      setSearchStreamCallback(null);
    }

    // Apply filters
    if (filters && Object.keys(filters).length > 0) {
      results = applyFilters(results, filters);
    }

    // Generate snippets only for top results (performance limit)
    if (mode !== 'name') {
      const snippetLimit = Math.min(results.length, 50);
      for (let i = 0; i < snippetLimit; i++) {
        const result = results[i];
        if (!result.snippet && result.path) {
          try {
            const content = getFileContent(result.path);
            if (content) {
              result.snippet = generateSnippet(content, sanitizedQuery);
            }
          } catch {}
        }
      }
    }

    // Always suggest related files (for name search mode)
    let suggestions: string[] = [];
    if (mode === 'name') {
      try {
        // Build candidate pool from the actual results we already have.
        // NOTE: do NOT call storeSearchByName('', ...) — an empty query matches
        // every filename via String.includes('') and forces a full 200-file scan
        // with irrelevant suggestions.
        const indexFiles = results.map((r: any) => ({ name: r.name, path: r.path }));
        const found = suggestSimilarFiles(sanitizedQuery, indexFiles);
        // Filter out files already in results
        const resultPaths = new Set(results.map((r: any) => r.path));
        const related = found.filter((s: { path: string }) => !resultPaths.has(s.path));
        if (related.length > 0) {
          suggestions = related.map((s: { name: string }) => s.name);
        }
      } catch {}
    }

    return { results, suggestions, timedOut: searchTimedOut };
    } catch (err) {
      console.error('[Search] Handler error:', err);
      return { results: [], suggestions: [], timedOut: false };
    }
  });

  // Cancel an in-flight search so the disk scan stops at once.
  ipcMain.handle('search:cancel', () => {
    cancelActiveSearch();
    cancelLiveNameScan();
    return true;
  });

  // Background indexing
  ipcMain.handle('search:startIndexing', async (_e, rootPath: string) => {
    if (!validatePath(rootPath)) throw new Error('Invalid path');
    sendToRenderer('index-progress', { current: 0, total: 0, currentFile: '', status: 'running' });
    await startIndexing(rootPath, (progress) => {
      sendToRenderer('index-progress', progress);
    });
  });

  ipcMain.handle('search:stopIndexing', () => {
    stopIndexing();
  });

  ipcMain.handle('search:isIndexing', () => {
    return getIsIndexing();
  });

  // Name search (backward compatible) — only searches file names from index
  ipcMain.handle('search:name', async (_e, query: string, rootPath?: string) => {
    const sanitizedQuery = sanitizeInput(query);
    if (!sanitizedQuery || sanitizedQuery.length < 2) return [];
    if (rootPath && !validatePath(rootPath)) throw new Error('Invalid path');
    cancelActiveSearch();
    nameScanSeq++;
    // Name search: ONLY use indexed results. No filesystem scanning.
    return storeSearchByName(sanitizedQuery, rootPath);
  });

  // Content search (backward compatible)
  ipcMain.handle('search:content', async (_e, query: string, searchPath: string) => {
    const sanitizedQuery = sanitizeInput(query);
    if (!sanitizedQuery) return [];
    // Guard: without a real searchPath, path.resolve('') returns process.cwd()
    // (the app install dir), which would scan unrelated system files.
    if (!searchPath || !searchPath.trim()) return [];
    if (!validatePath(searchPath)) throw new Error('Invalid path');
    const indexed = await storeSearchByContent(sanitizedQuery, searchPath);
    const fsResults = await searchFilesystem(sanitizedQuery, searchPath);
    const seen = new Set<string>();
    const merged = [...indexed];
    for (const r of fsResults) {
      if (!seen.has(r.path)) { seen.add(r.path); merged.push(r); }
    }
    return merged;
  });

  // Description search: semantic ranking over the index, with the older
  // keyword search as a fallback when the index is empty.
  ipcMain.handle('search:description', async (_e, query: string, rootPath?: string) => {
    const sanitizedQuery = sanitizeInput(query);
    if (!sanitizedQuery) return [];
    if (rootPath && !validatePath(rootPath)) throw new Error('Invalid path');
    let semantic: Awaited<ReturnType<typeof semanticSearch>> = [];
    try { semantic = await semanticSearch(sanitizedQuery); } catch (err) { console.error('[Search] Semantic failed:', err); }
    if (semantic.length > 0) {
      if (rootPath) {
        const root = path.resolve(rootPath);
        const scoped = semantic.filter((r) => path.resolve(r.path).startsWith(root));
        if (scoped.length > 0) return scoped;
      } else {
        return semantic;
      }
    }
    return await storeSearchByDescription(sanitizedQuery);
  });

  // Device-wide search (backward compatible) — only uses indexed results
  ipcMain.handle('search:device', async (_e, query: string) => {
    const sanitizedQuery = sanitizeInput(query);
    if (!sanitizedQuery) return [];
    cancelActiveSearch();
    return await storeSearchDevice(sanitizedQuery);
  });
}

// Folders that hold no user files, or that can form loops (junctions).
// Skipping them keeps the scan fast and prevents endless recursion.
const SCAN_SKIP_DIRS = new Set([
  '$recycle.bin', 'system volume information', '$winreagent', '$extend',
  'recovery', 'perflogs', 'msocache', 'config.msi', '$windows.~bt', '$windows.~ws',
  'windows', 'programdata', 'program files', 'program files (x86)', 'appdata',
  'node_modules', '.git', '.svn', '__pycache__', '.venv', 'venv', '.cache',
  'documents and settings', 'application data', 'local settings', 'temporary internet files',
]);

const SCAN_MAX_RESULTS = 2000;
const SCAN_TIME_LIMIT_MS = 45000;
const SCAN_CONCURRENCY = 24;

// Scan the disk for files AND folders that match the query by name.
// The current folder is scanned first and every result is sent at once, so the
// file the user looks for shows up without waiting for the whole disk.
async function scanAllDrivesForName(
  query: string,
  onResults?: (results: any[]) => void,
  opts?: { searchPath?: string; deviceWide?: boolean; isCancelled?: () => boolean },
): Promise<{ results: any[]; timedOut: boolean }> {
  const q = query.toLowerCase().trim();
  if (q.length === 0) return { results: [], timedOut: false };

  const deviceWide = opts?.deviceWide !== false;
  const isCancelled = opts?.isCancelled || (() => false);
  const results: any[] = [];
  const seenPaths = new Set<string>();
  const visitedDirs = new Set<string>();
  const queue: string[] = [];
  const deadline = Date.now() + SCAN_TIME_LIMIT_MS;
  let timedOut = false;

  const MIN_PREFIX = Math.min(6, q.length);
  const prefix = q.slice(0, MIN_PREFIX);

  function calculateRelevance(nameLower: string): number {
    const nameNoExt = nameLower.replace(/\.[^.]+$/, '');
    if (nameLower === q || nameNoExt === q) return 100;
    if (nameLower.startsWith(q) || nameNoExt.startsWith(q)) return 95;
    if (nameLower.endsWith(q) || nameNoExt.endsWith(q)) return 90;
    if (nameLower.includes(q) || nameNoExt.includes(q)) return 85;
    if (q.length >= 5) {
      const words = nameNoExt.split(/[\s_\-.,;]+/).filter(w => w.length >= 3);
      for (const w of words) {
        if (w.slice(0, MIN_PREFIX) === prefix) return 60;
        for (let i = 1; i <= w.length - MIN_PREFIX; i++) {
          if (w.slice(i, i + MIN_PREFIX) === prefix) return 60;
        }
      }
    }
    return 0;
  }

  const enqueue = (dirPath: string) => {
    let resolved: string;
    try { resolved = path.resolve(dirPath); } catch { return; }
    const key = resolved.toLowerCase();
    if (visitedDirs.has(key)) return;
    visitedDirs.add(key);
    queue.push(resolved);
  };

  const isDirCandidate = (dirPath: string): boolean => {
    try {
      const st = fs.statSync(dirPath);
      return st.isDirectory();
    } catch { return false; }
  };

  // Where to look. Current folder first, then the user profile, then all drives.
  const startDir = opts?.searchPath || '';
  if (startDir && isDirCandidate(startDir)) enqueue(startDir);

  if (deviceWide) {
    if (process.env.USERPROFILE && isDirCandidate(process.env.USERPROFILE)) enqueue(process.env.USERPROFILE);
    for (let c = 67; c <= 90; c++) {
      const d = String.fromCharCode(c) + ':\\';
      try { if (fs.existsSync(d)) enqueue(d); } catch {}
    }
  }

  const stopped = () => isCancelled() || results.length >= SCAN_MAX_RESULTS || Date.now() > deadline;

  async function processDir(dirPath: string): Promise<void> {
    if (stopped()) return;
    let entries;
    try { entries = await fsAsync.readdir(dirPath, { withFileTypes: true }); } catch { return; }

    const found: any[] = [];
    for (const entry of entries) {
      if (stopped()) break;
      const name = entry.name;
      const nameLower = name.toLowerCase();
      const isSymlink = entry.isSymbolicLink();
      const isDir = entry.isDirectory() && !isSymlink;

      if (isDir && !SCAN_SKIP_DIRS.has(nameLower) && !name.startsWith('.')) {
        // The visited set breaks junction and symlink loops.
        enqueue(path.join(dirPath, name));
      }

      const relevance = calculateRelevance(nameLower);
      if (relevance === 0) continue;
      const fp = path.join(dirPath, name);
      if (seenPaths.has(fp)) continue;

      if (isDir) {
        seenPaths.add(fp);
        found.push({ path: fp, name, extension: '', size: 0, modified: 0, relevance, snippet: '' });
      } else if (entry.isFile() || isSymlink) {
        try {
          const stat = await fsAsync.stat(fp);
          if (!stat.isDirectory()) {
            seenPaths.add(fp);
            found.push({ path: fp, name, extension: path.extname(name), size: stat.size, modified: Math.floor(stat.mtimeMs), relevance, snippet: '' });
          }
        } catch {}
      }
    }

    if (found.length > 0) {
      for (const r of found) { r.id = 300000 + results.length; results.push(r); }
      if (onResults) onResults(found);
    }
  }

  while (queue.length > 0 && !stopped()) {
    const batch = queue.splice(0, SCAN_CONCURRENCY);
    await Promise.all(batch.map((dir) => processDir(dir)));
    // Let the window and IPC breathe between batches.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  if (!isCancelled() && results.length < SCAN_MAX_RESULTS && Date.now() > deadline) timedOut = true;

  results.sort((a: any, b: any) => b.relevance - a.relevance);
  return { results, timedOut };
}

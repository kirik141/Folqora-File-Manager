import fs from 'fs';
import fsAsync from 'fs/promises';
import path from 'path';
import { app } from 'electron';
import { buildBM25ScoresFromTokens, tokenize, stemTokens, filterStopWords } from './tokenizer';
import { levenshtein } from './search/levenshtein';

// Lazy-load pdf-parse to avoid startup errors
let pdfParse: ((buffer: Buffer) => Promise<{ text: string }>) | null = null;
function getPdfParse() {
  if (pdfParse === null) {
    try { pdfParse = require('pdf-parse'); } catch { pdfParse = (() => Promise.resolve({ text: '' })) as any; }
  }
  return pdfParse;
}

export interface IndexedFile {
  path: string;
  name: string;
  ext: string;
  size: number;
  modified: number;
  content: string;
  rootPath: string;
}

let index: IndexedFile[] = [];
let indexDir = '';

// ===== КЭШ ТОКЕНИЗИРОВАННЫХ ДОКУМЕНТОВ =====
// Предотвращает повторную токенизацию всех документов при каждом BM25-запросе.
// Инвалидируется при изменении индекса.
let _tokenizedCache: Map<string, string[]> | null = null;

function getTokensForDoc(filePath: string, content: string): string[] {
  if (!_tokenizedCache) _tokenizedCache = new Map();
  let tokens = _tokenizedCache.get(filePath);
  if (!tokens) {
    tokens = stemTokens(tokenize(content));
    _tokenizedCache.set(filePath, tokens);
  }
  return tokens;
}

function invalidateTokenCache(): void {
  _tokenizedCache = null;
  _lowerCache.clear();
}

// ===== КЭШ ТЕКСТА В НИЖНЕМ РЕГИСТРЕ =====
// Поиск сравнивает текст без учёта регистра. Приводим текст один раз,
// а не на каждый запрос.
const _lowerCache = new Map<string, string>();

function getLowerContent(filePath: string, content: string): string {
  let cached = _lowerCache.get(filePath);
  if (cached === undefined) {
    cached = content.toLowerCase();
    _lowerCache.set(filePath, cached);
  }
  return cached;
}

export function initIndex(): void {
  indexDir = app.getPath('userData');
  let indexPath = path.join(indexDir, 'file-index.json');
  // Fallback: if the file was renamed to .bak during a previous failed migration
  if (!fs.existsSync(indexPath)) {
    const bakPath = indexPath + '.bak';
    if (fs.existsSync(bakPath)) {
      indexPath = bakPath;
      console.log('[Index] Found backup index file');
    }
  }
  try {
    if (fs.existsSync(indexPath)) {
      const raw = fs.readFileSync(indexPath, 'utf-8');
      index = JSON.parse(raw);
      console.log(`[Index] Loaded ${index.length} files from index`);
    }
  } catch (e) { console.error('[Index] Failed to load:', e); index = []; }
}

export async function saveIndex(): Promise<void> {
  if (!indexDir) return;
  const indexPath = path.join(indexDir, 'file-index.json');
  // Write asynchronously so large indexes don't freeze the UI thread.
  // Write to a temp file first, then rename, to avoid a half-written index
  // if the process is killed mid-write.
  const tmpPath = indexPath + '.tmp';
  try {
    await fsAsync.writeFile(tmpPath, JSON.stringify(index), 'utf-8');
    await fsAsync.rename(tmpPath, indexPath);
    console.log(`[Index] Saved ${index.length} files`);
  } catch (e) {
    console.error('[Index] Failed to save:', e);
    try { await fsAsync.unlink(tmpPath); } catch {}
  }
}

export function getIndexLength(): number { return index.length; }

/** Copy of the index rows, for the semantic search engine. */
export function getIndexedDocs(): IndexedFile[] { return [...index]; }

export function addToFileIndex(file: IndexedFile): void {
  invalidateTokenCache();
  searchCache.clear();
  const existing = index.findIndex((f) => f.path === file.path);
  if (existing >= 0) index[existing] = file;
  else index.push(file);
}

export function clearIndexForRoot(rootPath: string): void {
  invalidateTokenCache();
  searchCache.clear();
  const resolved = path.resolve(rootPath);
  index = index.filter((f) => f.rootPath !== resolved);
}



// ===== SEARCH CACHE =====
const SEARCH_CACHE_TTL = 30000; // 30 seconds
const searchCache = new Map<string, { results: any[]; timestamp: number }>();

function getCacheKey(query: string, rootPath?: string): string {
  return `${query}|${rootPath || ''}`;
}

function getCachedResults(key: string): any[] | null {
  const entry = searchCache.get(key);
  if (entry && Date.now() - entry.timestamp < SEARCH_CACHE_TTL) {
    return entry.results;
  }
  searchCache.delete(key);
  return null;
}

function setCachedResults(key: string, results: any[]): void {
  if (searchCache.size > 100) {
    const oldest = searchCache.keys().next().value;
    if (oldest !== undefined) searchCache.delete(oldest);
  }
  searchCache.set(key, { results, timestamp: Date.now() });
}

function searchByNameMatch(pool: IndexedFile[], query: string): any[] {
  const q = query.toLowerCase().trim();
  if (q.length === 0) return [];
  const results: any[] = [];
  const MAX_RESULTS = 500;

  // For word-prefix matching: minimum shared prefix length
  const MIN_PREFIX = Math.min(6, q.length);

  for (const file of pool) {
    if (results.length >= MAX_RESULTS) break;
    
    const nameLower = file.name.toLowerCase();
    const nameNoExt = nameLower.replace(/\.[^.]+$/, '');

    let relevance = -1;

    // EXACT MATCH (100)
    if (nameLower === q || nameNoExt === q) {
      relevance = 100;
    }
    // NAME STARTS WITH QUERY (95)
    else if (nameLower.startsWith(q) || nameNoExt.startsWith(q)) {
      relevance = 95;
    }
    // NAME ENDS WITH QUERY (90)
    else if (nameLower.endsWith(q) || nameNoExt.endsWith(q)) {
      relevance = 90;
    }
    // QUERY IS SUBSTRING (85)
    else if (nameLower.includes(q) || nameNoExt.includes(q)) {
      relevance = 85;
    }
    // WORD PREFIX MATCH (60) — query prefix matches word or any part of compound word
    else if (q.length >= 5) {
      const words = nameNoExt.split(/[\s_\-.,;]+/).filter(w => w.length >= 3);
      const prefix = q.slice(0, MIN_PREFIX);
      for (const w of words) {
        // Direct prefix match
        if (w.slice(0, MIN_PREFIX) === prefix) { relevance = 60; break; }
        // Check if any part of compound word starts with prefix (e.g. плавпрактики → практики → практ)
        if (w.length > MIN_PREFIX) {
          for (let i = 1; i <= w.length - MIN_PREFIX; i++) {
            if (w.slice(i, i + MIN_PREFIX) === prefix) { relevance = 60; break; }
          }
          if (relevance === 60) break;
        }
      }
    }

    if (relevance === -1) continue;

    results.push({
      id: results.length, path: file.path, name: file.name, size: file.size,
      modified: file.modified, extension: file.ext, relevance, snippet: '',
    });
  }

  results.sort((a: any, b: any) => b.relevance - a.relevance);
  return results.slice(0, MAX_RESULTS);
}

async function searchByBm25(pool: IndexedFile[], query: string): Promise<any[]> {
  const queryLower = query.toLowerCase().trim();
  const allQueryWords = queryLower.split(/\s+/).filter(w => w.length > 0);
  if (allQueryWords.length === 0) return [];

  // Filter stop words — only meaningful words for content matching
  const meaningfulWords = filterStopWords(allQueryWords);
  const searchWords = meaningfulWords.length > 0 ? meaningfulWords : allQueryWords;

  // For filename matching: use meaningful words only (not stop words)
  const nameWords = searchWords;

  // Run BM25 on all documents with content — use ONLY meaningful words (no stop words)
  const filesWithContent = pool.filter((f) => f.content && f.content.length > 0);
  let bm25Scores = new Map<string, number>();
  if (filesWithContent.length > 0) {
    try {
      const docs = filesWithContent.map((f) => ({ id: f.path, tokens: getTokensForDoc(f.path, f.content) }));
      // Pass meaningful words only — stop words should not affect BM25 scoring
      bm25Scores = buildBM25ScoresFromTokens(docs, searchWords.join(' '));
    } catch {}
  }

  const results: any[] = [];

  const MAX_RESULTS = 200;
  let processedCount = 0;
  const YIELD_INTERVAL = 100;

  for (const file of pool) {
    if (results.length >= MAX_RESULTS) break;
    
    const nameLower = file.name.toLowerCase();
    const nameNoExt = nameLower.replace(/\.[^.]+$/, '');

    // Filename matching — use ALL words (stop words in filenames are valid)
    const nameMatchExact = nameLower === queryLower || nameNoExt === queryLower;
    const nameMatchStartsWith = nameLower.startsWith(queryLower) || nameNoExt.startsWith(queryLower);
    const nameMatchAnyWord = allQueryWords.some(w => nameNoExt.includes(w));
    const nameMatchAllWords = allQueryWords.length > 1 && allQueryWords.every(w => nameNoExt.includes(w));
    const nameMatchFull = nameLower.includes(queryLower) || nameNoExt.includes(queryLower);
    const bm25Score = bm25Scores.get(file.path) || 0;

    // Content matching — phrase search first, then all keywords
    let phraseMatchInContent = false;
    let allWordsNearby = false;
    let contentHits = 0;

    if (file.content) {
      const lower = getLowerContent(file.path, file.content);

      // 1. Exact phrase match (highest priority)
      if (lower.includes(queryLower)) {
        phraseMatchInContent = true;
        contentHits = searchWords.length * 2;
      } else {
        // 2. All meaningful words nearby (within 300 chars of each other)
        if (searchWords.length > 1) {
          let foundAllNearby = false;
          // Try each word as starting point
          for (const firstWord of searchWords) {
            let idx = lower.indexOf(firstWord);
            while (idx !== -1 && !foundAllNearby) {
              const windowEnd = idx + 300;
              // Check all OTHER meaningful words are nearby
              const allOtherNear = searchWords.every((w) => {
                if (w === firstWord) return true;
                const wIdx = lower.indexOf(w, idx);
                return wIdx !== -1 && wIdx <= windowEnd;
              });
              if (allOtherNear) {
                foundAllNearby = true;
                break;
              }
              idx = lower.indexOf(firstWord, idx + 1);
            }
            if (foundAllNearby) break;
          }
          if (foundAllNearby) {
            allWordsNearby = true;
            contentHits = searchWords.length;
          }
        }

        // 3. Count individual word matches (require ALL words for relevance)
        if (!allWordsNearby) {
          let hits = 0;
          for (const w of searchWords) {
            if (w.length < 2) continue;
            if (lower.includes(w)) hits++;
          }
          // Only count as content match if ALL meaningful words found
          if (hits >= searchWords.length) {
            contentHits = hits;
          }
        }
      }
    }

    // Skip files with no match at all
    if (bm25Score === 0 && contentHits === 0 && !nameMatchAnyWord) continue;

    let relevance = -1;

    // Filename matches (highest) — use meaningful words
    if (nameMatchExact) relevance = 100;
    else if (nameMatchStartsWith) relevance = 95;
    else if (nameMatchFull) relevance = 85;
    else if (nameMatchAllWords) relevance = 80;
    else if (nameMatchAnyWord) relevance = 70;
    // Word prefix match (60) — for compound words and Russian endings
    else if (queryLower.length >= 5) {
      const fnameWords = nameNoExt.split(/[\s_\-.,;]+/).filter(w => w.length >= 3);
      const minP = Math.min(6, queryLower.length);
      const pfx = queryLower.slice(0, minP);
      for (const w of fnameWords) {
        if (w.slice(0, minP) === pfx) { relevance = 60; break; }
        for (let i = 1; i <= w.length - minP; i++) {
          if (w.slice(i, i + minP) === pfx) { relevance = 60; break; }
        }
        if (relevance === 60) break;
      }
    }

    // Content matches (only if no filename match yet)
    if (relevance === -1) {
      if (phraseMatchInContent) relevance = 90;
      else if (allWordsNearby) relevance = 70;
      else if (contentHits >= searchWords.length) relevance = 65;
      else if (contentHits > 0) relevance = Math.round((contentHits / searchWords.length) * 40);
      // BM25 fallback — only if at least one meaningful word found in content
      else if (bm25Score > 0 && contentHits === 0) {
        let hasAnyMeaningfulWord = false;
        if (file.content) {
          const lower = getLowerContent(file.path, file.content);
          for (const w of searchWords) {
            if (w.length >= 2 && lower.includes(w)) { hasAnyMeaningfulWord = true; break; }
          }
        }
        if (hasAnyMeaningfulWord) {
          relevance = Math.max(15, Math.round(Math.min(bm25Score * 10, 60)));
        }
      }
    }

    if (relevance < 15) continue;

    // Generate snippet
    let snippet = '';
    if (file.content && relevance >= 30) {
      const lower = getLowerContent(file.path, file.content);
      const phraseIdx = lower.indexOf(queryLower);
      if (phraseIdx !== -1) {
        const s = Math.max(0, phraseIdx - 80);
        const e = Math.min(file.content.length, phraseIdx + queryLower.length + 80);
        snippet = (s > 0 ? '…' : '') + file.content.slice(s, e).replace(/\s+/g, ' ').trim() + (e < file.content.length ? '…' : '');
      } else {
        // Try all words near each other
        for (const word of searchWords) {
          if (word.length < 2) continue;
          const idx = lower.indexOf(word);
          if (idx !== -1) {
            // Try to expand snippet to include other words
            let end = idx + word.length;
            for (const other of searchWords) {
              if (other === word) continue;
              const otherIdx = lower.indexOf(other, idx);
              if (otherIdx !== -1 && otherIdx < idx + 300) {
                end = Math.max(end, otherIdx + other.length);
              }
            }
            const s = Math.max(0, idx - 80);
            const e = Math.min(file.content.length, Math.max(end, idx + 160));
            snippet = (s > 0 ? '…' : '') + file.content.slice(s, e).replace(/\s+/g, ' ').trim() + (e < file.content.length ? '…' : '');
            break;
          }
        }
      }
    }

    results.push({
      id: results.length, path: file.path, name: file.name, size: file.size,
      modified: file.modified, extension: file.ext, relevance, snippet,
    });

    // Yield to event loop periodically to prevent UI freezes
    processedCount++;
    if (processedCount % YIELD_INTERVAL === 0) {
      await yieldToEventLoop();
    }
  }

  results.sort((a: any, b: any) => b.relevance - a.relevance);
  const sliced = results.slice(0, 200);
  if (sliced.length === 0 && pool.length > 0) {
    console.log(`[Search] content query="${query}" meaningful=[${searchWords.join(',')}] poolSize=${pool.length} matches=0`);
  }
  return sliced;
}

export function searchByName(query: string, rootPath?: string): any[] {
  const cacheKey = getCacheKey(query, rootPath);
  const cached = getCachedResults(cacheKey);
  if (cached) return cached;

  let pool = index;
  if (rootPath) {
    const root = path.resolve(rootPath);
    pool = index.filter((f) => f.rootPath.startsWith(root) || f.path.startsWith(root));
  }
  const results = searchByNameMatch(pool, query);
  setCachedResults(cacheKey, results);
  return results;
}

export async function searchByContent(query: string, searchPath?: string): Promise<any[]> {
  let pool = index;
  if (searchPath) {
    const root = path.resolve(searchPath);
    pool = index.filter((f) => f.rootPath.startsWith(root) || f.path.startsWith(root));
  }
  return searchByBm25(pool, query);
}

export async function searchByDescription(query: string): Promise<any[]> {
  return searchByBm25(index, query);
}

export async function searchDevice(query: string): Promise<any[]> {
  return searchByBm25(index, query);
}

// Direct filesystem search — works WITHOUT indexing, full disk scan, non-blocking
// Full computer-wide search like Windows Explorer
const SEARCH_SKIP = new Set(['node_modules', '.git', '.svn', '__pycache__', '.idea', '.vscode', '$RECYCLE.BIN', 'System Volume Information']);

// Cooperative search: yields to event loop after every readdir
let _searchSeq = 0;
let _activeSearchId = 0;
// Streaming callback: sends results to renderer as they are found
let _streamCallback: ((results: any[]) => void) | null = null;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function cancelActiveSearch(): void {
  _activeSearchId++;
}

export function setSearchStreamCallback(cb: ((results: any[]) => void) | null): void {
  _streamCallback = cb;
}

export async function searchFilesystem(query: string, searchPath: string, nameOnly = false): Promise<any[]> {
  if (!searchPath || !searchPath.trim()) return [];
  const q = query.toLowerCase();
  if (q.length < 2) return [];

  const words = q.split(/\s+/).filter(Boolean);
  const results: any[] = [];
  let id = 0;
  const searchId = ++_searchSeq;
  _activeSearchId = searchId;
  let streamBuffer: any[] = [];
  const STREAM_BATCH = 10; // Send results very frequently
  const MAX_RESULTS = 2000; // Reduced limit
  const YIELD_INTERVAL = 20; // Yield very often to prevent freeze
  let filesScanned = 0;
  let lastYield = 0;

  function pushResult(r: any) {
    r.id = id++;
    results.push(r);
    streamBuffer.push(r);
    // Stream to renderer very frequently
    if (streamBuffer.length >= STREAM_BATCH && _streamCallback) {
      _streamCallback(streamBuffer);
      streamBuffer = [];
    }
  }

  // Full recursive scan
  async function scan(dir: string): Promise<boolean> {
    if (_activeSearchId !== searchId) return true;
    if (results.length >= MAX_RESULTS) return true;

    let entries;
    try { entries = await fsAsync.readdir(dir, { withFileTypes: true }); } catch { return false; }

    // Yield very often to prevent UI freeze
    filesScanned++;
    if (filesScanned - lastYield >= YIELD_INTERVAL) {
      await yieldToEventLoop();
      lastYield = filesScanned;
      if (_activeSearchId !== searchId) return true;
    }

    for (const entry of entries) {
      if (_activeSearchId !== searchId) return true;
      if (results.length >= MAX_RESULTS) return true;

      const fp = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SEARCH_SKIP.has(entry.name) && !entry.name.startsWith('.')) {
          const stopped = await scan(fp);
          if (stopped) return true;
        }
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        const nameLower = entry.name.toLowerCase();

        // Match ANY word (flexible search)
        const matchesAnyWord = words.some(word => nameLower.includes(word));
        if (!matchesAnyWord) continue;

        try {
          const stat = await fsAsync.stat(fp);
          
          // Calculate relevance
          let rel = 0;
          
          if (nameLower === q) rel = 100;
          // NAME STARTS WITH QUERY (95)
          else if (nameLower.startsWith(q)) rel = 95;
          // NAME ENDS WITH QUERY (90)
          else if (nameLower.endsWith(q)) rel = 90;
          // QUERY IS SUBSTRING (85)
          else if (nameLower.includes(q)) rel = 85;
          // ALL WORDS MATCH IN ORDER (75)
          else if (words.length > 1) {
            let lastIndex = 0;
            let allInOrder = true;
            for (const word of words) {
              const idx = nameLower.indexOf(word, lastIndex);
              if (idx === -1) { allInOrder = false; break; }
              lastIndex = idx + word.length;
            }
            if (allInOrder) rel = 75;
          }
          // ANY WORD MATCHES (55)
          if (rel === 0 && matchesAnyWord) rel = 55;
          
          if (rel > 0) {
            pushResult({ path: fp, name: entry.name, size: stat.size, modified: Math.floor(stat.mtimeMs), extension: ext, relevance: rel, snippet: '' });
          }
        } catch {}
      }
    }
    return false;
  }

  await scan(path.resolve(searchPath));

  // Flush remaining stream buffer
  if (streamBuffer.length > 0 && _streamCallback) {
    _streamCallback(streamBuffer);
    streamBuffer = [];
  }

  results.sort((a: any, b: any) => b.relevance - a.relevance);
  return results;
}

export function getFileContent(filePath: string): string {
  const file = index.find((f) => f.path === filePath);
  return file?.content || '';
}

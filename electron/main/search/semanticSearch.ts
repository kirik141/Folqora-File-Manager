import { getIndexedDocs, type IndexedFile } from '../indexStore';
import { tokenize, stemTokens, filterStopWords } from '../tokenizer';
import { buildTfIdf, rankQuery, type VectorIndex } from './semanticVector';

interface IndexState {
  version: string;
  index: VectorIndex;
  byKey: Map<string, IndexedFile>;
}

let state: IndexState | null = null;

function versionOf(docs: IndexedFile[]): string {
  let newest = 0;
  for (const doc of docs) if (doc.modified > newest) newest = doc.modified;
  return `${docs.length}:${newest}`;
}

// Words that describe the file type, so "скинь фотки" also finds .jpg files.
const TYPE_HINTS: Record<string, string> = {
  фото: 'photo image picture jpg jpeg png',
  фотки: 'photo image picture jpg jpeg png',
  картинки: 'image picture png jpg',
  снимки: 'photo image screenshot png jpg',
  видео: 'video movie mp4 avi mkv',
  музыка: 'music audio mp3 wav flac',
  документ: 'document doc docx pdf txt',
  документы: 'document doc docx pdf txt',
  таблица: 'table sheet xls xlsx csv',
  презентация: 'presentation slide ppt pptx',
  архив: 'archive zip rar 7z',
  отчёт: 'report doc docx pdf',
  отчет: 'report doc docx pdf',
  договор: 'contract doc docx pdf',
  счёт: 'invoice bill xls pdf',
  счет: 'invoice bill xls pdf',
  резюме: 'resume cv doc pdf',
  заметка: 'note txt md',
  код: 'code js ts py java',
};

function expandTokens(text: string): string[] {
  const base = filterStopWords(tokenize(text));
  const tokens = [...base];
  for (const word of base) {
    const hint = TYPE_HINTS[word];
    if (hint) tokens.push(...hint.split(' '));
  }
  return tokens;
}

function buildIndex(): IndexState {
  const docs = getIndexedDocs();
  const version = versionOf(docs);
  if (state && state.version === version) return state;

  const byKey = new Map<string, IndexedFile>();
  const vectorDocs: { key: string; tokens: string[] }[] = [];

  for (const doc of docs) {
    byKey.set(doc.path, doc);
    // Name words count twice: the file name says a lot about the file.
    const nameTokens = expandTokens(doc.name.replace(/[._-]+/g, ' '));
    const contentTokens = expandTokens((doc.content || '').slice(0, 20_000));
    vectorDocs.push({ key: doc.path, tokens: [...stemTokens(nameTokens), ...stemTokens(nameTokens), ...stemTokens(contentTokens)] });
  }

  state = { version, index: buildTfIdf(vectorDocs), byKey };
  return state;
}

export interface SemanticHit {
  path: string;
  name: string;
  size: number;
  modified: number;
  extension: string;
  relevance: number;
  snippet: string;
}

function makeSnippet(content: string, tokens: string[]): string {
  if (!content) return '';
  const lower = content.toLowerCase();
  for (const token of tokens) {
    if (token.length < 3) continue;
    const at = lower.indexOf(token);
    if (at === -1) continue;
    const start = Math.max(0, at - 70);
    const end = Math.min(content.length, at + token.length + 90);
    return `${start > 0 ? '…' : ''}${content.slice(start, end).replace(/\s+/g, ' ').trim()}${end < content.length ? '…' : ''}`;
  }
  return '';
}

/**
 * Search the index by meaning: rank documents by cosine similarity of TF-IDF
 * vectors. Works fully offline and needs no model download.
 */
export async function semanticSearch(query: string, limit = 100): Promise<SemanticHit[]> {
  const tokens = expandTokens(query);
  if (tokens.length === 0) return [];

  const { index, byKey } = buildIndex();
  if (index.docCount === 0) return [];

  const hits = rankQuery(stemTokens(tokens), index, limit);
  const results: SemanticHit[] = [];

  for (const hit of hits) {
    const doc = byKey.get(hit.key);
    if (!doc) continue;
    const relevance = Math.max(15, Math.min(99, Math.round(hit.score * 140)));
    results.push({
      path: doc.path,
      name: doc.name,
      size: doc.size,
      modified: doc.modified,
      extension: doc.ext,
      relevance,
      snippet: makeSnippet(doc.content || '', tokens),
    });
  }

  return results;
}

/** Forget the cached vectors. Call after re-indexing. */
export function resetSemanticIndex(): void {
  state = null;
}

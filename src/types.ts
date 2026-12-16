export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modified: number;
  extension: string;
}

export interface SearchResult {
  id: number;
  path: string;
  name: string;
  size: number;
  modified: number;
  extension: string;
  relevance: number;
  snippet: string;
}

export interface RenameSuggestion {
  oldPath: string;
  oldName: string;
  newName: string;
  newPath: string;
  /** For photos and videos: where the new name came from. */
  source?: 'vision' | 'ocr' | 'date';
}

export interface IndexProgress {
  current: number;
  total: number;
  currentFile: string;
  status: 'running' | 'done' | 'error';
  message?: string;
}

export interface RenameProgress {
  current: number;
  total: number;
  currentFile: string;
  status: 'running' | 'done' | 'error';
  message?: string;
}

export type SearchMode = 'description' | 'name' | 'content';

export type CompareReason = 'size' | 'date' | 'hash';
export type CompareStatus = 'same' | 'different' | 'leftOnly' | 'rightOnly';

export interface CompareFileMeta {
  size: number;
  modified: number;
  hash?: string;
}

export interface CompareRow {
  relativePath: string;
  status: CompareStatus;
  reasons: CompareReason[];
  left?: CompareFileMeta;
  right?: CompareFileMeta;
}

export interface CompareSummary {
  total: number;
  same: number;
  different: number;
  leftOnly: number;
  rightOnly: number;
  leftSize: number;
  rightSize: number;
}

export interface CompareResult {
  ok: boolean;
  error?: string;
  cancelled?: boolean;
  rows: CompareRow[];
  summary: CompareSummary;
  hashed: number;
}

export interface CompareProgress {
  phase: 'scan' | 'hash';
  scanned: number;
  total: number;
  currentFile: string;
}

export interface Rule {
  id: string;
  name: string;
  enabled: boolean;
  sourceFolder: string;
  destFolder: string;
  action: 'move' | 'copy';
  extensions: string[];
  nameContains: string;
  olderThanDays: number;
  minSizeMB: number;
  createdAt: number;
}

export interface AppliedRule {
  ruleId: string;
  ruleName: string;
  from: string;
  to: string;
  action: 'move' | 'copy';
  at: number;
}

export interface DuplicateFile {
  path: string;
  size: number;
  modified: number;
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  files: DuplicateFile[];
}

export interface DuplicatesResult {
  groups: DuplicateGroup[];
  scanned: number;
  wasted: number;
  truncated: boolean;
  cancelled: boolean;
}

export interface DuplicatesProgress {
  phase: 'scan' | 'hash';
  current: number;
  total: number;
  file: string;
}

export interface FileMeta {
  tags: string[];
  color?: string;
  updatedAt: number;
}

export interface Workspace {
  id: string;
  name: string;
  note: string;
  folders: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TrashEntry {
  originalPath: string;
  trashedAt: number;
  name: string;
  backupPath?: string;
  size: number;
  isDirectory: boolean;
}

export interface ActivityEntry {
  id: string;
  type: 'rename' | 'move' | 'delete' | 'group';
  timestamp: number;
  folder: string;
  entries: Array<{ from: string; to: string | null }>;
  template?: string;
}

export type ThemePreset = 'dark' | 'midnight' | 'light';
export type AccentPreset = 'indigo' | 'blue' | 'emerald' | 'rose' | 'amber';
export type LangPreset = 'ru' | 'en' | 'zh' | 'es' | 'ja' | 'de' | 'fr' | 'ar';

export interface AppSettings {
  theme: ThemePreset;
  accent: AccentPreset;
  lang: LangPreset;
  fontSize: 'sm' | 'md' | 'lg';
  sidebarWidth: number;
  previewWidth: number;
  compactMode: boolean;
  autoIndexOnStart: boolean;
  showFileNameTranslation: boolean;
}

import type { AppliedRule, CompareProgress, CompareResult, DuplicatesProgress, DuplicatesResult, FileEntry, FileMeta, IndexProgress, RenameSuggestion, Rule, SearchResult, TrashEntry, Workspace } from '../types';

export interface QuickLocation { id: string; name: string; path: string; icon: string; }
export interface NavigationData { quickAccess: QuickLocation[]; drives: FileEntry[]; homePath: string; }

declare global {
  interface Window {
    electronAPI: {
      listFiles: (dirPath: string) => Promise<{ entries: FileEntry[]; parent: string | null; current: string; meta?: Record<string, FileMeta> }>;
      openFile: (filePath: string) => Promise<void>;
      openWith: (filePath: string, appPath: string) => Promise<void>;
      getInstalledApps: () => Promise<{ name: string; path: string; icon: string }[]>;
      getAppsForFile: (filePath: string) => Promise<{ name: string; path: string; icon: string }[]>;
      pickExe: () => Promise<string | null>;
      createFolder: (parent: string, name: string) => Promise<string>;
      createFile: (parent: string, name: string, content?: string) => Promise<string>;
      renameFile: (oldPath: string, newName: string) => Promise<string>;
      deleteFiles: (paths: string[]) => Promise<void>;
      copyFiles: (sources: string[], dest: string) => Promise<void>;
      moveFiles: (sources: string[], dest: string) => Promise<void>;
      zipFiles: (sources: string[], outputPath: string) => Promise<void>;
      getZipProgress: () => Promise<{ percent: number }>;
      getFolderSize: (dirPath: string) => Promise<{ totalSize: number; fileCount: number; folderCount: number }>;
      freeSpace: (targetPath: string) => Promise<{ free: number; total: number }>;
      pickFolder: () => Promise<string | null>;
      pickSaveZip: (defaultName: string) => Promise<string | null>;
      getLocations: () => Promise<NavigationData>;
      getDrives: () => Promise<FileEntry[]>;
      getTextPreview: (filePath: string) => Promise<string>;
      getImagePreview: (filePath: string) => Promise<string>;
      getPdfPreview: (filePath: string) => Promise<string>;
      startIndexing: (rootPath: string) => Promise<void>;
      searchByName: (query: string, rootPath?: string) => Promise<SearchResult[]>;
      searchByContent: (query: string, searchPath: string) => Promise<SearchResult[]>;
      searchByDescription: (query: string, rootPath?: string) => Promise<SearchResult[]>;
      searchDevice: (query: string) => Promise<SearchResult[]>;
      cancelSearch: () => Promise<boolean>;
      suggestRename: (filePath: string, mode?: string) => Promise<RenameSuggestion>;
      suggestBatchRename: (paths: string[], fast: boolean, mode?: string) => Promise<RenameSuggestion[]>;
      visionStatus: () => Promise<{ available: boolean; model: string | null; ollama: boolean; installCommand: string }>;
      translationStatus: () => Promise<{ available: boolean; model: string | null; installCommand: string }>;
      translateName: (name: string, lang: string) => Promise<string>;
      applyRename: (suggestion: RenameSuggestion) => Promise<void>;
      applyBatchRename: (suggestions: RenameSuggestion[]) => Promise<number>;
      aiAvailable: () => Promise<boolean>;
      aiChat: (prompt: string, filesJson?: string, options?: { lang?: string; currentPath?: string; selectedPaths?: string[] }) => Promise<{ text: string; actions: { type: string; label: string; params: Record<string, string> }[] } | string | null>;
      aiCancel: () => Promise<void>;
      aiSetMode: (mode: 'builtin' | 'local') => Promise<void>;
      aiGetMode: () => Promise<'builtin' | 'local'>;
      onAiChatStream: (callback: (chunk: { text: string; done: boolean; final?: string; actions?: { type: string; label: string; params: Record<string, string> }[] }) => void) => () => void;
      ollamaConfig: (action?: 'get' | 'set', config?: any) => Promise<any>;
      ollamaModels: () => Promise<{ name: string; size: number; free?: boolean; licenseInfo?: any }[]>;
      ollamaCheck: () => Promise<{ ok: boolean; latencyMs?: number; error?: string }>;
      ollamaWhitelistedModels: () => Promise<Record<string, { license: string; free: boolean; size: string; description: string }>>;
      ollamaDetectLocalModels: () => Promise<Array<{ name: string; source: string; path?: string; size?: number; available?: boolean }>>;
      ollamaRecommendedModels: () => Promise<Array<{ name: string; license: string; free: boolean; size: string; description: string; installCommand: string }>>;
      unzip: (archivePath: string, destDir: string) => Promise<{ ok: boolean; count?: number; error?: string }>;
      listArchive: (archivePath: string) => Promise<{ name: string; size: number; compressedSize: number; isDir: boolean; date: number }[]>;
      extractFromArchive: (archivePath: string, entryName: string, destPath: string) => Promise<{ ok: boolean; error?: string }>;
      onIndexProgress: (callback: (progress: IndexProgress) => void) => () => void;
      onRenameProgress: (callback: (progress: any) => void) => () => void;
      onSearchResults: (callback: (results: SearchResult[]) => void) => () => void;
      undoGetStack: () => Promise<Array<{ id: string; type: string; timestamp: number; entryCount: number }>>;
      undoExecute: (actionId: string) => Promise<{ restored: number; failed: number }>;
      undoPop: () => Promise<{ action: any; result: { restored: number; failed: number } } | null>;
      undoClear: () => Promise<void>;
      undoableRename: (oldPath: string, newPath: string) => Promise<{ ok: boolean }>;
      undoableMove: (sources: string[], dest: string) => Promise<{ moved: number }>;
      undoableDelete: (paths: string[]) => Promise<{ deleted: number }>;
      undoableBatchRename: (suggestions: Array<{ oldPath: string; newPath: string }>) => Promise<{ renamed: number }>;
      historyGet: (limit?: number) => Promise<any[]>;
      historyClear: () => Promise<void>;
      guardCheckPath: (filePath: string) => Promise<{ isProtected: boolean; isValid: boolean }>;
      trashMove: (filePath: string) => Promise<boolean>;
      trashRestore: (originalPath: string) => Promise<boolean>;
      typoSuggest: (query: string, knownWords?: string) => Promise<string | null>;
      typoLearn: (original: string, corrected: string, language: string, accepted: boolean) => Promise<void>;
      searchExecute: (params: { query: string; mode: string; rootPath?: string; searchPath?: string; deviceWide?: boolean; filters?: any }) => Promise<{ results: SearchResult[]; suggestions: string[] }>;
      searchStartIndexing: (rootPath: string) => Promise<void>;
      searchStopIndexing: () => Promise<void>;
      searchIsIndexing: () => Promise<boolean>;
      compareRun: (request: { left: string; right: string; bySize?: boolean; byDate?: boolean; byHash?: boolean }) => Promise<CompareResult>;
      compareCancel: () => Promise<boolean>;
      onCompareProgress: (callback: (progress: CompareProgress) => void) => () => void;
      historyRevert: (entryId: string) => Promise<{ restored: number; failed: number }>;
      trashList: () => Promise<{ entries: TrashEntry[]; totalSize: number }>;
      trashDelete: (originalPath: string) => Promise<boolean>;
      trashEmpty: () => Promise<{ removed: number; freed: number }>;
      workspacesList: () => Promise<Workspace[]>;
      workspacesSave: (data: { id?: string; name: string; note?: string; folders?: string[] }) => Promise<Workspace | null>;
      workspacesDelete: (id: string) => Promise<boolean>;
      metaGet: (paths: string[]) => Promise<Record<string, FileMeta>>;
      metaSet: (pathKey: string, tags: string[], color?: string) => Promise<boolean>;
      metaTags: () => Promise<string[]>;
      dupesRun: (root: string, minSize?: number) => Promise<DuplicatesResult>;
      dupesCancel: () => Promise<boolean>;
      onDupesProgress: (callback: (data: DuplicatesProgress) => void) => () => void;
      rulesList: () => Promise<Rule[]>;
      rulesSave: (data: Partial<Rule>) => Promise<Rule | null>;
      rulesDelete: (id: string) => Promise<boolean>;
      rulesToggle: (id: string, enabled: boolean) => Promise<boolean>;
      onRuleApplied: (callback: (data: AppliedRule) => void) => () => void;
      archive7Create: (sources: string[], destPath: string, options?: { format?: string; level?: number; password?: string }) => Promise<{ ok: boolean; output?: string; error?: string }>;
      archive7Extract: (archivePath: string, destDir: string, options?: { password?: string }) => Promise<{ ok: boolean; output?: string; error?: string }>;
      archive7List: (archivePath: string) => Promise<Array<{ path: string; size: number; compressedSize: number; date: string; attributes: string; isDirectory: boolean }>>;
      archive7Test: (archivePath: string) => Promise<{ ok: boolean; output?: string; error?: string }>;
      archive7Add: (archivePath: string, files: string[]) => Promise<{ ok: boolean; output?: string; error?: string }>;
      archive7Delete: (archivePath: string, entries: string[]) => Promise<{ ok: boolean; output?: string; error?: string }>;
      archive7IsAvailable: () => Promise<boolean>;
    };
  }
}

const api = window.electronAPI;

export async function initApi(): Promise<void> { if (!api) throw new Error('Electron API not available'); }
export async function listFiles(dirPath: string) { return api.listFiles(dirPath); }
export async function openFile(filePath: string) { return api.openFile(filePath); }
export async function openWith(filePath: string, appPath: string) { return api.openWith(filePath, appPath); }
export async function getInstalledApps() { return api.getInstalledApps(); }
export async function getAppsForFile(filePath: string) { return api.getAppsForFile(filePath); }
export async function pickExe() { return api.pickExe(); }
export async function createFolder(parent: string, name: string) { return api.createFolder(parent, name); }
export async function createFile(parent: string, name: string, content?: string) { return api.createFile(parent, name, content); }
export async function renameFile(oldPath: string, newName: string) { return api.renameFile(oldPath, newName); }
export async function deleteFiles(paths: string[]) { return api.deleteFiles(paths); }
export async function copyFiles(sources: string[], dest: string) { return api.copyFiles(sources, dest); }
export async function moveFiles(sources: string[], dest: string) { return api.moveFiles(sources, dest); }
export async function zipFiles(sources: string[], outputPath: string) { return api.zipFiles(sources, outputPath); }
export async function getZipProgress() { return api.getZipProgress(); }
export async function getFolderSize(dirPath: string) { return api.getFolderSize(dirPath); }
export async function freeSpace(targetPath: string) { return api.freeSpace(targetPath); }
export async function pickFolder() { return api.pickFolder(); }
export async function pickZipSave(defaultName: string) { return api.pickSaveZip(defaultName); }
export async function getLocations(): Promise<NavigationData> { return api.getLocations(); }
export async function getDrives(): Promise<FileEntry[]> { return api.getDrives(); }
export async function getTextPreview(filePath: string) { return api.getTextPreview(filePath); }
export async function getImagePreview(filePath: string) { return api.getImagePreview(filePath); }
export async function getPdfPreview(filePath: string) { return api.getPdfPreview(filePath); }
export async function startIndexing(rootPath: string) { return api.startIndexing(rootPath); }

export async function search(query: string, mode: 'description' | 'name' | 'content', rootPath?: string, scanPath?: string, deviceWide = false): Promise<{ results: SearchResult[]; suggestions: string[] }> {
  const params = { query, mode, rootPath, searchPath: scanPath || rootPath || '', deviceWide };
  const result = await api.searchExecute(params);
  return { results: result.results || [], suggestions: result.suggestions || [] };
}

export async function suggestRename(filePath: string, mode?: string) { return api.suggestRename(filePath, mode); }
export async function applyRename(suggestion: RenameSuggestion) { return api.applyRename(suggestion); }
export async function suggestBatchRename(paths: string[], fast = true, mode?: string) { return api.suggestBatchRename(paths, fast, mode); }
export async function applyBatchRename(suggestions: RenameSuggestion[]) { return api.applyBatchRename(suggestions); }
export async function aiAvailable() { return api.aiAvailable(); }
export async function aiChat(prompt: string, files?: FileEntry[], options?: { lang?: string; currentPath?: string; selectedPaths?: string[] }) {
  // A huge folder would make every message a big IPC payload; the assistant
  // only needs a bounded listing.
  const list = files && files.length > 2000 ? files.slice(0, 2000) : files;
  return api.aiChat(prompt, list ? JSON.stringify(list) : undefined, options);
}
export async function aiCancel() { return api.aiCancel(); }
export async function aiSetMode(mode: 'builtin' | 'local') { return api.aiSetMode(mode); }
export async function aiGetMode() { return api.aiGetMode(); }
export function onAiChatStream(callback: (chunk: { text: string; done: boolean; final?: string; actions?: { type: string; label: string; params: Record<string, string> }[] }) => void) { return api.onAiChatStream(callback); }
export async function ollamaConfig(action?: 'get' | 'set', config?: any) { return api.ollamaConfig(action, config); }
export async function ollamaModels() { return api.ollamaModels(); }
export async function ollamaCheck() { return api.ollamaCheck(); }
export async function ollamaWhitelistedModels() { return api.ollamaWhitelistedModels(); }
export async function ollamaDetectLocalModels() { return api.ollamaDetectLocalModels(); }
export async function ollamaRecommendedModels() { return api.ollamaRecommendedModels(); }
export async function visionStatus() { return api.visionStatus(); }
export async function translationStatus() { return api.translationStatus(); }
export async function translateName(name: string, lang: string) { return api.translateName(name, lang); }

export async function unzip(archivePath: string, destDir: string) { return api.unzip(archivePath, destDir); }
export async function listArchive(archivePath: string) { return api.listArchive(archivePath); }
export async function extractFromArchive(archivePath: string, entryName: string, destPath: string) { return api.extractFromArchive(archivePath, entryName, destPath); }
export function onSearchResults(callback: (results: SearchResult[]) => void) { return api.onSearchResults(callback); }

// 7za Archive Engine
export async function archive7Create(sources: string[], destPath: string, options?: { format?: string; level?: number; password?: string }) { return api.archive7Create(sources, destPath, options); }
export async function archive7Extract(archivePath: string, destDir: string, options?: { password?: string }) { return api.archive7Extract(archivePath, destDir, options); }
export async function archive7List(archivePath: string) { return api.archive7List(archivePath); }
export async function archive7Test(archivePath: string) { return api.archive7Test(archivePath); }
export async function archive7Add(archivePath: string, files: string[]) { return api.archive7Add(archivePath, files); }
export async function archive7Delete(archivePath: string, entries: string[]) { return api.archive7Delete(archivePath, entries); }
export async function archive7IsAvailable() { return api.archive7IsAvailable(); }

// Undo system
export async function undoGetStack() { return api.undoGetStack(); }
export async function undoExecute(actionId: string) { return api.undoExecute(actionId); }
export async function undoPop() { return api.undoPop(); }
export async function undoClear() { return api.undoClear(); }
export async function undoableRename(oldPath: string, newPath: string) { return api.undoableRename(oldPath, newPath); }
export async function undoableMove(sources: string[], dest: string) { return api.undoableMove(sources, dest); }
export async function undoableDelete(paths: string[]) { return api.undoableDelete(paths); }
export async function undoableBatchRename(suggestions: Array<{ oldPath: string; newPath: string }>) { return api.undoableBatchRename(suggestions); }
export async function historyGet(limit?: number) { return api.historyGet(limit); }
export async function historyClear() { return api.historyClear(); }
export async function guardCheckPath(filePath: string) { return api.guardCheckPath(filePath); }
export async function trashMove(filePath: string) { return api.trashMove(filePath); }
export async function trashRestore(originalPath: string) { return api.trashRestore(originalPath); }

// Typo correction
export async function typoSuggest(query: string, knownWords?: string[]) { return api.typoSuggest(query, knownWords ? JSON.stringify(knownWords) : undefined); }
export async function typoLearn(original: string, corrected: string, language: string, accepted: boolean) { return api.typoLearn(original, corrected, language, accepted); }

// Search
export async function searchExecute(params: { query: string; mode: string; rootPath?: string; searchPath?: string; deviceWide?: boolean; filters?: any }) { return api.searchExecute(params); }
export async function cancelSearch() { return api.cancelSearch(); }
export async function searchStartIndexing(rootPath: string) { return api.searchStartIndexing(rootPath); }
export async function searchStopIndexing() { return api.searchStopIndexing(); }
export async function searchIsIndexing() { return api.searchIsIndexing(); }

// Folder comparison
export async function compareRun(request: { left: string; right: string; bySize?: boolean; byDate?: boolean; byHash?: boolean }): Promise<CompareResult> {
  return api.compareRun(request);
}
export async function compareCancel() { return api.compareCancel(); }
export function onCompareProgress(callback: (progress: CompareProgress) => void) { return api.onCompareProgress(callback); }

// Activity history
export async function historyRevert(entryId: string) { return api.historyRevert(entryId); }

// App trash
export async function trashList() { return api.trashList(); }
export async function trashDelete(originalPath: string) { return api.trashDelete(originalPath); }
export async function trashEmpty() { return api.trashEmpty(); }

// Workspaces
export async function workspacesList() { return api.workspacesList(); }
export async function workspacesSave(data: { id?: string; name: string; note?: string; folders?: string[] }) { return api.workspacesSave(data); }
export async function workspacesDelete(id: string) { return api.workspacesDelete(id); }

// File tags and colours
export async function metaGet(paths: string[]) { return api.metaGet(paths); }
export async function metaSet(pathKey: string, tags: string[], color?: string) { return api.metaSet(pathKey, tags, color); }
export async function metaTags() { return api.metaTags(); }

// Duplicates by hash
export async function dupesRun(root: string, minSize?: number) { return api.dupesRun(root, minSize); }
export async function dupesCancel() { return api.dupesCancel(); }
export function onDupesProgress(cb: (data: DuplicatesProgress) => void) { return api.onDupesProgress(cb); }

// Rules
export async function rulesList() { return api.rulesList(); }
export async function rulesSave(data: Partial<Rule>) { return api.rulesSave(data); }
export async function rulesDelete(id: string) { return api.rulesDelete(id); }
export async function rulesToggle(id: string, enabled: boolean) { return api.rulesToggle(id, enabled); }
export function onRuleApplied(cb: (data: AppliedRule) => void) { return api.onRuleApplied(cb); }

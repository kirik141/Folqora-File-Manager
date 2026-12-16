import { contextBridge, ipcRenderer } from 'electron';

interface AiStreamChunk {
  text: string;
  done: boolean;
  final?: string;
  actions?: Array<{ type: string; label: string; params: Record<string, string> }>;
}

contextBridge.exposeInMainWorld('electronAPI', {
  listFiles: (dirPath: string) => ipcRenderer.invoke('fs:list', dirPath),
  openFile: (filePath: string) => ipcRenderer.invoke('fs:open', filePath),
  openWith: (filePath: string, appPath: string) => ipcRenderer.invoke('fs:openWith', filePath, appPath),
  getInstalledApps: () => ipcRenderer.invoke('fs:getInstalledApps'),
  getAppsForFile: (filePath: string) => ipcRenderer.invoke('fs:getAppsForFile', filePath),
  pickExe: () => ipcRenderer.invoke('fs:pickExe'),
  createFolder: (parent: string, name: string) => ipcRenderer.invoke('fs:mkdir', parent, name),
  createFile: (parent: string, name: string, content?: string) => ipcRenderer.invoke('fs:createFile', parent, name, content),
  renameFile: (oldPath: string, newName: string) => ipcRenderer.invoke('fs:rename', oldPath, newName),
  deleteFiles: (paths: string[]) => ipcRenderer.invoke('fs:delete', paths),
  copyFiles: (sources: string[], dest: string) => ipcRenderer.invoke('fs:copy', sources, dest),
  moveFiles: (sources: string[], dest: string) => ipcRenderer.invoke('fs:move', sources, dest),
  zipFiles: (sources: string[], outputPath: string) => ipcRenderer.invoke('fs:zip', sources, outputPath),
  getZipProgress: () => ipcRenderer.invoke('fs:zip-progress'),
  getFolderSize: (dirPath: string) => ipcRenderer.invoke('fs:folderSize', dirPath),
  freeSpace: (targetPath: string) => ipcRenderer.invoke('fs:freeSpace', targetPath),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  pickSaveZip: (defaultName: string) => ipcRenderer.invoke('dialog:save-zip', defaultName),
  getLocations: () => ipcRenderer.invoke('nav:locations'),
  getDrives: () => ipcRenderer.invoke('nav:drives'),
  getTextPreview: (filePath: string) => ipcRenderer.invoke('preview:text', filePath),
  getImagePreview: (filePath: string) => ipcRenderer.invoke('preview:image', filePath),
  getPdfPreview: (filePath: string) => ipcRenderer.invoke('preview:pdf', filePath),
  startIndexing: (rootPath: string) => ipcRenderer.invoke('search:startIndexing', rootPath),
  searchByName: (query: string, rootPath?: string) => ipcRenderer.invoke('search:name', query, rootPath),
  searchByContent: (query: string, searchPath: string) => ipcRenderer.invoke('search:content', query, searchPath),
  searchByDescription: (query: string, rootPath?: string) => ipcRenderer.invoke('search:description', query, rootPath),
  searchDevice: (query: string) => ipcRenderer.invoke('search:device', query),
  cancelSearch: () => ipcRenderer.invoke('search:cancel'),
  suggestRename: (filePath: string, mode?: string) => ipcRenderer.invoke('rename:suggest', filePath, mode),
  suggestBatchRename: (paths: string[], fast: boolean, mode?: string) => ipcRenderer.invoke('rename:suggest-batch', paths, fast, mode),
  visionStatus: () => ipcRenderer.invoke('rename:visionStatus'),
  translationStatus: () => ipcRenderer.invoke('rename:translationStatus'),
  translateName: (name: string, lang: string) => ipcRenderer.invoke('fs:translateName', name, lang),
  applyRename: (suggestion: unknown) => ipcRenderer.invoke('rename:apply', suggestion),
  applyBatchRename: (suggestions: unknown[]) => ipcRenderer.invoke('rename:apply-batch', suggestions),
  aiAvailable: () => ipcRenderer.invoke('ai:available'),
  aiChat: (prompt: string, filesJson?: string, options?: { lang?: string; currentPath?: string; selectedPaths?: string[] }) =>
    ipcRenderer.invoke('ai:chat', prompt, filesJson, options),
  aiCancel: () => ipcRenderer.invoke('ai:cancel'),
  aiSetMode: (mode: 'builtin' | 'local') => ipcRenderer.invoke('ai:setMode', mode),
  aiGetMode: () => ipcRenderer.invoke('ai:getMode'),
  onAiChatStream: (callback: (chunk: AiStreamChunk) => void) => {
    const handler = (_event: unknown, data: AiStreamChunk) => callback(data);
    ipcRenderer.on('ai:chat-stream', handler);
    return () => ipcRenderer.removeListener('ai:chat-stream', handler);
  },
  ollamaConfig: (action?: 'get' | 'set', config?: any) => ipcRenderer.invoke('ollama:config', action, config),
  ollamaModels: () => ipcRenderer.invoke('ollama:models'),
  ollamaCheck: () => ipcRenderer.invoke('ollama:check'),
  ollamaWhitelistedModels: () => ipcRenderer.invoke('ollama:whitelistedModels'),
  ollamaDetectLocalModels: () => ipcRenderer.invoke('ollama:detectLocalModels'),
  ollamaRecommendedModels: () => ipcRenderer.invoke('ollama:recommendedModels'),
  onIndexProgress: (callback: (progress: unknown) => void) => {
    const handler = (_event: unknown, data: unknown) => callback(data);
    ipcRenderer.on('index-progress', handler);
    return () => ipcRenderer.removeListener('index-progress', handler);
  },
  onRenameProgress: (callback: (progress: unknown) => void) => {
    const handler = (_event: unknown, data: unknown) => callback(data);
    ipcRenderer.on('rename-progress', handler);
    return () => ipcRenderer.removeListener('rename-progress', handler);
  },
  onSearchResults: (callback: (results: unknown[]) => void) => {
    const handler = (_event: unknown, data: unknown) => callback(data as unknown[]);
    ipcRenderer.on('search:results', handler);
    return () => ipcRenderer.removeListener('search:results', handler);
  },

  // Archive management
  unzip: (archivePath: string, destDir: string) => ipcRenderer.invoke('archive:unzip', archivePath, destDir),
  listArchive: (archivePath: string) => ipcRenderer.invoke('archive:list', archivePath),
  extractFromArchive: (archivePath: string, entryName: string, destPath: string) => ipcRenderer.invoke('archive:extract-file', archivePath, entryName, destPath),

  // 7za Archive Engine
  archive7Create: (sources: string[], destPath: string, options?: { format?: string; level?: number; password?: string }) => ipcRenderer.invoke('archive7:create', sources, destPath, options),
  archive7Extract: (archivePath: string, destDir: string, options?: { password?: string }) => ipcRenderer.invoke('archive7:extract', archivePath, destDir, options),
  archive7List: (archivePath: string) => ipcRenderer.invoke('archive7:list', archivePath),
  archive7Test: (archivePath: string) => ipcRenderer.invoke('archive7:test', archivePath),
  archive7Add: (archivePath: string, files: string[]) => ipcRenderer.invoke('archive7:add', archivePath, files),
  archive7Delete: (archivePath: string, entries: string[]) => ipcRenderer.invoke('archive7:delete', archivePath, entries),
  archive7IsAvailable: () => ipcRenderer.invoke('archive7:isAvailable'),
  
  // Undo system
  undoGetStack: () => ipcRenderer.invoke('undo:getStack'),
  undoExecute: (actionId: string) => ipcRenderer.invoke('undo:execute', actionId),
  undoPop: () => ipcRenderer.invoke('undo:pop'),
  undoClear: () => ipcRenderer.invoke('undo:clear'),
  undoableRename: (oldPath: string, newPath: string) => ipcRenderer.invoke('undoable:rename', oldPath, newPath),
  undoableMove: (sources: string[], dest: string) => ipcRenderer.invoke('undoable:move', sources, dest),
  undoableDelete: (paths: string[]) => ipcRenderer.invoke('undoable:delete', paths),
  undoableBatchRename: (suggestions: Array<{ oldPath: string; newPath: string }>) => ipcRenderer.invoke('undoable:batch-rename', suggestions),
  historyGet: (limit?: number) => ipcRenderer.invoke('history:get', limit),
  historyClear: () => ipcRenderer.invoke('history:clear'),
  guardCheckPath: (filePath: string) => ipcRenderer.invoke('guard:checkPath', filePath),
  trashMove: (filePath: string) => ipcRenderer.invoke('trash:move', filePath),
  trashRestore: (originalPath: string) => ipcRenderer.invoke('trash:restore', originalPath),

  // AI File Operations
  aiMoveFile: (source: string, destination: string) => ipcRenderer.invoke('ai:moveFile', source, destination),
  aiCopyFile: (source: string, destination: string) => ipcRenderer.invoke('ai:copyFile', source, destination),
  aiDeleteFile: (filePath: string) => ipcRenderer.invoke('ai:deleteFile', filePath),
  aiCreateMultipleFolders: (names: string[], basePath?: string) => ipcRenderer.invoke('ai:createMultipleFolders', names, basePath),
  aiBatchRename: (paths: string[], pattern: string) => ipcRenderer.invoke('ai:batchRename', paths, pattern),

  // Typo correction
  typoSuggest: (query: string, knownWords?: string) => ipcRenderer.invoke('typo:suggest', query, knownWords),
  typoLearn: (original: string, corrected: string, language: string, accepted: boolean) => ipcRenderer.invoke('typo:learn', original, corrected, language, accepted),

  // Search
  searchExecute: (params: { query: string; mode: string; rootPath?: string; searchPath?: string; deviceWide?: boolean; filters?: any }) => ipcRenderer.invoke('search:execute', params),
  searchStartIndexing: (rootPath: string) => ipcRenderer.invoke('search:startIndexing', rootPath),
  searchStopIndexing: () => ipcRenderer.invoke('search:stopIndexing'),
  searchIsIndexing: () => ipcRenderer.invoke('search:isIndexing'),

  // Folder comparison
  compareRun: (request: { left: string; right: string; bySize?: boolean; byDate?: boolean; byHash?: boolean }) => ipcRenderer.invoke('compare:run', request),
  compareCancel: () => ipcRenderer.invoke('compare:cancel'),
  onCompareProgress: (callback: (progress: unknown) => void) => {
    const handler = (_event: unknown, data: unknown) => callback(data);
    ipcRenderer.on('compare:progress', handler);
    return () => ipcRenderer.removeListener('compare:progress', handler);
  },

  // Activity history
  historyRevert: (entryId: string) => ipcRenderer.invoke('history:revert', entryId),

  // App trash
  trashList: () => ipcRenderer.invoke('trash:list'),
  trashDelete: (originalPath: string) => ipcRenderer.invoke('trash:delete', originalPath),
  trashEmpty: () => ipcRenderer.invoke('trash:empty'),

  // Workspaces
  workspacesList: () => ipcRenderer.invoke('workspaces:list'),
  workspacesSave: (data: { id?: string; name: string; note?: string; folders?: string[] }) => ipcRenderer.invoke('workspaces:save', data),
  workspacesDelete: (id: string) => ipcRenderer.invoke('workspaces:delete', id),

  // File tags and colours
  metaGet: (paths: string[]) => ipcRenderer.invoke('meta:get', paths),
  metaSet: (pathKey: string, tags: string[], color?: string) => ipcRenderer.invoke('meta:set', pathKey, tags, color),
  metaTags: () => ipcRenderer.invoke('meta:tags'),

  // Duplicates by hash
  dupesRun: (root: string, minSize?: number) => ipcRenderer.invoke('dupes:run', root, minSize),
  dupesCancel: () => ipcRenderer.invoke('dupes:cancel'),
  onDupesProgress: (callback: (data: unknown) => void) => {
    const handler = (_event: unknown, data: unknown) => callback(data);
    ipcRenderer.on('dupes:progress', handler);
    return () => ipcRenderer.removeListener('dupes:progress', handler);
  },

  // Rules
  rulesList: () => ipcRenderer.invoke('rules:list'),
  rulesSave: (data: unknown) => ipcRenderer.invoke('rules:save', data),
  rulesDelete: (id: string) => ipcRenderer.invoke('rules:delete', id),
  rulesToggle: (id: string, enabled: boolean) => ipcRenderer.invoke('rules:toggle', id, enabled),
  onRuleApplied: (callback: (data: unknown) => void) => {
    const handler = (_event: unknown, data: unknown) => callback(data);
    ipcRenderer.on('rules:applied', handler);
    return () => ipcRenderer.removeListener('rules:applied', handler);
  },
});

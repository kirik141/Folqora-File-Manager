import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import * as api from './api/client';
import type { QuickLocation } from './api/client';
import { useTranslation } from './i18n';
import { useSettings } from './context/SettingsContext';
import { useExtraT } from './i18n-extra';
import { SearchBar } from './components/SearchBar';
import { Toolbar } from './components/Toolbar';
import { FileBrowser } from './components/FileBrowser';
import { ResultList } from './components/ResultList';
import { IndexProgressBar } from './components/IndexProgress';
import { StatusBar } from './components/StatusBar';
import { ContextMenu } from './components/ContextMenu';
import { Tooltip } from './components/Tooltip';
import type { FileEntry, FileMeta, IndexProgress, SearchMode, SearchResult } from './types';

// Panels and dialogs load on first use, so the first window opens faster.
// Each one keeps its own chunk; behaviour and look stay the same.
const lazyNamed = <T extends Record<string, any>, K extends keyof T>(loader: () => Promise<T>, name: K) =>
  lazy(async () => ({ default: (await loader())[name] }));

const RenameButton = lazyNamed(() => import('./components/RenameButton'), 'RenameButton');
const PropertiesDialog = lazyNamed(() => import('./components/PropertiesDialog'), 'PropertiesDialog');
const SettingsPanel = lazyNamed(() => import('./components/SettingsPanel'), 'SettingsPanel');
const AiAssistant = lazyNamed(() => import('./components/AiAssistant'), 'AiAssistant');
const StatsPanel = lazyNamed(() => import('./components/StatsPanel'), 'StatsPanel');
const CompareDialog = lazyNamed(() => import('./components/CompareDialog'), 'CompareDialog');
const ActivityFeed = lazyNamed(() => import('./components/ActivityFeed'), 'ActivityFeed');
const QuickPreview = lazyNamed(() => import('./components/QuickPreview'), 'QuickPreview');
const TrashPanel = lazyNamed(() => import('./components/TrashPanel'), 'TrashPanel');
const WorkspacesPanel = lazyNamed(() => import('./components/WorkspacesPanel'), 'WorkspacesPanel');
const FileMetaDialog = lazyNamed(() => import('./components/FileMetaDialog'), 'FileMetaDialog');
const DuplicatesDialog = lazyNamed(() => import('./components/DuplicatesDialog'), 'DuplicatesDialog');
const HelpDialog = lazyNamed(() => import('./components/HelpDialog'), 'HelpDialog');
const RulesPanel = lazyNamed(() => import('./components/RulesPanel'), 'RulesPanel');

const FILE_TYPES = [
  { ext: 'txt', icon: '📝', label: 'Text Document' },
  { ext: 'md', icon: '📋', label: 'Markdown' },
  { ext: 'csv', icon: '📊', label: 'CSV Spreadsheet' },
  { ext: 'json', icon: '{ }', label: 'JSON' },
  { ext: 'html', icon: '🌐', label: 'HTML Page' },
  { ext: 'xml', icon: '📄', label: 'XML Document' },
  { ext: 'css', icon: '🎨', label: 'CSS Stylesheet' },
  { ext: 'js', icon: '📜', label: 'JavaScript' },
  { ext: 'ts', icon: '📜', label: 'TypeScript' },
  { ext: 'py', icon: '🐍', label: 'Python' },
  { ext: 'sql', icon: '🗃️', label: 'SQL Query' },
  { ext: 'sh', icon: '⚙️', label: 'Shell Script' },
  { ext: 'bat', icon: '⚙️', label: 'Batch Script' },
  { ext: 'yaml', icon: '📄', label: 'YAML Config' },
  { ext: 'ini', icon: '📄', label: 'INI Config' },
  { ext: 'log', icon: '📝', label: 'Log File' },
];

function isInputFocused(): boolean {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
}

type InitState = 'loading' | 'ready' | 'error';

export default function App() {
  const { t } = useTranslation();
  const x = useExtraT();
  const { settings, updateSettings } = useSettings();
  const [initState, setInitState] = useState<InitState>('loading');
  const [initError, setInitError] = useState('');
  const [quickAccess, setQuickAccess] = useState<QuickLocation[]>([]);
  const [drives, setDrives] = useState<FileEntry[]>([]);
  const [rootPath, setRootPath] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<{ paths: string[]; mode: 'copy' | 'move' } | null>(null);
  const [searchMode, setSearchMode] = useState<SearchMode>('name');
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [isSearchActive, setIsSearchActive] = useState(false);
  const isSearchActiveRef = useRef(false);
  useEffect(() => { isSearchActiveRef.current = isSearchActive; }, [isSearchActive]);
  const [searching, setSearching] = useState(false);
  const searchingRef = useRef(false);
  useEffect(() => { searchingRef.current = searching; }, [searching]);
  const [searchDeviceWide, setSearchDeviceWide] = useState(true);
  const searchDeviceWideRef = useRef(true);
  useEffect(() => { searchDeviceWideRef.current = searchDeviceWide; }, [searchDeviceWide]);
  const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
  const [lastSearchQuery, setLastSearchQuery] = useState('');
  const [indexProgress, setIndexProgress] = useState<IndexProgress | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [zipProgress, setZipProgress] = useState<number | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [showMkdirDialog, setShowMkdirDialog] = useState(false);
  const [mkdirName, setMkdirName] = useState('');
  const [showStats, setShowStats] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [workspacesOpen, setWorkspacesOpen] = useState(false);
  const [fileMeta, setFileMeta] = useState<Record<string, FileMeta>>({});
  const [metaTargets, setMetaTargets] = useState<string[]>([]);
  const [dupesOpen, setDupesOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [quickPreviewPath, setQuickPreviewPath] = useState<string | null>(null);

  const refresh = useCallback(async (path: string) => {
    if (!path) return;
    const data = await api.listFiles(path);
    setEntries(data.entries);
    setCurrentPath(data.current);
    // Tags and colours come with the list now; ask again only if they are missing.
    if (data.meta) setFileMeta(data.meta);
    else { try { setFileMeta(await api.metaGet(data.entries.map((e) => e.path))); } catch { setFileMeta({}); } }
  }, []);

  const bootstrap = useCallback(async () => {
    setInitState('loading'); setInitError('');
    try {
      await api.initApi();
      const loc = await api.getLocations();
      setQuickAccess(loc.quickAccess); setDrives(loc.drives);
      const sp = loc.homePath || loc.quickAccess[0]?.path || loc.drives[0]?.path || '';
      if (sp) { setCurrentPath(sp); await refresh(sp); }
      setInitState('ready');
    } catch (err) { setInitError(String(err)); setInitState('error'); }
  }, [refresh]);

  useEffect(() => { bootstrap(); }, [bootstrap]);

  // Auto-index the current folder when the app starts, if the user asked for it.
  const autoIndexStartedRef = useRef(false);
  useEffect(() => {
    if (initState !== 'ready') return;
    if (!settings.autoIndexOnStart) { autoIndexStartedRef.current = false; return; }
    if (autoIndexStartedRef.current || indexing) return;
    if (!currentPath) return;
    autoIndexStartedRef.current = true;
    handleIndex();
  }, [initState, settings.autoIndexOnStart, currentPath, indexing]);

  useEffect(() => {
    const unsub = window.electronAPI.onIndexProgress((p) => {
      const progress = p as IndexProgress; setIndexProgress(progress);
      if (progress.status === 'done' || progress.status === 'error') setIndexing(false);
    });
    return () => unsub();
  }, []);

  // Listen for incremental search results - show in real-time
  useEffect(() => {
    const unsub = api.onSearchResults((newResults) => {
      if (!searchingRef.current && !isSearchActiveRef.current) return;
      setSearchResults((prev) => {
        const existing = prev || [];
        const seen = new Set(existing.map((r) => r.path));
        const merged = [...existing];
        for (const r of newResults) {
          if (!seen.has(r.path)) {
            seen.add(r.path);
            merged.push(r);
          }
        }
        merged.sort((a, b) => b.relevance - a.relevance);
        // Increased limit for full computer search
        return merged.length > 2000 ? merged.slice(0, 2000) : merged;
      });
      setIsSearchActive(true);
    });
    return () => unsub();
  }, []);

  const navigate = async (path: string) => {
    setIsSearchActive(false); setSearchResults(null);
    setSelected(new Set()); setPreviewPath(null);
    try { await refresh(path); } catch (err) { alert(`${t('cannotOpen')}: ${err}`); }
  };

  const handlePickRoot = async () => { const p = await api.pickFolder(); if (p) { setRootPath(p); await navigate(p); } };

  const handleIndex = async () => {
    const target = rootPath || currentPath;
    if (!target) return;
    setIndexing(true);
    setIndexProgress({ current: 0, total: 0, currentFile: '', status: 'running' });
    try { await api.startIndexing(target); } catch (err) { setIndexing(false); alert(String(err)); }
  };

  // Each new search gets a number, so a slow answer from an old search cannot
  // overwrite the results of the new one.
  const searchSeqRef = useRef(0);
  const handleSearch = useCallback(async (query: string, mode: SearchMode, deviceWideOverride?: boolean) => {
    api.cancelSearch().catch(() => {});
    const dw = deviceWideOverride !== undefined ? deviceWideOverride : searchDeviceWideRef.current;
    if (!query.trim()) { searchSeqRef.current++; setIsSearchActive(false); setSearchResults(null); setSearchSuggestions([]); return; }
    const seq = ++searchSeqRef.current;
    setLastSearchQuery(query);
    setSearching(true);
    setSearchResults([]);
    try {
      const searchPath = rootPath || currentPath || undefined;
      const result = await api.search(query, mode, searchPath, mode === 'content' ? currentPath : undefined, dw);
      if (seq !== searchSeqRef.current) return;
      setSearchResults(result.results); setIsSearchActive(true);
      setSearchSuggestions(result.suggestions || []);
    } catch (err) { if (seq === searchSeqRef.current) alert(`${t('errorTitle')}: ${err}`); }
    finally { if (seq === searchSeqRef.current) setSearching(false); }
  }, [rootPath, currentPath]);

  const handleClearSearch = useCallback(() => {
    searchSeqRef.current++;
    api.cancelSearch().catch(() => {});
    setIsSearchActive(false); setSearchResults(null); setSearchSuggestions([]);
    setSelected(new Set()); setPreviewPath(null);
  }, []);

  const handleSelect = (path: string, multi: boolean) => {
    setPreviewPath(path);
    setSelected((prev) => { const n = new Set(multi ? prev : []); if (n.has(path)) n.delete(path); else n.add(path); return n; });
  };
  const handleSelectRange = (paths: string[]) => { setPreviewPath(paths[paths.length - 1]); setSelected(new Set(paths)); };
  const handleDoubleClick = async (entry: FileEntry | { path: string; isDirectory: boolean } | string) => {
    const filePath = typeof entry === 'string' ? entry : entry.path;
    const isDir = typeof entry === 'string' ? false : entry.isDirectory;
    // Extract extension from the basename only, so directory dots don't corrupt it
    const baseName = filePath.split(/[/\\]/).pop() || filePath;
    const dotIdx = baseName.lastIndexOf('.');
    const ext = typeof entry === 'string' ? (dotIdx > 0 ? baseName.slice(dotIdx).toLowerCase() : '') : ('extension' in entry ? entry.extension : '');

    if (isDir) { await navigate(filePath); return; }
    // Handle archive files
    const ARCHIVE_EXT = ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'];
    if (ARCHIVE_EXT.includes(ext)) {
      try {
        const archiveEntries = await api.listArchive(filePath);
        if (archiveEntries && archiveEntries.length > 0) {
          const virtualEntries: FileEntry[] = archiveEntries.map((e: any) => ({
            name: e.name.split('/').pop() || e.name,
            path: filePath + '::' + e.name,
            isDirectory: e.isDir,
            size: e.size,
            modified: e.date,
            extension: e.isDir ? '' : ('.' + (e.name.split('.').pop() || '')),
          }));
          setEntries(virtualEntries);
          setCurrentPath(filePath + '::');
        }
      } catch { await api.openFile(filePath); }
      return;
    }
    await api.openFile(filePath);
  };

  const handleMkdir = async () => {
    setMkdirName('');
    setShowMkdirDialog(true);
  };

  const confirmMkdir = async () => {
    if (!mkdirName.trim()) { setShowMkdirDialog(false); return; }
    try {
      await api.createFolder(currentPath, mkdirName.trim());
      await refresh(currentPath);
    } catch (err) { alert(`${t('errorTitle')}: ${err}`); }
    setShowMkdirDialog(false);
  };

  const [showCreateFileDialog, setShowCreateFileDialog] = useState(false);
  const [createFileName, setCreateFileName] = useState('');
  const [createFileType, setCreateFileType] = useState('txt');
  const [editingPath, setEditingPath] = useState<string | null>(null);
  const [installedApps, setInstalledApps] = useState<{ name: string; path: string; icon: string }[]>([]);
  const [showOpenWithDialog, setShowOpenWithDialog] = useState(false);
  const [showUnzipDialog, setShowUnzipDialog] = useState(false);
  const [propertiesEntry, setPropertiesEntry] = useState<FileEntry | null>(null);

  const handleCreateFile = async () => {
    setCreateFileName('');
    setCreateFileType('txt');
    setShowCreateFileDialog(true);
  };

  const confirmCreateFile = async () => {
    const baseName = createFileName.trim() || t('newFile');
    const fullName = baseName.includes('.') ? baseName : `${baseName}.${createFileType}`;
    try {
      await api.createFile(currentPath, fullName);
      await refresh(currentPath);
    } catch (err) { alert(`${t('errorTitle')}: ${err}`); }
    setShowCreateFileDialog(false);
  };

  const confirmRename = async (newName: string) => {
    if (!editingPath || !newName.trim()) { setEditingPath(null); return; }
    try {
      await api.undoableRename(editingPath, newName.trim());
      setEditingPath(null);
      await refresh(currentPath);
    } catch (err) { alert(`${t('errorTitle')}: ${err}`); }
  };

  const handleDelete = useCallback(async () => {
    if (selected.size === 0) return;
    if (!confirm(`${t('confirmDelete')} (${selected.size})`)) return;
    await api.undoableDelete(Array.from(selected)); setSelected(new Set()); setPreviewPath(null); await refresh(currentPath);
  }, [selected, currentPath, refresh, t]);

  const handleCopy = useCallback(() => { if (selected.size > 0) setClipboard({ paths: Array.from(selected), mode: 'copy' }); }, [selected]);
  const handleMove = useCallback(() => { if (selected.size > 0) setClipboard({ paths: Array.from(selected), mode: 'move' }); }, [selected]);

  const handlePaste = useCallback(async () => {
    if (!clipboard) return;
    if (clipboard.mode === 'copy') await api.copyFiles(clipboard.paths, currentPath);
    else { await api.undoableMove(clipboard.paths, currentPath); setClipboard(null); }
    setSelected(new Set()); await refresh(currentPath);
  }, [clipboard, currentPath, refresh]);

  const [showZipDialog, setShowZipDialog] = useState(false);
  const [zipName, setZipName] = useState('archive.zip');

  const handleZip = async () => {
    if (selected.size === 0) return;
    setZipName('archive.zip');
    setShowZipDialog(true);
  };

  const confirmZip = async () => {
    setShowZipDialog(false);
    const name = zipName.trim() || 'archive.zip';
    const output = name.endsWith('.zip') ? name : name + '.zip';
    // Build path cross-platform (handle both \ and /) — skip in archive pseudo-paths
    const sep = currentPath.includes('/') && !currentPath.includes('\\') ? '/' : '\\';
    const baseDir = currentPath.includes('::') ? currentPath.split('::')[0].replace(/[/\\][^/\\]*$/, '') : currentPath;
    const fullPath = baseDir + sep + output;
    setZipProgress(0);
    const iv = setInterval(() => { api.getZipProgress().then(({ percent }) => setZipProgress(percent)).catch(() => {}); }, 200);
    try {
      await api.zipFiles(Array.from(selected), fullPath);
      setZipProgress(100);
      await refresh(baseDir);
    } catch (err) {
      alert(`${t('errorTitle')}: ${err}`);
    } finally {
      clearInterval(iv);
      setTimeout(() => setZipProgress(null), 2000);
    }
  };

  const handleUnzip = async () => {
    // Check if we're viewing an archive (currentPath contains '::')
    if (currentPath.includes('::')) {
      const archivePath = currentPath.split('::')[0];
      const destDir = archivePath.replace(/\.[^.]+$/, '') + '_extracted';
      try {
        // Check free space before unpacking, so a full drive does not break.
        const entries = await api.listArchive(archivePath);
        const needed = entries.reduce((s, e) => s + (e.size || 0), 0);
        const space = await api.freeSpace(archivePath);
        if (space.free >= 0 && needed > 0 && space.free < needed) {
          alert(`${t('errorTitle')}: not enough free space`);
          return;
        }
      } catch {}
      try {
        const result = await api.unzip(archivePath, destDir);
        if (result.ok) {
          alert(`${t('done')} ${result.count} ${t('statusBarFiles')}: ${destDir}`);
          await refresh(destDir);
        } else {
          alert(`${t('errorTitle')}: ${result.error}`);
        }
      } catch (err) { alert(`${t('errorTitle')}: ${err}`); }
    }
  };

  const openWithApp = async (appPath: string) => {
    if (!previewPath) return;
    setShowOpenWithDialog(false);
    await api.openWith(previewPath, appPath);
  };

  const handleUp = async () => {
    try {
      if (!currentPath || currentPath.includes('::')) return;
      // Compute parent path locally instead of IPC call
      const isWin = /^[A-Za-z]:/.test(currentPath) || currentPath.includes('\\');
      const parent = isWin
        ? currentPath.substring(0, Math.max(currentPath.lastIndexOf('\\'), 0))
        : currentPath.substring(0, Math.max(currentPath.lastIndexOf('/'), 0));
      if (parent && parent !== currentPath) await navigate(parent);
    } catch (err) { console.error('handleUp failed:', err); }
  };
  const handleRefresh = useCallback(() => { refresh(currentPath).catch(() => {}); }, [currentPath, refresh]);
  const handleSelectAll = useCallback(() => {
    const paths = isSearchActive && searchResults ? searchResults.map((r) => r.path) : entries.map((e) => e.path);
    setSelected(new Set(paths));
  }, [isSearchActive, searchResults, entries]);
  const handleContextMenu = (path: string, x: number, y: number) => { setPreviewPath(path); setContextMenu({ x, y }); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isInputFocused()) return;
      const c = e.ctrlKey || e.metaKey;
      if (e.key === 'Delete') { e.preventDefault(); handleDelete(); }
      else if (c && e.key === 'c') { e.preventDefault(); handleCopy(); }
      else if (c && e.key === 'x') { e.preventDefault(); handleMove(); }
      else if (c && e.key === 'v') { e.preventDefault(); handlePaste(); }
      else if (c && e.key === 'a') { e.preventDefault(); handleSelectAll(); }
      else if (e.key === 'F5') { e.preventDefault(); handleRefresh(); }
      else if (e.key === 'Backspace') { e.preventDefault(); handleUp(); }
      else if (e.key === ' ') {
        e.preventDefault();
        if (selected.size === 1) setQuickPreviewPath(Array.from(selected)[0]);
      }
      else if (e.key === 'Escape') {
        if (quickPreviewPath) setQuickPreviewPath(null);
        else if (isSearchActive) handleClearSearch();
        else if (editingPath) setEditingPath(null);
        else setSelected(new Set());
      }
      else if (e.key === 'F2') {
        e.preventDefault();
        if (selected.size === 1) { const p = Array.from(selected)[0]; setEditingPath(p); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDelete, handleCopy, handleMove, handlePaste, handleSelectAll, handleRefresh, handleClearSearch, isSearchActive, editingPath, selected, quickPreviewPath]);

  const fc = entries.filter((e) => !e.isDirectory).length;
  const fdc = entries.filter((e) => e.isDirectory).length;

  if (initState === 'loading') return (
    <div className="h-screen flex flex-col items-center justify-center loading-screen gap-4">
      <div className="w-12 h-12 border-2 rounded-full animate-spin" style={{ borderColor: 'var(--color-surface-border)', borderTopColor: 'var(--color-accent)' }} />
      <div className="text-center">
        <p className="font-semibold text-lg" style={{ color: 'var(--color-text)' }}>{t('appName')}</p>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>{t('connecting')}</p>
      </div>
    </div>
  );

  if (initState === 'error') return (
    <div className="h-screen flex flex-col items-center justify-center loading-screen gap-4 px-6 text-center">
      <span className="text-4xl">⚠️</span>
      <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>{t('errorTitle')}</h2>
      <p className="text-sm max-w-md" style={{ color: 'var(--color-text-muted)' }}>{initError}</p>
      <button type="button" onClick={bootstrap} className="btn-primary mt-2">{t('retry')}</button>
    </div>
  );

  return (
    <div className="h-screen flex flex-col" style={{ background: 'var(--color-surface)', color: 'var(--color-text)' }}>
      <header className="app-header px-4 py-2.5 flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold" style={{ background: 'linear-gradient(135deg, var(--color-accent), var(--color-accent-hover))', boxShadow: '0 4px 12px color-mix(in srgb, var(--color-accent) 30%, transparent)' }}>FQ</div>
          <div>
            <h1 className="text-[15px] font-semibold leading-tight" style={{ color: 'var(--color-text)' }}>{t('appName')}</h1>
            <p className="text-[10px] leading-tight" style={{ color: 'var(--color-text-muted)' }}>{t('appSubtitle')}</p>
          </div>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ background: 'var(--color-surface)' }}>
          {[{ m: 'table' as const, i: '▦', ti: t('table') }, { m: 'cards' as const, i: '▧', ti: t('cards') }].map((v) => (
            <Tooltip key={v.m} label={v.ti}>
              <button type="button" onClick={() => setViewMode(v.m)} className="p-1.5 rounded-md transition-all"
                style={{ background: viewMode === v.m ? 'var(--color-surface-lighter)' : 'transparent', color: viewMode === v.m ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>{v.i}</button>
            </Tooltip>
          ))}
        </div>
        <Tooltip label={x('ruTitle')} align="right">
          <button type="button" onClick={() => { setRulesOpen(!rulesOpen); if (!rulesOpen) { setShowStats(false); setActivityOpen(false); setTrashOpen(false); setWorkspacesOpen(false); } }} className="p-2 rounded-lg transition-all"
          style={{ color: rulesOpen ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>{'🧩'}</button>
        </Tooltip>
        <Tooltip label={x('wsTitle')} align="right">
          <button type="button" onClick={() => { setWorkspacesOpen(!workspacesOpen); if (!workspacesOpen) { setShowStats(false); setActivityOpen(false); setTrashOpen(false); } }} className="p-2 rounded-lg transition-all"
          style={{ color: workspacesOpen ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>{'🗂️'}</button>
        </Tooltip>
        <Tooltip label={x('actTitle')} align="right">
          <button type="button" onClick={() => { setActivityOpen(!activityOpen); if (!activityOpen) { setShowStats(false); setTrashOpen(false); } }} className="p-2 rounded-lg transition-all"
          style={{ color: activityOpen ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>{'📜'}</button>
        </Tooltip>
        <Tooltip label={x('trTitle')} align="right">
          <button type="button" onClick={() => { setTrashOpen(!trashOpen); if (!trashOpen) { setShowStats(false); setActivityOpen(false); } }} className="p-2 rounded-lg transition-all"
          style={{ color: trashOpen ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>{'🗑️'}</button>
        </Tooltip>
        <Tooltip label={t('aiStats')} align="right">
          <button type="button" onClick={() => { setShowStats(!showStats); if (!showStats) { setActivityOpen(false); setTrashOpen(false); } }} className="p-2 rounded-lg transition-all"
          style={{ color: showStats ? 'var(--color-accent)' : 'var(--color-text-muted)' }}>{'📊'}</button>
        </Tooltip>
        <Tooltip label={settings.lang === 'ru' ? 'Справка' : 'Help'} align="right">
          <button type="button" onClick={() => setHelpOpen(true)} className="p-2 rounded-lg transition-all"
            style={{ color: 'var(--color-text-muted)' }}>❓</button>
        </Tooltip>
        <Tooltip label={t('settings')} align="right">
          <button type="button" onClick={() => setSettingsOpen(true)} className="p-2 rounded-lg transition-all" style={{ color: 'var(--color-text-muted)' }}>⚙️</button>
        </Tooltip>
      </header>

      <SearchBar mode={searchMode} isSearchActive={isSearchActive} searching={searching}
        resultCount={searchResults?.length || 0}
        deviceWide={searchDeviceWide} onSearch={handleSearch} onModeChange={setSearchMode}
        onDeviceWideChange={setSearchDeviceWide} onClear={handleClearSearch} />

      <Toolbar currentPath={currentPath} onNavigate={navigate} onPickRoot={handlePickRoot} onIndex={handleIndex}
        onMkdir={handleMkdir} onCreateFile={handleCreateFile} onDelete={handleDelete} onCopy={handleCopy} onMove={handleMove} onZip={handleZip}
        onUp={handleUp} onRefresh={handleRefresh} onCompare={() => setCompareOpen(true)}
        onDuplicates={() => setDupesOpen(true)} indexing={indexing} zipProgress={zipProgress}>
        {clipboard && <button type="button" onClick={handlePaste} className="toolbar-btn" style={{ color: 'var(--color-accent)' }}>📌 {t('paste')} ({clipboard.paths.length})</button>}
        {currentPath.includes('::') && (
          <button type="button" onClick={() => setShowUnzipDialog(true)} className="toolbar-btn" style={{ color: 'var(--color-accent)' }}>{t('archive')}</button>
        )}
        <Suspense fallback={null}>
          <RenameButton selectedPaths={Array.from(selected).filter((p) => { const e = entries.find((x) => x.path === p); const s = searchResults?.find((x) => x.path === p); return e ? !e.isDirectory : !!s; })}
            allSelectedPaths={Array.from(selected)}
            onRenamed={() => { refresh(currentPath); }} />
        </Suspense>
      </Toolbar>

      <IndexProgressBar progress={indexProgress} />

      {/* Stats Panel - shows as overlay when toggled */}
      {showStats && !isSearchActive && (
        <div className="absolute right-0 top-12 bottom-8 w-80 z-40 animate-slide-in" 
          style={{ background: 'var(--color-surface-light)', borderLeft: '1px solid var(--color-surface-border)', boxShadow: '-8px 0 24px rgba(0,0,0,0.3)' }}>
          <div className="flex items-center justify-between px-3 py-2" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
            <span className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>{t('aiStats')}</span>
            <button type="button" onClick={() => setShowStats(false)} className="p-1 rounded" style={{ color: 'var(--color-text-muted)' }}>✕</button>
          </div>
                      <Suspense fallback={null}><StatsPanel entries={entries} currentPath={currentPath} /></Suspense>
        </div>
      )}

      {showZipDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-sm mx-4 rounded-2xl overflow-hidden animate-in" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--color-surface-border)' }}>
              <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>{t('zip')}</h3>
            </div>
            <div className="px-6 py-4 space-y-3">
              <div>
                <label className="text-xs font-medium mb-2 block" style={{ color: 'var(--color-text-muted)' }}>{t('name')}:</label>
                <input type="text" value={zipName} onChange={(e) => setZipName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmZip(); if (e.key === 'Escape') setShowZipDialog(false); }}
                  placeholder="archive.zip" autoFocus
                  className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
              </div>
              <div className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                {currentPath}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                {selected.size} {t('statusBarFiles')}
              </div>
            </div>
            <div className="px-6 py-3 flex gap-2 justify-end border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
              <button type="button" onClick={() => setShowZipDialog(false)} className="btn-secondary">{t('cancel')}</button>
              <button type="button" onClick={confirmZip} className="btn-primary">{t('done')}</button>
            </div>
          </div>
        </div>
      )}

      {isSearchActive && searchResults ? (
        <ResultList results={searchResults} selected={selected} previewPath={previewPath} query={lastSearchQuery}
          showSnippets={searchMode !== 'name'}
          suggestions={searchSuggestions}
          onSelect={handleSelect} onSelectRange={handleSelectRange}
          onDoubleClick={handleDoubleClick}
          onContextMenu={handleContextMenu} />
      ) : (
        <FileBrowser quickAccess={quickAccess} drives={drives} currentPath={currentPath} entries={entries}
          selected={selected} showRelevance={false} previewPath={previewPath} viewMode={viewMode}
          sidebarWidth={settings.sidebarWidth} previewWidth={settings.previewWidth}
          editingPath={editingPath} onConfirmRename={confirmRename} fileMeta={fileMeta}
          onNavigate={navigate} onSelect={handleSelect} onSelectRange={handleSelectRange}
          onDoubleClick={handleDoubleClick} onContextMenu={handleContextMenu}
          onSidebarResize={(w) => updateSettings({ sidebarWidth: w })}
          onPreviewResize={(w) => updateSettings({ previewWidth: w })} />
      )}

      <StatusBar totalFiles={isSearchActive ? searchResults?.length ?? 0 : fc} totalFolders={isSearchActive ? 0 : fdc} selectedCount={selected.size} clipboardMode={clipboard?.mode ?? null} />

      {contextMenu && <ContextMenu x={contextMenu.x} y={contextMenu.y} onClose={() => setContextMenu(null)} actions={[
        { label: t('contextOpen'), icon: '📂', onClick: () => { const p = previewPath; if (!p) return; const e = entries.find((x) => x.path === p); if (e?.isDirectory) navigate(p); else api.openFile(p); } },
        { label: t('contextOpen'), icon: '⚙️', onClick: async () => {
          if (!previewPath) return;
          const apps = await api.getAppsForFile(previewPath);
          setInstalledApps(apps);
          setShowOpenWithDialog(true);
        }},
        { label: `${t('rename')} (F2)`, icon: '✏️', onClick: () => { if (previewPath) { setSelected(new Set([previewPath])); setEditingPath(previewPath); } } },
        { label: x('fmTitle'), icon: '🏷️', onClick: () => {
          const targets = selected.size > 0 ? Array.from(selected) : (previewPath ? [previewPath] : []);
          if (targets.length > 0) setMetaTargets(targets);
        } },
        { label: t('contextCopy'), icon: '📋', onClick: handleCopy, disabled: selected.size === 0 },
        { label: t('contextMove'), icon: '✂️', onClick: handleMove, disabled: selected.size === 0 },
        { label: t('contextPaste'), icon: '📌', onClick: handlePaste, disabled: !clipboard },
        { separator: true, label: '', onClick: () => {} },
        { label: t('contextDelete'), icon: '🗑️', onClick: handleDelete, disabled: selected.size === 0, danger: true },
        { label: t('contextZip'), icon: '📦', onClick: handleZip, disabled: selected.size === 0 },
        { separator: true, label: '', onClick: () => {} },
        { label: t('properties'), icon: 'ℹ️', onClick: () => { const e = entries.find((x) => x.path === previewPath); if (e) setPropertiesEntry(e); } },
      ]} />}

      {activityOpen && (
        <Suspense fallback={null}><ActivityFeed open={activityOpen} onClose={() => setActivityOpen(false)} onReverted={handleRefresh} /></Suspense>
      )}
      {trashOpen && (
        <Suspense fallback={null}><TrashPanel open={trashOpen} onClose={() => setTrashOpen(false)} onRestored={handleRefresh} /></Suspense>
      )}
      {workspacesOpen && (
        <Suspense fallback={null}>
          <WorkspacesPanel open={workspacesOpen} onClose={() => setWorkspacesOpen(false)}
            onNavigate={(path) => { navigate(path); setWorkspacesOpen(false); }} />
        </Suspense>
      )}
      {rulesOpen && (
        <Suspense fallback={null}><RulesPanel open={rulesOpen} onClose={() => setRulesOpen(false)} onApplied={handleRefresh} /></Suspense>
      )}

      {compareOpen && (
        <Suspense fallback={null}><CompareDialog open={compareOpen} currentPath={currentPath} onClose={() => setCompareOpen(false)} /></Suspense>
      )}
      {dupesOpen && (
        <Suspense fallback={null}><DuplicatesDialog open={dupesOpen} currentPath={currentPath} onClose={() => setDupesOpen(false)} onChanged={handleRefresh} /></Suspense>
      )}
      {quickPreviewPath && (
        <Suspense fallback={null}><QuickPreview filePath={quickPreviewPath} onClose={() => setQuickPreviewPath(null)} /></Suspense>
      )}

      <Suspense fallback={null}>
        <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
        <PropertiesDialog open={!!propertiesEntry} entry={propertiesEntry} onClose={() => setPropertiesEntry(null)} />
        <FileMetaDialog open={metaTargets.length > 0} paths={metaTargets} onClose={() => setMetaTargets([])}
          onSaved={() => { if (currentPath) refresh(currentPath).catch(() => {}); }} />
        <AiAssistant currentPath={currentPath} entries={entries} selectedPaths={selected} onNavigate={navigate} onRefresh={handleRefresh} />
      </Suspense>

      {showMkdirDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-sm mx-4 rounded-2xl overflow-hidden animate-in" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--color-surface-border)' }}>
              <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>{t('newFolder')}</h3>
            </div>
            <div className="px-6 py-4">
              <input type="text" value={mkdirName} onChange={(e) => setMkdirName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmMkdir(); if (e.key === 'Escape') setShowMkdirDialog(false); }}
                placeholder={t('newFolder') + '...'} autoFocus
                className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
                style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
            </div>
            <div className="px-6 py-3 flex gap-2 justify-end border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
              <button type="button" onClick={() => setShowMkdirDialog(false)} className="btn-secondary">{t('cancel')}</button>
              <button type="button" onClick={confirmMkdir} className="btn-primary">{t('done')}</button>
            </div>
          </div>
        </div>
      )}

      {showCreateFileDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-md mx-4 rounded-2xl overflow-hidden animate-in" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--color-surface-border)' }}>
              <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>{t('newFile')}</h3>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="text-xs font-medium mb-2 block" style={{ color: 'var(--color-text-muted)' }}>{t('fileType')}:</label>
                <div className="grid grid-cols-2 gap-2">
                  {FILE_TYPES.map((ft) => (
                    <button key={ft.ext} type="button" onClick={() => setCreateFileType(ft.ext)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] transition-all text-left"
                      style={{ border: `1px solid ${createFileType === ft.ext ? 'var(--color-accent)' : 'var(--color-surface-border)'}`, background: createFileType === ft.ext ? 'color-mix(in srgb, var(--color-accent) 10%, transparent)' : 'var(--color-surface)', color: createFileType === ft.ext ? 'var(--color-accent)' : 'var(--color-text)' }}>
                      <span className="text-base">{ft.icon}</span>
                      <span>{ft.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium mb-2 block" style={{ color: 'var(--color-text-muted)' }}>{t('fileName')}:</label>
                <input type="text" value={createFileName} onChange={(e) => setCreateFileName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmCreateFile(); if (e.key === 'Escape') setShowCreateFileDialog(false); }}
                  placeholder={`${t('newFile')}.${createFileType}`} autoFocus
                  className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
              </div>
            </div>
            <div className="px-6 py-3 flex gap-2 justify-end border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
              <button type="button" onClick={() => setShowCreateFileDialog(false)} className="btn-secondary">{t('cancel')}</button>
              <button type="button" onClick={confirmCreateFile} className="btn-primary">{t('done')}</button>
            </div>
          </div>
        </div>
      )}

      {showOpenWithDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-sm mx-4 rounded-2xl overflow-hidden animate-in" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--color-surface-border)' }}>
              <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>{t('contextOpen')}</h3>
              {previewPath && <p className="text-xs mt-1 truncate" style={{ color: 'var(--color-text-muted)' }}>{previewPath.split(/[/\\]/).pop()}</p>}
            </div>
            <div className="px-4 py-3 max-h-[300px] overflow-y-auto">
              {installedApps.length === 0 ? (
                <p className="text-sm py-4 text-center" style={{ color: 'var(--color-text-muted)' }}>{t('noResults')}</p>
              ) : (
                <div className="space-y-0.5">
                  {installedApps.map((app) => (
                    <button key={app.path} type="button" onClick={() => openWithApp(app.path)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-all text-left"
                      style={{ color: 'var(--color-text)' }}
                      title={app.path}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-surface-lighter)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                      <span className="text-lg w-6 text-center shrink-0">{app.icon}</span>
                      <span className="truncate">{app.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="px-6 py-3 flex justify-between border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
              <button type="button" onClick={async () => {
                const exe = await api.pickExe();
                if (exe && previewPath) { setShowOpenWithDialog(false); await api.openWith(previewPath, exe); }
              }} className="btn-secondary">{t('open')}</button>
              <button type="button" onClick={() => setShowOpenWithDialog(false)} className="btn-secondary">{t('cancel')}</button>
            </div>
          </div>
        </div>
      )}

      {showUnzipDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-sm mx-4 rounded-2xl overflow-hidden animate-in" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--color-surface-border)' }}>
              <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>{t('archive')}</h3>
            </div>
            <div className="px-6 py-4 text-[13px]" style={{ color: 'var(--color-text)' }}>
              <p>{t('archive')}</p>
              <p className="mt-1 font-medium break-all" style={{ color: 'var(--color-accent)' }}>
                {currentPath.split('::')[0].replace(/\.[^.]+$/, '') + '_extracted'}
              </p>
            </div>
            <div className="px-6 py-3 flex gap-2 justify-end border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
              <button type="button" onClick={() => setShowUnzipDialog(false)} className="btn-secondary">{t('cancel')}</button>
              <button type="button" onClick={() => { setShowUnzipDialog(false); handleUnzip(); }} className="btn-primary">{t('archive')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

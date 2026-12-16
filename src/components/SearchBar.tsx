import { useState, useEffect, useRef, useCallback } from 'react';
import type { SearchMode } from '../types';
import { useTranslation } from '../i18n';
import { suggestCorrection } from '../utils/fuzzy';
import { Toggle } from './Toggle';

const SEARCH_HISTORY_KEY = 'sfm-search-history';
const MAX_HISTORY = 10;

interface SearchBarProps {
  mode: SearchMode;
  isSearchActive: boolean;
  searching?: boolean;
  resultCount?: number;
  deviceWide: boolean;
  onSearch: (query: string, mode: SearchMode, deviceWide?: boolean) => void;
  onModeChange: (mode: SearchMode) => void;
  onDeviceWideChange: (v: boolean) => void;
  onClear: () => void;
}

function loadSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveSearchHistory(history: string[]): void {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
  } catch {}
}

function addToHistory(query: string): string[] {
  const history = loadSearchHistory();
  const filtered = history.filter(h => h.toLowerCase() !== query.toLowerCase());
  return [query, ...filtered].slice(0, MAX_HISTORY);
}

export function SearchBar({ mode, isSearchActive, searching, resultCount = 0, deviceWide, onSearch, onModeChange, onDeviceWideChange, onClear }: SearchBarProps) {
  const { t } = useTranslation();
  const [localQuery, setLocalQuery] = useState('');
  const [correction, setCorrection] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localQueryRef = useRef(localQuery);
  localQueryRef.current = localQuery;
  const inputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  // Load history on mount
  useEffect(() => {
    setHistory(loadSearchHistory());
  }, []);

  // Close history dropdown on outside click
  useEffect(() => {
    if (!showHistory) return;
    const handleClick = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        setShowHistory(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showHistory]);

  // Keyboard shortcuts: Ctrl+F (name search), Ctrl+Shift+F (content search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        onModeChange('name');
        inputRef.current?.focus();
      } else if (e.ctrlKey && e.shiftKey && e.key === 'F') {
        e.preventDefault();
        onModeChange('description');
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onModeChange]);

  const MODES: { id: SearchMode; label: string; hint: string; icon: string }[] = [
    { id: 'name', label: t('searchByName'), hint: t('searchHintName'), icon: '📁' },
    { id: 'description', label: t('searchByDescription'), hint: t('searchHintDescription'), icon: '📝' },
  ];
  const currentMode = MODES.find((m) => m.id === mode);

  // Check for typos as user types
  useEffect(() => {
    if (localQuery.length >= 3) {
      const corr = suggestCorrection(localQuery);
      setCorrection(corr && corr !== localQuery.toLowerCase() ? corr : null);
    } else {
      setCorrection(null);
    }
  }, [localQuery]);

  // Auto-search with debounce — only triggers search in App, NO re-render of App on keystroke
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!localQuery.trim() || localQuery.trim().length < 2) return;
    debounceRef.current = setTimeout(() => {
      onSearch(localQuery, mode, deviceWide);
    }, 600);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [localQuery, mode, deviceWide]);

  // Stop a running search as soon as the input is empty.
  useEffect(() => {
    if (!localQuery.trim()) onClear();
  }, [localQuery, onClear]);

  const applyCorrection = () => {
    if (correction) setLocalQuery(correction);
  };

  const handleClear = () => {
    setLocalQuery('');
    setCorrection(null);
    setShowHistory(false);
    onClear();
  };

  const executeSearch = useCallback((query: string) => {
    if (!query.trim()) return;
    const newHistory = addToHistory(query.trim());
    setHistory(newHistory);
    saveSearchHistory(newHistory);
    setShowHistory(false);
    onSearch(query, mode, deviceWide);
  }, [onSearch, mode, deviceWide]);

  const filteredHistory = history.filter(h =>
    h.toLowerCase().includes(localQuery.toLowerCase()) && h.toLowerCase() !== localQuery.toLowerCase()
  );

  return (
    <div className="px-4 py-3" style={{ background: 'var(--color-surface-light)', borderBottom: '1px solid var(--color-surface-border)' }}>
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex rounded-xl p-0.5 text-[13px] shrink-0" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)' }}>
          {MODES.map((m) => (
            <button key={m.id} type="button" onClick={() => onModeChange(m.id)} 
              className="px-4 py-1.5 rounded-lg transition-all duration-200 flex items-center gap-1.5"
              style={{ 
                background: mode === m.id ? 'var(--color-accent)' : 'transparent', 
                color: mode === m.id ? 'white' : 'var(--color-text-muted)', 
                fontWeight: mode === m.id ? 500 : 400,
                boxShadow: mode === m.id ? '0 2px 8px var(--color-accent-glow)' : 'none'
              }}
              title={m.hint}>
              <span>{m.icon}</span>
              <span>{m.label}</span>
            </button>
          ))}
        </div>
        <div className="flex-1 relative min-w-[200px]" ref={historyRef}>
          <input ref={inputRef} type="text" value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            onFocus={() => { if (!localQuery && history.length > 0) setShowHistory(true); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { executeSearch(localQuery); }
              if (e.key === 'Escape') { handleClear(); }
              if (e.key === 'ArrowDown' && showHistory && filteredHistory.length > 0) {
                e.preventDefault();
                setLocalQuery(filteredHistory[0]);
              }
            }}
            placeholder={currentMode?.hint || t('searchHintName')}
            className="search-input" />
          <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--color-text-muted)' }}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" /><path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          </div>
          {localQuery && <button type="button" onClick={handleClear} className="absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--color-text-muted)' }}>✕</button>}
          
          {/* Search history dropdown */}
          {showHistory && filteredHistory.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 rounded-xl overflow-hidden z-50"
              style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 8px 32px rgba(0,0,0,0.3)' }}>
              {filteredHistory.slice(0, 5).map((h, i) => (
                <button key={i} type="button"
                  onClick={() => { setLocalQuery(h); executeSearch(h); }}
                  className="w-full px-3 py-2 text-left text-[12px] flex items-center gap-2 transition-all"
                  style={{ color: 'var(--color-text-muted)' }}
                  onMouseEnter={(e) => { (e.target as HTMLElement).style.background = 'var(--color-surface-lighter)'; }}
                  onMouseLeave={(e) => { (e.target as HTMLElement).style.background = 'transparent'; }}>
                  <span style={{ opacity: 0.4 }}>🕐</span>
                  <span>{h}</span>
                </button>
              ))}
              <div className="px-3 py-1.5 text-[10px] flex justify-between"
                style={{ borderTop: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)', opacity: 0.5 }}>
                <span>{history.length} {history.length === 1 ? 'search' : 'searches'}</span>
                <button type="button" onClick={(e) => { e.stopPropagation(); localStorage.removeItem(SEARCH_HISTORY_KEY); setHistory([]); setShowHistory(false); }}
                  className="hover:underline">Clear</button>
              </div>
            </div>
          )}
        </div>
        <label className="flex items-center gap-1.5 text-[12px] shrink-0 cursor-pointer select-none" style={{ color: 'var(--color-text-muted)' }}>
          <Toggle checked={deviceWide} onChange={onDeviceWideChange} size="sm" />
          {t('allDevice')}
        </label>
        <button type="button" onClick={() => executeSearch(localQuery)} disabled={searching} 
          className={`btn-primary ${searching ? 'searching-active' : ''}`}
          style={{ 
            minWidth: '140px',
            transition: 'all 0.3s ease',
            position: 'relative',
            overflow: 'hidden',
          }}>
          {searching ? (
            <span className="flex items-center gap-2">
              <span className="spinner"></span>
              <span>{t('searching')}</span>
              {resultCount > 0 && (
                <span className="text-[10px] opacity-70">({resultCount})</span>
              )}
            </span>
          ) : (
            `🔍 ${t('searchButton')}`
          )}
        </button>
        {isSearchActive && <button type="button" onClick={handleClear} className="text-[13px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>{t('backToFiles')}</button>}
      </div>
      {correction && (
        <div className="mt-1.5 px-1 flex items-center gap-2">
          <span className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>{t('possiblyMeant')}</span>
          <button type="button" onClick={applyCorrection} className="text-[12px] px-2 py-0.5 rounded-md transition-all"
            style={{ background: 'var(--color-accent)', color: 'white' }}>{correction}</button>
        </div>
      )}
      {currentMode && <p className="text-[11px] mt-1.5 px-1" style={{ color: 'var(--color-text-muted)', opacity: 0.6 }}>{currentMode.hint}</p>}
    </div>
  );
}

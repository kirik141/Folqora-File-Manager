import { useEffect, useMemo, useRef, useState } from 'react';
import type { FileEntry, FileMeta, SearchResult } from '../types';
import { useSettings } from '../context/SettingsContext';
import { useTranslation } from '../i18n';
import { TranslatedFileName } from './TranslatedFileName';
import { formatSize, formatDate, getFileIcon } from '../utils/format';
import { highlightMatch } from '../utils/textHighlight';

type Row = FileEntry & { relevance?: number; snippet?: string };
type SortKey = 'name' | 'size' | 'modified' | 'relevance';
type SortDir = 'asc' | 'desc';

interface FileTableProps {
  rows: Row[];
  selected: Set<string>;
  showRelevance: boolean;
  editingPath: string | null;
  query?: string;
  onConfirmRename: (newName: string) => void;
  onSelect: (path: string, multi: boolean) => void;
  onSelectRange?: (paths: string[]) => void;
  onDoubleClick: (row: Row) => void;
  onContextMenu?: (path: string, x: number, y: number) => void;
  fileMeta?: Record<string, FileMeta>;
}

// Строки рисуем только видимые: большая папка больше не создаёт тысячи элементов.
const ROW_HEIGHT = 41;
const OVERSCAN = 8;
const VIRTUAL_MIN = 120;

const LOCALE_MAP: Record<string, string> = {
  ru: 'ru-RU', en: 'en-US', zh: 'zh-CN', es: 'es-ES',
  ja: 'ja-JP', de: 'de-DE', fr: 'fr-FR', ar: 'ar-SA',
};

function sortRows(rows: Row[], key: SortKey, dir: SortDir, lang?: string): Row[] {
  const sorted = [...rows];
  const mul = dir === 'asc' ? 1 : -1;
  const locale = lang ? LOCALE_MAP[lang] || 'en-US' : 'en-US';
  sorted.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    if (key === 'name') return mul * a.name.localeCompare(b.name, locale);
    if (key === 'size') return mul * (a.size - b.size);
    if (key === 'relevance') return mul * ((a.relevance || 0) - (b.relevance || 0));
    return mul * (a.modified - b.modified);
  });
  return sorted;
}

export function FileTable({ rows, selected, showRelevance, editingPath, query, onConfirmRename, onSelect, onSelectRange, onDoubleClick, onContextMenu, fileMeta }: FileTableProps) {
  const { settings } = useSettings();

  const { t } = useTranslation();
  const [sortKey, setSortKey] = useState<SortKey>(showRelevance ? 'relevance' : 'name');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [editValue, setEditValue] = useState('');
  const lastIndexRef = useRef<number>(-1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ top: 0, height: 0 });
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT);

  // Высота области прокрутки меняется вместе с окном.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setScroll((s) => (s.height === el.clientHeight ? s : { ...s, height: el.clientHeight }));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Новая папка или поиск — возвращаемся к началу списка.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setScroll((s) => ({ ...s, top: 0 }));
  }, [rows]);

  const sortedRows = useMemo(() => sortRows(rows, sortKey, sortDir, settings.lang), [rows, sortKey, sortDir, settings.lang]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('asc'); }
  };

  const handleClick = (row: Row, index: number, e: React.MouseEvent) => {
    if (e.shiftKey && lastIndexRef.current >= 0 && onSelectRange) {
      const start = Math.min(lastIndexRef.current, index);
      const end = Math.max(lastIndexRef.current, index);
      onSelectRange(sortedRows.slice(start, end + 1).map((r) => r.path));
    } else {
      onSelect(row.path, e.ctrlKey || e.metaKey);
      lastIndexRef.current = index;
    }
  };

  const thStyle = { color: 'var(--color-text-muted)' };
  const columnCount = showRelevance ? 5 : 3;
  const totalRows = sortedRows.length;
  const virtualize = totalRows > VIRTUAL_MIN && scroll.height > 0;
  const startIndex = virtualize ? Math.max(0, Math.floor(scroll.top / rowHeight) - OVERSCAN) : 0;
  const endIndex = virtualize
    ? Math.min(totalRows, Math.ceil((scroll.top + scroll.height) / rowHeight) + OVERSCAN)
    : totalRows;

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto overflow-x-hidden"
      onScroll={(e) => {
        // Значение берём сразу: у события React поле currentTarget потом пустое.
        const top = e.currentTarget.scrollTop;
        setScroll((s) => (s.top === top ? s : { ...s, top }));
      }}
    >
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10" style={{ background: 'var(--color-surface-light)', borderBottom: '1px solid var(--color-surface-border)' }}>
          <tr className="text-left" style={thStyle}>
            <th className="px-4 py-2.5 font-medium cursor-pointer select-none w-[45%]" style={thStyle} onClick={() => toggleSort('name')}>
              {t('name')} {sortKey === 'name' && <span style={{ color: 'var(--color-accent)' }}>{sortDir === 'asc' ? '▲' : '▼'}</span>}
            </th>
            <th className="px-4 py-2.5 font-medium cursor-pointer select-none w-[12%]" style={thStyle} onClick={() => toggleSort('size')}>
              {t('size')} {sortKey === 'size' && <span style={{ color: 'var(--color-accent)' }}>{sortDir === 'asc' ? '▲' : '▼'}</span>}
            </th>
            <th className="px-4 py-2.5 font-medium cursor-pointer select-none w-[18%]" style={thStyle} onClick={() => toggleSort('modified')}>
              {t('modified')} {sortKey === 'modified' && <span style={{ color: 'var(--color-accent)' }}>{sortDir === 'asc' ? '▲' : '▼'}</span>}
            </th>
            {showRelevance && <th className="px-4 py-2.5 font-medium cursor-pointer select-none w-[10%]" style={thStyle} onClick={() => toggleSort('relevance')}>
              {t('relevance')} {sortKey === 'relevance' && <span style={{ color: 'var(--color-accent)' }}>{sortDir === 'asc' ? '▲' : '▼'}</span>}
            </th>}
            {showRelevance && <th className="px-4 py-2.5 font-medium" style={thStyle}>{t('snippet')}</th>}
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 && (
            <tr>
              <td colSpan={showRelevance ? 5 : 3} className="px-4 py-12 text-center" style={{ color: 'var(--color-text-muted)' }}>
                <div className="flex flex-col items-center gap-2">
                  <span className="text-3xl" style={{ opacity: 0.4 }}>{rows.length === 0 ? '📂' : '🔍'}</span>
                  <span>{rows.length === 0 ? t('emptyFolder') : t('noResults')}</span>
                </div>
              </td>
            </tr>
          )}
          {virtualize && startIndex > 0 && (
            <tr aria-hidden="true"><td colSpan={columnCount} style={{ height: startIndex * rowHeight, padding: 0 }} /></tr>
          )}
          {sortedRows.slice(startIndex, endIndex).map((row, offset) => {
            const index = startIndex + offset;
            const isSelected = selected.has(row.path);
            return (
              <tr
                key={row.path}
                ref={offset === 0 ? (el) => { if (el && Math.abs(el.offsetHeight - rowHeight) > 1) setRowHeight(el.offsetHeight); } : undefined}
                className={`cursor-pointer hover-row ${isSelected ? 'is-selected' : ''}`}
                style={{
                  borderBottom: '1px solid color-mix(in srgb, var(--color-surface-border) 30%, transparent)',
                  background: isSelected ? 'color-mix(in srgb, var(--color-accent) 15%, transparent)' : 'transparent',
                }}
                onClick={(e) => handleClick(row, index, e)}
                onDoubleClick={() => onDoubleClick(row)}
                onContextMenu={(e) => { e.preventDefault(); if (!selected.has(row.path)) onSelect(row.path, false); onContextMenu?.(row.path, e.clientX, e.clientY); }}
              >
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="relative shrink-0">
                      <span className="text-lg w-6 text-center leading-none block">{row.isDirectory ? '📁' : getFileIcon(row.extension)}</span>
                      {fileMeta?.[row.path]?.color && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full"
                          style={{ background: fileMeta[row.path].color, boxShadow: '0 0 0 1.5px var(--color-surface)' }} />
                      )}
                    </span>
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      {editingPath === row.path ? (
                        <input type="text" defaultValue={row.name} autoFocus
                          className="flex-1 rounded px-1 py-0.5 text-[13px] focus:outline-none min-w-0"
                          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-accent)', color: 'var(--color-text)' }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget as HTMLInputElement).dataset.committed = '1'; onConfirmRename(e.currentTarget.value); e.currentTarget.blur(); }
                            if (e.key === 'Escape') { e.preventDefault(); (e.currentTarget as HTMLInputElement).dataset.committed = '1'; onConfirmRename(row.name); e.currentTarget.blur(); }
                          }}
                          onBlur={(e) => { if (e.target.dataset.committed === '1') { e.target.dataset.committed = ''; return; } onConfirmRename(e.target.value); }} />
                      ) : (
                        <span className="truncate" style={{ color: 'var(--color-text)' }}>{row.name}</span>
                      )}
                      <TranslatedFileName name={row.name} className="truncate text-[12px] shrink-0" style={{ color: 'var(--color-text-muted)', opacity: 0.7 }} />
                    </div>
                    {(fileMeta?.[row.path]?.tags || []).slice(0, 2).map((tag) => (
                      <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-md shrink-0"
                        style={{ background: 'color-mix(in srgb, var(--color-accent) 14%, transparent)', color: 'var(--color-accent)' }}>#{tag}</span>
                    ))}
                    {(fileMeta?.[row.path]?.tags || []).length > 2 && (
                      <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>
                        +{(fileMeta?.[row.path]?.tags || []).length - 2}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-2 tabular-nums" style={{ color: 'var(--color-text-muted)' }}>{formatSize(row.size, settings.lang, row.isDirectory)}</td>
                <td className="px-4 py-2 tabular-nums text-[13px]" style={{ color: 'var(--color-text-muted)' }}>{formatDate(row.modified, settings.lang)}</td>
                {showRelevance && (
                <td className="px-4 py-2" title={`${row.path}\n${t('size')}: ${formatSize(row.size, settings.lang, row.isDirectory)}\n${t('modified')}: ${formatDate(row.modified, settings.lang)}`}>
                    {row.relevance != null && (
                      <span className="inline-flex px-2 py-0.5 rounded-md text-xs font-medium" style={{
                        background: row.relevance >= 70 ? 'color-mix(in srgb, #10b981 15%, transparent)' : row.relevance >= 40 ? 'color-mix(in srgb, #f59e0b 15%, transparent)' : 'var(--color-surface-lighter)',
                        color: row.relevance >= 70 ? '#34d399' : row.relevance >= 40 ? '#fbbf24' : 'var(--color-text-muted)',
                      }}>
                        {Math.round(row.relevance)}%
                      </span>
                    )}
                  </td>
                )}
                {showRelevance && (
                  <td className="px-4 py-2 text-xs max-w-xs" style={{ color: 'var(--color-text-muted)' }}>
                    {row.snippet ? (
                      <span className="truncate block">
                        {highlightMatch(row.snippet, query || '').map((part, i) =>
                          part.highlighted
                            ? <span key={i} style={{ color: 'var(--color-accent)', fontWeight: 500 }}>{part.text}</span>
                            : <span key={i}>{part.text}</span>
                        )}
                      </span>
                    ) : '—'}
                  </td>
                )}
              </tr>
            );
          })}
          {virtualize && endIndex < totalRows && (
            <tr aria-hidden="true"><td colSpan={columnCount} style={{ height: (totalRows - endIndex) * rowHeight, padding: 0 }} /></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function searchResultsToRows(results: SearchResult[]): Row[] {
  return results.map((r) => ({
    name: r.name, path: r.path, 
    isDirectory: !r.extension || r.extension === '', // Folders have no extension
    size: r.size,
    modified: r.modified, extension: r.extension, relevance: r.relevance, snippet: r.snippet,
  }));
}

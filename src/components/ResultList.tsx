import { FileTable, searchResultsToRows } from './FileTable';
import { PreviewPanel } from './PreviewPanel';
import { useTranslation } from '../i18n';
import type { SearchResult } from '../types';

interface ResultListProps {
  results: SearchResult[];
  selected: Set<string>;
  previewPath: string | null;
  query: string;
  showSnippets?: boolean;
  suggestions?: string[];
  onSelect: (path: string, multi: boolean) => void;
  onSelectRange?: (paths: string[]) => void;
  onDoubleClick: (entry: { path: string; isDirectory: boolean } | string) => void;
  onContextMenu?: (path: string, x: number, y: number) => void;
}

export function ResultList({ results, selected, previewPath, query, showSnippets = true, suggestions, onSelect, onSelectRange, onDoubleClick, onContextMenu }: ResultListProps) {
  const { t } = useTranslation();
  const rows = searchResultsToRows(results);

  // Find snippet for currently selected file
  const selectedResult = previewPath ? results.find((r) => r.path === previewPath) : null;

  return (
    <div className="flex-1 overflow-hidden flex min-w-0">
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <div className="px-4 py-2 text-[13px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)', borderBottom: '1px solid var(--color-surface-border)', background: 'color-mix(in srgb, var(--color-surface-light) 20%, transparent)' }}>
          <span className="flex items-center gap-2">
            🔍 {t('foundN')}: <span className="font-medium" style={{ color: 'var(--color-text)' }}>{results.length}</span>
          </span>
          {results.length > 0 && (
            <span className="text-[11px] flex items-center gap-3" style={{ opacity: 0.6 }}>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: '#34d399' }} />≥70%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: '#fbbf24' }} />≥40%</span>
            </span>
          )}
        </div>
        {/* Suggestions — always show when available */}
        {suggestions && suggestions.length > 0 && (
          <div className="px-4 py-2" style={{ borderBottom: '1px solid var(--color-surface-border)', background: 'color-mix(in srgb, var(--color-surface-light) 10%, transparent)' }}>
            <div className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('aiSearchHelp')}</div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((s, i) => (
                <span key={i} className="text-[11px] px-2 py-0.5 rounded-md cursor-pointer transition-all hover:opacity-80"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }}>{s}</span>
              ))}
            </div>
          </div>
        )}
        <FileTable rows={rows} selected={selected} showRelevance={showSnippets} editingPath={null} query={query} onConfirmRename={() => {}} onSelect={onSelect} onSelectRange={onSelectRange}
          onDoubleClick={(row) => onDoubleClick({ path: row.path, isDirectory: row.isDirectory })} onContextMenu={onContextMenu} />
      </div>
      <div className="shrink-0 overflow-hidden" style={{ width: 'var(--preview-width)', borderLeft: '1px solid var(--color-surface-border)', background: 'var(--color-surface)' }}>
        <PreviewPanel filePath={previewPath} searchQuery={query} snippet={selectedResult?.snippet} />
      </div>
    </div>
  );
}

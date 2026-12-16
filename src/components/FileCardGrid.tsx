import type { FileEntry, FileMeta } from '../types';
import { useSettings } from '../context/SettingsContext';
import { useTranslation } from '../i18n';
import { TranslatedFileName } from './TranslatedFileName';
import { formatSize, getFileIcon } from '../utils/format';

// Таблицу цветов держим один раз, а не создаём на каждую карточку.
const FILE_COLORS: Record<string, string> = {
  '.jpg': '#f59e0b', '.jpeg': '#f59e0b', '.png': '#f59e0b', '.gif': '#f59e0b', '.webp': '#f59e0b',
  '.pdf': '#ef4444', '.doc': '#3b82f6', '.docx': '#3b82f6', '.xls': '#10b981', '.xlsx': '#10b981',
  '.txt': '#6b7280', '.md': '#6b7280',
  '.mp3': '#8b5cf6', '.wav': '#8b5cf6', '.flac': '#8b5cf6',
  '.mp4': '#ec4899', '.avi': '#ec4899', '.mkv': '#ec4899',
  '.zip': '#f97316', '.rar': '#f97316', '.7z': '#f97316',
  '.js': '#eab308', '.ts': '#3b82f6', '.py': '#10b981',
  '.html': '#ef4444', '.css': '#3b82f6', '.json': '#6b7280',
};

function getFileColor(ext: string): string {
  return FILE_COLORS[ext.toLowerCase()] || '#6b7280';
}

interface FileCardGridProps {
  rows: FileEntry[];
  selected: Set<string>;
  editingPath: string | null;
  onConfirmRename: (newName: string) => void;
  onSelect: (path: string, multi: boolean) => void;
  onDoubleClick: (entry: FileEntry) => void;
  onContextMenu?: (path: string, x: number, y: number) => void;
  fileMeta?: Record<string, FileMeta>;
}

export function FileCardGrid({ rows, selected, editingPath, onConfirmRename, onSelect, onDoubleClick, onContextMenu, fileMeta }: FileCardGridProps) {
  const { settings } = useSettings();
  const { t } = useTranslation();
  return (
    <div className="flex-1 overflow-auto p-4">
      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full" style={{ color: 'var(--color-text-muted)' }}>
          <span className="text-4xl opacity-40 mb-3">📂</span>
          <span>{t('emptyFolder')}</span>
        </div>
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
          {rows.map((row) => {
            const isSelected = selected.has(row.path);
            const color = row.isDirectory ? 'var(--color-accent)' : getFileColor(row.extension);
            const meta = fileMeta?.[row.path];
            return (
              <div
                key={row.path}
                className="rounded-xl p-3 cursor-pointer transition-all duration-150 group"
                style={{
                  background: isSelected ? 'color-mix(in srgb, var(--color-accent) 15%, transparent)' : 'var(--color-surface-light)',
                  border: `1px solid ${isSelected ? 'var(--color-accent)' : (meta?.color || 'var(--color-surface-border)')}`,
                  borderWidth: !isSelected && meta?.color ? 2 : 1,
                }}
                onClick={(e) => onSelect(row.path, e.ctrlKey || e.metaKey)}
                onDoubleClick={() => onDoubleClick(row)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (!selected.has(row.path)) onSelect(row.path, false);
                  onContextMenu?.(row.path, e.clientX, e.clientY);
                }}
              >
                <div
                  className="w-full aspect-square rounded-lg flex items-center justify-center text-3xl mb-2"
                  style={{ background: `color-mix(in srgb, ${color} 10%, transparent)` }}
                >
                  {row.isDirectory ? '📁' : getFileIcon(row.extension)}
                </div>
                <div
                  className="text-[13px] font-medium truncate mb-0.5"
                  style={{ color: 'var(--color-text)' }}
                  title={row.name}
                >
                  {editingPath === row.path ? (
                    <input type="text" defaultValue={row.name} autoFocus
                      className="w-full rounded px-1 py-0.5 text-[13px] focus:outline-none"
                      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-accent)', color: 'var(--color-text)' }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget as HTMLInputElement).dataset.committed = '1'; onConfirmRename(e.currentTarget.value); e.currentTarget.blur(); }
                        if (e.key === 'Escape') { e.preventDefault(); (e.currentTarget as HTMLInputElement).dataset.committed = '1'; onConfirmRename(row.name); e.currentTarget.blur(); }
                      }}
                      onBlur={(e) => { if (e.target.dataset.committed === '1') { e.target.dataset.committed = ''; return; } onConfirmRename(e.target.value); }} />
                  ) : (
                    <>
                      {row.name}
                      <TranslatedFileName name={row.name} className="block text-[11px] truncate" style={{ color: 'var(--color-text-muted)', opacity: 0.7 }} />
                    </>
                  )}
                </div>
                {meta?.tags && meta.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {meta.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="text-[9px] px-1.5 py-0.5 rounded"
                        style={{ background: 'color-mix(in srgb, var(--color-accent) 14%, transparent)', color: 'var(--color-accent)' }}>#{tag}</span>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>
                    {row.isDirectory ? t('folder') : formatSize(row.size, settings.lang)}
                  </span>
                  {!row.isDirectory && row.extension && (
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded font-medium uppercase"
                      style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}
                    >
                      {row.extension.replace('.', '')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

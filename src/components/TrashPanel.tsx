import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useExtraT } from '../i18n-extra';
import { useSettings } from '../context/SettingsContext';
import { formatDate, formatSize, getFileIcon } from '../utils/format';
import { QuickPreview } from './QuickPreview';
import { Tooltip } from './Tooltip';
import type { TrashEntry } from '../types';

interface TrashPanelProps {
  open: boolean;
  onClose: () => void;
  onRestored?: () => void;
}

function dayLabel(timestamp: number, today: string, yesterday: string): string {
  const now = new Date();
  const date = new Date(timestamp);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(date, now)) return today;
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  if (sameDay(date, prev)) return yesterday;
  return date.toLocaleDateString();
}

function parentPath(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  parts.pop();
  return parts.join('\\') || filePath;
}

export function TrashPanel({ open, onClose, onRestored }: TrashPanelProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const x = useExtraT();
  const [entries, setEntries] = useState<TrashEntry[]>([]);
  const [totalSize, setTotalSize] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.trashList();
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setTotalSize(data.totalSize || 0);
    } catch {
      setEntries([]);
      setTotalSize(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3500);
    return () => clearTimeout(timer);
  }, [message]);

  if (!open) return null;

  const restore = async (entry: TrashEntry) => {
    setBusyPath(entry.originalPath);
    try {
      const ok = await api.trashRestore(entry.originalPath);
      setMessage(ok ? `${x('trRestored')}: ${entry.name}` : x('trRestoreFailed'));
      if (ok) onRestored?.();
      await load();
    } catch {
      setMessage(x('trRestoreFailed'));
    } finally {
      setBusyPath(null);
    }
  };

  const removeForever = async (entry: TrashEntry) => {
    if (!confirm(x('trConfirmDelete'))) return;
    setBusyPath(entry.originalPath);
    try {
      const ok = await api.trashDelete(entry.originalPath);
      setMessage(ok ? x('trDeleted') : x('trRestoreFailed'));
      await load();
    } finally {
      setBusyPath(null);
    }
  };

  const emptyAll = async () => {
    if (!confirm(x('trConfirmEmpty'))) return;
    await api.trashEmpty();
    setMessage(x('trDeleted'));
    await load();
  };

  const groups: Array<{ label: string; items: TrashEntry[] }> = [];
  for (const entry of entries) {
    const label = dayLabel(entry.trashedAt, x('actToday'), x('actYesterday'));
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(entry);
    else groups.push({ label, items: [entry] });
  }

  return (
    <div className="absolute right-0 top-12 bottom-8 w-[420px] z-40 animate-slide-in flex flex-col"
      style={{ background: 'var(--color-surface-light)', borderLeft: '1px solid var(--color-surface-border)', boxShadow: '-8px 0 24px rgba(0,0,0,0.3)' }}>
      <div className="flex items-center justify-between px-3 py-2 shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold truncate" style={{ color: 'var(--color-text)' }}>🗑️ {x('trTitle')}</span>
          <span className="text-[10px] tabular-nums shrink-0" style={{ color: 'var(--color-text-muted)' }}>
            {x('trTotal')}: {formatSize(totalSize, settings.lang)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Tooltip label={t('refresh')}>
            <button type="button" onClick={load} className="p-1 rounded hover-item"
              style={{ color: 'var(--color-text-muted)' }}>🔄</button>
          </Tooltip>
          <Tooltip label={x('trEmptyAll')}>
            <button type="button" onClick={emptyAll} disabled={entries.length === 0} className="p-1 rounded hover-item disabled:opacity-40"
              style={{ color: 'var(--color-danger)' }}>🧹</button>
          </Tooltip>
          <Tooltip label={t('cancel')} align="right">
            <button type="button" onClick={onClose} className="p-1 rounded hover-item" style={{ color: 'var(--color-text-muted)' }}>✕</button>
          </Tooltip>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && entries.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-xs animate-pulse" style={{ color: 'var(--color-text-muted)' }}>
            {t('loadingDots')}
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2" style={{ color: 'var(--color-text-muted)' }}>
            <span className="text-3xl" style={{ opacity: 0.35 }}>🗑️</span>
            <p className="text-xs">{x('trEmpty')}</p>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.label}>
              <div className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider font-semibold sticky top-0"
                style={{ background: 'var(--color-surface-light)', color: 'var(--color-text-muted)', opacity: 0.8 }}>
                {group.label}
              </div>
              {group.items.map((entry) => {
                const ext = entry.isDirectory ? '' : `.${(entry.name.split('.').pop() || '').toLowerCase()}`;
                return (
                  <div key={entry.originalPath} className="px-3 py-2 flex items-start gap-2.5 hover-row"
                    style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-surface-border) 55%, transparent)' }}>
                    <Tooltip label={x('ppTitle')}>
                      <button type="button" onClick={() => entry.backupPath && setPreviewPath(entry.backupPath)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[13px] shrink-0"
                        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)' }}>
                        {entry.isDirectory ? '📁' : getFileIcon(ext)}
                      </button>
                    </Tooltip>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] truncate" title={entry.name} style={{ color: 'var(--color-text)' }}>{entry.name}</div>
                      <div className="text-[10px] truncate" title={entry.originalPath} style={{ color: 'var(--color-text-muted)' }}>
                        {formatSize(entry.size, settings.lang)} · {parentPath(entry.originalPath)}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--color-text-muted)', opacity: 0.75 }}>
                        {x('trNewer')} {formatDate(entry.trashedAt, settings.lang)}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button type="button" onClick={() => restore(entry)} disabled={busyPath === entry.originalPath}
                        className="text-[10px] px-2 py-1 rounded-lg transition-all disabled:opacity-50"
                        style={{ color: 'var(--color-accent)', border: '1px solid var(--color-surface-border)', background: 'var(--color-surface)' }}>
                        {busyPath === entry.originalPath ? '…' : `↩ ${x('trRestore')}`}
                      </button>
                      <button type="button" onClick={() => removeForever(entry)} disabled={busyPath === entry.originalPath}
                        className="text-[10px] px-2 py-1 rounded-lg transition-all disabled:opacity-50"
                        style={{ color: 'var(--color-danger)', border: '1px solid var(--color-surface-border)', background: 'var(--color-surface)' }}>
                        {x('trDelete')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {message && (
        <div className="px-3 py-2 text-[11px] shrink-0" style={{ borderTop: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)' }}>
          {message}
        </div>
      )}

      <QuickPreview filePath={previewPath} onClose={() => setPreviewPath(null)} />
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useExtraT, type ExtraKey } from '../i18n-extra';
import { useSettings } from '../context/SettingsContext';
import { formatDate } from '../utils/format';
import type { ActivityEntry } from '../types';

interface ActivityFeedProps {
  open: boolean;
  onClose: () => void;
  onReverted?: () => void;
}

const TYPE_META: Record<ActivityEntry['type'], { icon: string; label: ExtraKey; color: string }> = {
  rename: { icon: '✏️', label: 'actRename', color: 'var(--color-accent)' },
  move: { icon: '✂️', label: 'actMove', color: 'var(--color-warning)' },
  delete: { icon: '🗑️', label: 'actDelete', color: 'var(--color-danger)' },
  group: { icon: '📂', label: 'actGroup', color: 'var(--color-success)' },
};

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

function baseName(filePath: string): string {
  return filePath.split(/[/\\]/).pop() || filePath;
}

export function ActivityFeed({ open, onClose, onReverted }: ActivityFeedProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const x = useExtraT();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.historyGet(300);
      setEntries(Array.isArray(rows) ? (rows as ActivityEntry[]) : []);
    } catch {
      setEntries([]);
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

  const revert = async (entry: ActivityEntry) => {
    setBusyId(entry.id);
    try {
      const result = await api.historyRevert(entry.id);
      if (result.restored > 0) {
        setMessage(`${x('actReverted')}: ${result.restored}`);
        onReverted?.();
      } else {
        setMessage(`${x('actFailed')}`);
      }
      await load();
    } catch {
      setMessage(x('actFailed'));
    } finally {
      setBusyId(null);
    }
  };

  // Group by day, newest first.
  const groups: Array<{ label: string; items: ActivityEntry[] }> = [];
  const sorted = [...entries].sort((a, b) => b.timestamp - a.timestamp);
  for (const entry of sorted) {
    const label = dayLabel(entry.timestamp, x('actToday'), x('actYesterday'));
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(entry);
    else groups.push({ label, items: [entry] });
  }

  return (
    <div className="absolute right-0 top-12 bottom-8 w-[400px] z-40 animate-slide-in flex flex-col"
      style={{ background: 'var(--color-surface-light)', borderLeft: '1px solid var(--color-surface-border)', boxShadow: '-8px 0 24px rgba(0,0,0,0.3)' }}>
      <div className="flex items-center justify-between px-3 py-2 shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>📜 {x('actTitle')}</span>
          <button type="button" onClick={load} className="p-1 rounded hover-item" title={t('refresh')}
            style={{ color: 'var(--color-text-muted)' }}>🔄</button>
        </div>
        <button type="button" onClick={onClose} className="p-1 rounded hover-item" style={{ color: 'var(--color-text-muted)' }}>✕</button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && entries.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-xs animate-pulse" style={{ color: 'var(--color-text-muted)' }}>
            {t('loadingDots')}
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2" style={{ color: 'var(--color-text-muted)' }}>
            <span className="text-3xl" style={{ opacity: 0.35 }}>📜</span>
            <p className="text-xs">{x('actEmpty')}</p>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.label}>
              <div className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wider font-semibold sticky top-0"
                style={{ background: 'var(--color-surface-light)', color: 'var(--color-text-muted)', opacity: 0.8 }}>
                {group.label}
              </div>
              {group.items.map((entry) => {
                const meta = TYPE_META[entry.type];
                const count = entry.entries.length;
                return (
                  <div key={entry.id} className="px-3 py-2 flex items-start gap-2.5 hover-row"
                    style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-surface-border) 55%, transparent)' }}>
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center text-[13px] shrink-0"
                      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)' }}>
                      {meta.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px]" style={{ color: 'var(--color-text)' }}>
                        <span style={{ color: meta.color }}>{x(meta.label)}</span>
                        {' · '}
                        <span className="tabular-nums">{count}</span> {x('actItems')}
                      </div>
                      <div className="text-[10px] truncate" title={entry.folder} style={{ color: 'var(--color-text-muted)' }}>
                        {baseName(entry.folder)} · {formatDate(entry.timestamp, settings.lang)}
                      </div>
                    </div>
                    <button type="button" onClick={() => revert(entry)} disabled={busyId === entry.id}
                      className="text-[10px] px-2 py-1 rounded-lg transition-all shrink-0 disabled:opacity-50"
                      style={{ color: 'var(--color-accent)', border: '1px solid var(--color-surface-border)', background: 'var(--color-surface)' }}>
                      {busyId === entry.id ? '…' : `↩ ${x('actRevert')}`}
                    </button>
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
    </div>
  );
}

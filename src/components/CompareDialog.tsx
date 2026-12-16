import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useExtraT, type ExtraKey } from '../i18n-extra';
import { useSettings } from '../context/SettingsContext';
import { formatDate, formatSize } from '../utils/format';
import type { CompareProgress, CompareResult, CompareRow, CompareStatus } from '../types';

interface CompareDialogProps {
  open: boolean;
  currentPath: string;
  onClose: () => void;
}

type Filter = 'all' | 'different' | 'leftOnly' | 'rightOnly';

const STATUS_META: Record<CompareStatus, { icon: string; color: string; label: ExtraKey }> = {
  different: { icon: '≠', color: 'var(--color-warning)', label: 'cmpDifferent' },
  leftOnly: { icon: '←', color: 'var(--color-accent)', label: 'cmpLeftOnly' },
  rightOnly: { icon: '→', color: 'var(--color-success)', label: 'cmpRightOnly' },
  same: { icon: '✓', color: 'var(--color-text-muted)', label: 'cmpSame' },
};

export function CompareDialog({ open, currentPath, onClose }: CompareDialogProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const x = useExtraT();

  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [bySize, setBySize] = useState(true);
  const [byDate, setByDate] = useState(false);
  const [byHash, setByHash] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<CompareProgress | null>(null);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('different');
  const runSeq = useRef(0);
  const runningRef = useRef(false);

  // Start from the folder the user is looking at.
  useEffect(() => {
    if (open) setLeft((prev) => prev || currentPath);
  }, [open, currentPath]);

  useEffect(() => {
    if (!open) return;
    const unsubscribe = api.onCompareProgress((p) => setProgress(p));
    return unsubscribe;
  }, [open]);

  // Escape closes the dialog. A running comparison is stopped first.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeDialog(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Leaving the dialog always stops a running comparison, so the app never
  // keeps working in the background after it was closed.
  useEffect(() => () => {
    runSeq.current += 1;
    if (runningRef.current) { runningRef.current = false; api.compareCancel().catch(() => {}); }
  }, []);

  function closeDialog() {
    runSeq.current += 1;
    if (runningRef.current) {
      runningRef.current = false;
      api.compareCancel().catch(() => {});
    }
    setRunning(false);
    setProgress(null);
    onClose();
  }

  if (!open) return null;

  const pick = async (setter: (value: string) => void) => {
    const picked = await api.pickFolder();
    if (!picked) return;
    setter(picked);
    setResult(null);
    setError('');
  };

  const run = async () => {
    if (!left || !right || running) return;
    if (left.trim().toLowerCase() === right.trim().toLowerCase()) {
      setError(x('cmpSameFolder'));
      return;
    }
    const seq = ++runSeq.current;
    runningRef.current = true;
    setRunning(true);
    setError('');
    setResult(null);
    setProgress({ phase: 'scan', scanned: 0, total: 0, currentFile: '' });
    try {
      const res = await api.compareRun({ left: left.trim(), right: right.trim(), bySize, byDate, byHash });
      if (seq !== runSeq.current) return;
      if (!res.cancelled) {
        setResult(res);
        if (!res.ok && res.error) setError(res.error);
      }
    } catch (err) {
      if (seq === runSeq.current) setError(String(err));
    } finally {
      if (seq === runSeq.current) {
        runningRef.current = false;
        setRunning(false);
        setProgress(null);
      }
    }
  };

  const stop = async () => {
    runSeq.current += 1;
    runningRef.current = false;
    setRunning(false);
    setProgress(null);
    try { await api.compareCancel(); } catch {}
  };

  const rows = result?.ok
    ? result.rows.filter((row) => {
        if (filter === 'all') return true;
        if (filter === 'different') return row.status !== 'same';
        return row.status === filter;
      })
    : [];

  const progressPercent = progress && progress.total > 0
    ? Math.min(100, Math.round((progress.scanned / progress.total) * 100))
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-5xl mx-4 h-[82vh] rounded-2xl overflow-hidden animate-in flex flex-col"
        style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>

        {/* Header */}
        <div className="px-6 py-4 border-b flex items-start justify-between gap-3 shrink-0" style={{ borderColor: 'var(--color-surface-border)' }}>
          <div>
            <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>⚖️ {x('cmpTitle')}</h3>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{x('cmpHint')}</p>
          </div>
          <button type="button" onClick={closeDialog} className="p-1.5 rounded-lg hover-item"
            style={{ color: 'var(--color-text-muted)' }} title={t('cancel')}>✕</button>
        </div>

        {/* Folder pickers */}
        <div className="px-6 py-4 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { label: x('cmpLeft'), value: left, set: setLeft },
              { label: x('cmpRight'), value: right, set: setRight },
            ].map((folder) => (
              <div key={folder.label} className="rounded-xl p-3"
                style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)' }}>
                <div className="text-[10px] uppercase tracking-wider font-semibold mb-1.5" style={{ color: 'var(--color-text-muted)' }}>
                  {folder.label}
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0 text-[12px] truncate" title={folder.value}
                    style={{ color: folder.value ? 'var(--color-text)' : 'var(--color-text-muted)', opacity: folder.value ? 1 : 0.6 }}>
                    {folder.value || '—'}
                  </div>
                  <button type="button" onClick={() => pick(folder.set)} className="btn-secondary shrink-0"
                    style={{ padding: '5px 12px', fontSize: 12 }} disabled={running}>
                    📂 {x('cmpPick')}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Options */}
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <Toggle active={bySize} onClick={() => setBySize(!bySize)} disabled={running}>{x('cmpBySize')}</Toggle>
            <Toggle active={byDate} onClick={() => setByDate(!byDate)} disabled={running}>{x('cmpByDate')}</Toggle>
            <Toggle active={byHash} onClick={() => setByHash(!byHash)} disabled={running}># {x('cmpByHash')}</Toggle>
            <div className="flex-1" />
            {running ? (
              <button type="button" onClick={stop} className="btn-secondary">
                ⏹ {x('cmpCancelRun')}
              </button>
            ) : (
              <button type="button" onClick={run} className="btn-primary" disabled={!left || !right}>
                ⚖️ {x('cmpRun')}
              </button>
            )}
          </div>

          {byHash && !running && (
            <p className="text-[11px] mt-2" style={{ color: 'var(--color-text-muted)' }}># {x('cmpHashNote')}</p>
          )}

          {running && progress && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] mb-1.5" style={{ color: 'var(--color-text-muted)' }}>
                <span>{progress.phase === 'hash' ? x('cmpHashing') : x('cmpScanning')}{progress.scanned ? ` · ${progress.scanned}` : ''}</span>
                {progressPercent !== null && <span className="tabular-nums">{progressPercent}%</span>}
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-surface-lighter)' }}>
                <div className="h-full rounded-full transition-all duration-300"
                  style={{ width: progressPercent !== null ? `${progressPercent}%` : '30%', background: 'var(--color-accent)' }} />
              </div>
              <p className="text-[10px] mt-1 truncate" style={{ color: 'var(--color-text-muted)' }} title={progress.currentFile}>
                {progress.currentFile}
              </p>
            </div>
          )}

          {error && (
            <p className="text-[12px] mt-3" style={{ color: 'var(--color-danger)' }}>{error}</p>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 min-h-0 flex flex-col border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
          {result?.ok ? (
            <>
              <div className="px-6 py-2 flex flex-wrap items-center gap-1.5 shrink-0"
                style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
                {([
                  ['different', `≠ ${x('cmpDifferent')} ${result.summary.different}`],
                  ['leftOnly', `← ${x('cmpLeftOnly')} ${result.summary.leftOnly}`],
                  ['rightOnly', `→ ${x('cmpRightOnly')} ${result.summary.rightOnly}`],
                  ['all', `${x('cmpAll')} ${result.summary.total}`],
                ] as Array<[Filter, string]>).map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setFilter(key)}
                    className="px-2.5 py-1 text-[11px] rounded-lg transition-all"
                    style={{
                      background: filter === key ? 'color-mix(in srgb, var(--color-accent) 18%, transparent)' : 'transparent',
                      color: filter === key ? 'var(--color-accent)' : 'var(--color-text-muted)',
                      border: `1px solid ${filter === key ? 'var(--color-accent)' : 'var(--color-surface-border)'}`,
                    }}>
                    {label}
                  </button>
                ))}
                <div className="flex-1" />
                <span className="text-[11px] tabular-nums" style={{ color: 'var(--color-text-muted)' }}>
                  {x('cmpTotal')}: {formatSize(result.summary.leftSize, settings.lang)} → {formatSize(result.summary.rightSize, settings.lang)}
                </span>
              </div>

              <div className="grid px-6 py-2 text-[10px] uppercase tracking-wider font-semibold shrink-0"
                style={{ gridTemplateColumns: '26px 1fr 130px 130px', color: 'var(--color-text-muted)', borderBottom: '1px solid var(--color-surface-border)' }}>
                <span />
                <span>{x('cmpPath')}</span>
                <span className="text-right">{x('cmpLeft')}</span>
                <span className="text-right">{x('cmpRight')}</span>
              </div>

              <div className="flex-1 overflow-y-auto">
                {rows.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full gap-2 py-10" style={{ color: 'var(--color-text-muted)' }}>
                    <span className="text-3xl" style={{ opacity: 0.4 }}>{result.summary.different + result.summary.leftOnly + result.summary.rightOnly === 0 ? '✅' : '🔍'}</span>
                    <p className="text-sm">{result.summary.different + result.summary.leftOnly + result.summary.rightOnly === 0 ? x('cmpNoDiff') : t('noResults')}</p>
                  </div>
                ) : (
                  rows.map((row) => <Row key={row.relativePath} row={row} lang={settings.lang} />)
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-2" style={{ color: 'var(--color-text-muted)' }}>
              <span className="text-3xl" style={{ opacity: 0.35 }}>⚖️</span>
              <p className="text-sm">{x('cmpHint')}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 flex justify-end gap-2 shrink-0 border-t"
          style={{ borderColor: 'var(--color-surface-border)' }}>
          <button type="button" onClick={closeDialog} className="btn-secondary">{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

function Toggle({ active, onClick, disabled, children }: { active: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="px-2.5 py-1 text-[11px] rounded-lg transition-all disabled:opacity-50"
      style={{
        background: active ? 'color-mix(in srgb, var(--color-accent) 18%, transparent)' : 'transparent',
        color: active ? 'var(--color-accent)' : 'var(--color-text-muted)',
        border: `1px solid ${active ? 'var(--color-accent)' : 'var(--color-surface-border)'}`,
      }}>
      {children}
    </button>
  );
}

function Row({ row, lang }: { row: CompareRow; lang: Parameters<typeof formatSize>[1] }) {
  const x = useExtraT();
  const meta = STATUS_META[row.status];
  return (
    <div className="grid px-6 py-1.5 items-center text-[12px] hover-row"
      style={{ gridTemplateColumns: '26px 1fr 130px 130px', borderBottom: '1px solid color-mix(in srgb, var(--color-surface-border) 50%, transparent)' }}>
      <span style={{ color: meta.color }} title={x(meta.label)}>{meta.icon}</span>
      <span className="truncate" title={row.relativePath} style={{ color: 'var(--color-text)' }}>{row.relativePath}</span>
      <span className="text-right tabular-nums truncate" style={{ color: 'var(--color-text-muted)' }}>
        {row.left ? `${formatSize(row.left.size, lang)} · ${formatDate(row.left.modified, lang)}` : '—'}
      </span>
      <span className="text-right tabular-nums truncate" style={{ color: 'var(--color-text-muted)' }}>
        {row.right ? `${formatSize(row.right.size, lang)} · ${formatDate(row.right.modified, lang)}` : '—'}
      </span>
    </div>
  );
}

import { useEffect, useState } from 'react';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useExtraT } from '../i18n-extra';
import { useSettings } from '../context/SettingsContext';
import { formatSize } from '../utils/format';
import type { DuplicatesProgress, DuplicatesResult } from '../types';
import { Tooltip } from './Tooltip';

interface DuplicatesDialogProps {
  open: boolean;
  currentPath: string;
  onClose: () => void;
  onChanged?: () => void;
}

const MIN_SIZES = [
  { value: 1, label: '1 B' },
  { value: 1024, label: '1 KB' },
  { value: 1024 * 1024, label: '1 MB' },
];

export function DuplicatesDialog({ open, currentPath, onClose, onChanged }: DuplicatesDialogProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const x = useExtraT();
  const [root, setRoot] = useState(currentPath);
  const [minSize, setMinSize] = useState(1024);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<DuplicatesProgress | null>(null);
  const [result, setResult] = useState<DuplicatesResult | null>(null);
  const [busyGroup, setBusyGroup] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRoot(currentPath);
    setResult(null);
    setProgress(null);
  }, [open, currentPath]);

  useEffect(() => {
    if (!open) return;
    const off = api.onDupesProgress((p) => setProgress(p));
    return () => off();
  }, [open]);

  // Closing the window stops a running search instead of leaving it in the background.
  useEffect(() => () => { api.dupesCancel().catch(() => {}); }, []);

  if (!open) return null;

  const closeDialog = () => { api.dupesCancel().catch(() => {}); setRunning(false); setProgress(null); onClose(); };

  const pick = async () => {
    const picked = await api.pickFolder();
    if (picked) setRoot(picked);
  };

  const run = async () => {
    if (!root) return;
    setRunning(true);
    setResult(null);
    setProgress({ phase: 'scan', current: 0, total: 0, file: '' });
    try {
      const data = await api.dupesRun(root, minSize);
      if (!data.cancelled) setResult(data);
    } catch (err) {
      alert(`${t('errorTitle')}: ${err}`);
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  const stop = async () => { await api.dupesCancel(); setRunning(false); };

  const keepFirst = async (hash: string, paths: string[]) => {
    if (!confirm(x('dupConfirmDelete'))) return;
    setBusyGroup(hash);
    try {
      await api.undoableDelete(paths);
      setResult((prev) => prev ? {
        ...prev,
        groups: prev.groups.filter((g) => g.hash !== hash),
      } : prev);
      onChanged?.();
    } catch (err) {
      alert(`${t('errorTitle')}: ${err}`);
    } finally {
      setBusyGroup(null);
    }
  };

  const totalGroups = result?.groups.length ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-3xl mx-4 rounded-2xl overflow-hidden animate-in flex flex-col"
        style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)', maxHeight: '82vh' }}>
        <div className="px-6 py-4 border-b flex items-start justify-between gap-3" style={{ borderColor: 'var(--color-surface-border)' }}>
          <div className="min-w-0">
            <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>🧬 {x('dupTitle')}</h3>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{x('dupHint')}</p>
          </div>
          <Tooltip label={t('cancel')} align="right">
            <button type="button" onClick={closeDialog} className="p-1 rounded hover-item" style={{ color: 'var(--color-text-muted)' }}>✕</button>
          </Tooltip>
        </div>

        <div className="px-6 py-3 space-y-2 shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
          <label className="text-[11px] font-medium block" style={{ color: 'var(--color-text-muted)' }}>{x('dupFolder')}</label>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 text-[12px] truncate px-3 py-1.5 rounded-lg"
              title={root} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }}>
              {root || '—'}
            </div>
            <button type="button" onClick={pick} className="btn-secondary !py-1.5" disabled={running}>{x('dupPick')}</button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{x('dupMinSize')}:</span>
            <select value={minSize} onChange={(e) => setMinSize(Number(e.target.value))} disabled={running}
              className="text-[11px] px-2 py-1 rounded-lg focus:outline-none"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }}>
              {MIN_SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <div className="flex-1" />
            {running ? (
              <button type="button" onClick={stop} className="btn-secondary">{x('dupStop')}</button>
            ) : (
              <button type="button" onClick={run} disabled={!root} className="btn-primary disabled:opacity-50">{x('dupRun')}</button>
            )}
          </div>
          {progress && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                <span>{progress.phase === 'scan' ? x('dupScanning') : x('dupHashing')}</span>
                <span className="tabular-nums">{progress.total > 0 ? `${progress.current} / ${progress.total}` : ''}</span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-surface-lighter)' }}>
                <div className="h-full rounded-full transition-all"
                  style={{ background: 'var(--color-accent)', width: progress.total > 0 ? `${Math.round((progress.current / progress.total) * 100)}%` : '15%' }} />
              </div>
            </div>
          )}
        </div>

        {result && result.groups.length > 0 && (
          <div className="px-6 py-2 flex items-center gap-4 text-[11px] shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)' }}>
            <span>{x('dupFound')}: <b style={{ color: 'var(--color-text)' }}>{totalGroups}</b></span>
            <span>{x('dupScanned')}: {result.scanned}</span>
            <span>{x('dupWasted')}: <b style={{ color: 'var(--color-success)' }}>{formatSize(result.wasted, settings.lang)}</b></span>
            {result.truncated && <span style={{ color: 'var(--color-warning)' }}>{x('dupTruncated')}</span>}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {!result && !running && (
            <div className="flex flex-col items-center justify-center h-40 gap-2 text-center px-4" style={{ color: 'var(--color-text-muted)' }}>
              <span className="text-3xl" style={{ opacity: 0.35 }}>🧬</span>
              <p className="text-xs">{x('dupHint')}</p>
            </div>
          )}
          {result && result.groups.length === 0 && (
            <div className="flex flex-col items-center justify-center h-40 gap-2" style={{ color: 'var(--color-text-muted)' }}>
              <span className="text-3xl" style={{ opacity: 0.35 }}>✅</span>
              <p className="text-xs">{x('dupNoDupes')}</p>
            </div>
          )}
          {result?.groups.map((group) => (
            <div key={group.hash} className="rounded-xl overflow-hidden"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)' }}>
              <div className="px-3 py-2 flex items-center gap-2 flex-wrap" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
                <span className="text-[12px] font-medium" style={{ color: 'var(--color-text)' }}>
                  {formatSize(group.size, settings.lang)}
                </span>
                <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>· {group.files.length} {x('dupCopies')}</span>
                <span className="text-[10px]" style={{ color: 'var(--color-success)' }}>
                  +{formatSize(group.size * (group.files.length - 1), settings.lang)}
                </span>
                <div className="flex-1" />
                <button type="button" onClick={() => keepFirst(group.hash, group.files.slice(1).map((f) => f.path))}
                  disabled={busyGroup === group.hash}
                  className="text-[10px] px-2 py-1 rounded-lg disabled:opacity-50"
                  style={{ color: 'var(--color-accent)', border: '1px solid var(--color-surface-border)' }}>
                  {x('dupKeepFirst')}
                </button>
              </div>
              {group.files.map((file, i) => (
                <div key={file.path} className="px-3 py-1.5 flex items-center gap-2 text-[11px]"
                  style={{ color: i === 0 ? 'var(--color-text)' : 'var(--color-text-muted)' }}>
                  <span className="shrink-0">{i === 0 ? '✅' : '📄'}</span>
                  <span className="truncate" title={file.path}>{file.path}</span>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="px-6 py-3 flex justify-end border-t shrink-0" style={{ borderColor: 'var(--color-surface-border)' }}>
          <button type="button" onClick={closeDialog} className="btn-secondary">{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

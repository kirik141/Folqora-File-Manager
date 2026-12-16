import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from '../i18n';
import { useExtraT } from '../i18n-extra';

interface ToolbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onPickRoot: () => void;
  onIndex: () => void;
  onMkdir: () => void;
  onCreateFile: () => void;
  onDelete: () => void;
  onCopy: () => void;
  onMove: () => void;
  onZip: () => void;
  onCompare?: () => void;
  onDuplicates?: () => void;
  onUp: () => void;
  onRefresh: () => void;
  indexing: boolean;
  zipProgress: number | null;
  children?: ReactNode;
}

export function Toolbar({ currentPath, onNavigate, onPickRoot, onIndex, onMkdir, onCreateFile, onDelete, onCopy, onMove, onZip, onCompare, onDuplicates, onUp, onRefresh, indexing, zipProgress, children }: ToolbarProps) {
  const { t } = useTranslation();
  const x = useExtraT();
  const [pathInput, setPathInput] = useState(currentPath);
  const [editing, setEditing] = useState(false);

  useEffect(() => { if (!editing) setPathInput(currentPath); }, [currentPath, editing]);

  const commitPath = () => {
    const trimmed = pathInput.trim();
    if (trimmed && trimmed !== currentPath) onNavigate(trimmed);
    else setPathInput(currentPath);
    setEditing(false);
  };

  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 flex-wrap overflow-x-auto" style={{ background: 'color-mix(in srgb, var(--color-surface-light) 50%, transparent)', borderBottom: '1px solid var(--color-surface-border)' }}>
      <TBtn onClick={onUp} title="Backspace">⬆️</TBtn>
      <TBtn onClick={onRefresh} title="F5">🔄</TBtn>
      <Dv />
      <div className="flex-1 min-w-[200px] max-w-xl">
        {editing ? (
          <input type="text" value={pathInput} onChange={(e) => setPathInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') commitPath(); if (e.key === 'Escape') { setPathInput(currentPath); setEditing(false); } }}
            onBlur={commitPath} autoFocus
            className="w-full rounded-lg px-3 py-1.5 text-[13px] focus:outline-none"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-accent)', color: 'var(--color-text)' }} />
        ) : (
          <button type="button" onClick={() => { setPathInput(currentPath); setEditing(true); }}
            className="w-full text-left text-[13px] truncate px-3 py-1.5 rounded-lg transition-all"
            style={{ color: 'var(--color-text-muted)', background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)' }}>{currentPath || '—'}</button>
        )}
      </div>
      <Dv />
      <TBtn onClick={onPickRoot} title={t('open')}>📂 {t('open')}</TBtn>
      <TBtn onClick={onMkdir} title={t('newFolder')}>📁 {t('newFolder')}</TBtn>
      <TBtn onClick={onCreateFile} title={t('newFile')}>{t('newFile')}</TBtn>
      <Dv />
      <TBtn onClick={onCopy} title={t('copy')}>📋</TBtn>
      <TBtn onClick={onMove} title={t('move')}>✂️</TBtn>
      <TBtn onClick={onDelete} title={t('delete')} danger>🗑️</TBtn>
      <TBtn onClick={onZip} title={t('zip')}>📦</TBtn>
      {onCompare && <TBtn onClick={onCompare} title={x('cmpTitle')}>⚖️</TBtn>}
      {onDuplicates && <TBtn onClick={onDuplicates} title={x('dupTitle')}>🧬</TBtn>}
      <Dv />
      <button type="button" onClick={onIndex} disabled={indexing}
        className="flex items-center gap-1.5 px-3 py-1.5 text-[13px] rounded-lg transition-all font-medium disabled:opacity-50"
        style={{ background: indexing ? 'color-mix(in srgb, var(--color-accent) 20%, transparent)' : 'var(--color-accent)', color: indexing ? 'var(--color-accent)' : 'white' }}>
        {indexing ? `⏳ ${t('indexing')}` : `🔍 ${t('index')}`}
      </button>
      {children}
      {zipProgress !== null && (
        <div className="flex items-center gap-2 ml-2">
          <div className="w-20 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-surface-lighter)' }}>
            <div className="h-full rounded-full transition-all duration-300" style={{ background: 'var(--color-accent)', width: `${zipProgress}%` }} />
          </div>
          <span className="text-xs tabular-nums" style={{ color: 'var(--color-text-muted)' }}>{zipProgress}%</span>
        </div>
      )}
    </div>
  );
}

function TBtn({ onClick, title, children, danger }: { onClick: () => void; title: string; children: ReactNode; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} title={title}
      className="px-2.5 py-1.5 text-[13px] rounded-lg transition-all hover-item"
      style={{ color: danger ? 'var(--color-danger)' : 'var(--color-text-muted)' }}
    >{children}</button>
  );
}

function Dv() { return <div className="w-px h-5 mx-1" style={{ background: 'var(--color-surface-border)' }} />; }

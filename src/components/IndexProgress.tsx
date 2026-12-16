import type { IndexProgress as IndexProgressType } from '../types';
import { useTranslation } from '../i18n';

export function IndexProgressBar({ progress }: { progress: IndexProgressType | null }) {
  const { t } = useTranslation();
  if (!progress || (progress.status === 'done' && progress.total === 0)) return null;
  const percent = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div className="px-4 py-2.5" style={{ background: 'color-mix(in srgb, var(--color-surface-light) 30%, transparent)', borderBottom: '1px solid var(--color-surface-border)' }}>
      <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: 'var(--color-text-muted)' }}>
        <span className="flex items-center gap-2">
          {progress.status === 'running' && <><span className="animate-spin">⏳</span> {t('indexingProgress')} {progress.current} / {progress.total}</>}
          {progress.status === 'done' && <span style={{ color: '#34d399' }}>✅ {progress.message || t('indexingComplete2')}</span>}
          {progress.status === 'error' && <span style={{ color: '#f87171' }}>❌ {t('indexingFailed')} {progress.message}</span>}
        </span>
        <span className="tabular-nums font-medium">{percent}%</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-surface-lighter)' }}>
        <div className="h-full rounded-full transition-all duration-300" style={{ background: progress.status === 'error' ? '#ef4444' : 'var(--color-accent)', width: `${percent}%` }} />
      </div>
      {progress.currentFile && progress.status === 'running' && (
        <div className="text-[11px] mt-1.5 truncate" style={{ color: 'var(--color-text-muted)', opacity: 0.6 }} title={progress.currentFile}>{progress.currentFile}</div>
      )}
    </div>
  );
}

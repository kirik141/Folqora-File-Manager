import { PreviewPanel } from './PreviewPanel';
import { useExtraT } from '../i18n-extra';

interface QuickPreviewProps {
  filePath: string | null;
  onClose: () => void;
}

/**
 * Spotlight-style preview: press Space on a file to see it without opening
 * the app. Space or Escape closes it.
 */
export function QuickPreview({ filePath, onClose }: QuickPreviewProps) {
  const x = useExtraT();
  if (!filePath) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in"
      style={{ background: 'rgba(0,0,0,0.62)', backdropFilter: 'blur(10px)' }}
      onClick={onClose}>
      <div className="w-full max-w-3xl mx-4 h-[72vh] rounded-2xl overflow-hidden animate-in flex flex-col"
        onClick={(event) => event.stopPropagation()}
        style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
        <div className="flex items-center justify-between px-4 py-2.5 shrink-0"
          style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
          <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--color-text-muted)' }}>
            🔎 {x('ppTitle')}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[10px]" style={{ color: 'var(--color-text-muted)', opacity: 0.7 }}>{x('ppHint')}</span>
            <button type="button" onClick={onClose} className="p-1 rounded-lg hover-item" style={{ color: 'var(--color-text-muted)' }}>✕</button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          <PreviewPanel filePath={filePath} />
        </div>
      </div>
    </div>
  );
}

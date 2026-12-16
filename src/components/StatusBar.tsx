import { useTranslation } from '../i18n';

interface StatusBarProps {
  totalFiles: number;
  totalFolders: number;
  selectedCount: number;
  clipboardMode: 'copy' | 'move' | null;
}

export function StatusBar({ totalFiles, totalFolders, selectedCount, clipboardMode }: StatusBarProps) {
  const { t } = useTranslation();
  return (
    <div className="px-4 py-1.5 text-[12px] flex items-center gap-4 select-none shrink-0" style={{ borderTop: '1px solid var(--color-surface-border)', background: 'var(--color-surface-light)', color: 'var(--color-text-muted)' }}>
      <div className="flex items-center gap-3">
        {totalFolders > 0 && <span>📁 {totalFolders} {t('statusBarFolders')}</span>}
        {totalFiles > 0 && <span>📄 {totalFiles} {t('statusBarFiles')}</span>}
        {totalFolders === 0 && totalFiles === 0 && <span style={{ opacity: 0.6 }}>{t('statusBarEmpty')}</span>}
      </div>
      {selectedCount > 0 && <span style={{ color: 'var(--color-accent)', fontWeight: 500 }}>{t('statusBarSelected')}: {selectedCount}</span>}
      {clipboardMode && <span style={{ color: 'var(--color-accent)', opacity: 0.8 }}>{clipboardMode === 'copy' ? '📋' : '✂️'} {clipboardMode === 'copy' ? t('copy') : t('move')} · {t('statusBarClipboard')}</span>}
      <div className="flex-1" />
      <div className="flex items-center gap-3" style={{ opacity: 0.5 }}>
        <span>F5 {t('refresh')}</span><span>Del {t('delete')}</span><span>Ctrl+C/V/X</span>
      </div>
    </div>
  );
}

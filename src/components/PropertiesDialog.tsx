import { useEffect, useState } from 'react';
import * as api from '../api/client';
import { useSettings } from '../context/SettingsContext';
import { useTranslation } from '../i18n';
import { formatSize, formatDate, getFileIcon, getFileTypeLabel } from '../utils/format';
import type { FileEntry } from '../types';

interface PropertiesDialogProps {
  open: boolean;
  entry: FileEntry | null;
  onClose: () => void;
}

export function PropertiesDialog({ open, entry, onClose }: PropertiesDialogProps) {
  const { settings } = useSettings();
  const { t } = useTranslation();
  const [folderInfo, setFolderInfo] = useState<{ totalSize: number; fileCount: number; folderCount: number } | null>(null);

  // Load folder stats whenever a folder is opened (reset on dialog close/entry change)
  useEffect(() => {
    if (!open || !entry?.isDirectory) { setFolderInfo(null); return; }
    let cancelled = false;
    api.getFolderSize(entry.path)
      .then((info) => { if (!cancelled) setFolderInfo(info); })
      .catch(() => { if (!cancelled) setFolderInfo(null); });
    return () => { cancelled = true; };
  }, [open, entry]);

  if (!open || !entry) return null;

  const ext = entry.extension || '';
  const dirPath = entry.path.substring(0, Math.max(entry.path.lastIndexOf('/'), entry.path.lastIndexOf('\\')));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-md mx-4 rounded-2xl overflow-hidden animate-in"
        style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
        {/* Header */}
        <div className="px-6 py-4 border-b flex items-center gap-3" style={{ borderColor: 'var(--color-surface-border)' }}>
          <span className="text-3xl">{entry.isDirectory ? '📁' : getFileIcon(ext)}</span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold truncate" style={{ color: 'var(--color-text)' }}>{entry.name}</div>
            <div className="text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>{dirPath}</div>
          </div>
        </div>

        {/* Properties */}
        <div className="px-6 py-4 space-y-3">
          <PropertyRow label={t('fileName')} value={entry.name} />
          <PropertyRow label={t('fileType')} value={entry.isDirectory ? t('folder') : getFileTypeLabel(ext)} />
          {!entry.isDirectory && <PropertyRow label={t('extension')} value={ext || '—'} />}
          <PropertyRow label={t('fileSize')} value={entry.isDirectory && folderInfo ? `${formatSize(folderInfo.totalSize, settings.lang)} (${folderInfo.fileCount} ${t('statusBarFiles')}, ${folderInfo.folderCount} ${t('statusBarFolders')})` : formatSize(entry.size, settings.lang)} />
          <PropertyRow label={t('dateModified')} value={formatDate(entry.modified, settings.lang)} />
          <PropertyRow label={t('location')} value={dirPath} full />

          {/* File info */}
          <div className="pt-2 border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
            <div className="text-[10px] uppercase tracking-wider font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('fileInfo')}</div>
            <div className="grid grid-cols-2 gap-2 text-[11px]" style={{ color: 'var(--color-text)' }}>
              <div className="flex items-center gap-1.5">
                <span style={{ color: 'var(--color-text-muted)' }}>{t('readable')}:</span>
                <span>✓</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span style={{ color: 'var(--color-text-muted)' }}>{t('writable')}:</span>
                <span>✓</span>
              </div>
              {entry.extension && (
                <div className="flex items-center gap-1.5">
                  <span style={{ color: 'var(--color-text-muted)' }}>{t('extension')}:</span>
                  <span>{entry.extension}</span>
                </div>
              )}
              {!entry.isDirectory && folderInfo && (
                <div className="flex items-center gap-1.5">
                  <span style={{ color: 'var(--color-text-muted)' }}>{t('contains')}:</span>
                  <span>{folderInfo.fileCount} {t('statusBarFiles')}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 flex justify-end border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
          <button type="button" onClick={onClose} className="btn-secondary">{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

function PropertyRow({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <div className={`flex ${full ? 'flex-col' : 'items-start gap-2'}`}>
      <span className="text-[11px] shrink-0 w-28" style={{ color: 'var(--color-text-muted)' }}>{label}:</span>
      <span className={`text-[11px] ${full ? 'mt-0.5' : ''} break-all`} style={{ color: 'var(--color-text)' }} title={value}>{value}</span>
    </div>
  );
}

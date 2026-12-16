import { useEffect, useState } from 'react';
import * as api from '../api/client';
import { useSettings } from '../context/SettingsContext';
import { useTranslation } from '../i18n';
import { formatSize, formatDate, getFileIcon, getFileTypeLabel } from '../utils/format';
import { highlightMatch } from '../utils/textHighlight';

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tiff', '.tif', '.raw', '.cr2', '.nef', '.arw', '.dng']);
const TEXT_EXT = new Set(['.txt', '.md', '.json', '.xml', '.html', '.htm', '.css', '.js', '.ts', '.jsx', '.tsx', '.csv', '.log', '.py', '.java', '.c', '.cpp', '.h', '.cs', '.rb', '.go', '.rs', '.yaml', '.yml', '.ini', '.cfg', '.sql', '.sh', '.bat', '.php', '.swift', '.kt', '.scala', '.r', '.pl', '.lua', '.dart', '.vue', '.svelte', '.toml', '.env', '.gitignore', '.dockerfile', '.makefile', '.cmake', '.gradle', '.properties', '.conf', '.config', '.rtf', '.tex', '.bib', '.rst', '.adoc', '.wiki', '.org', '.texinfo', '.man', '.pod']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.ogg', '.avi', '.mkv', '.mov', '.flv', '.wmv', '.m4v', '.3gp']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.wma', '.opus', '.ape', '.alac']);
const ARCHIVE_EXT = new Set(['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz', '.zst', '.lz4']);
const DOC_EXT = new Set(['.pdf', '.doc', '.docx', '.odt', '.rtf', '.epub', '.mobi', '.djvu']);

// Robust extension extraction: returns '' for extensionless files instead of the last char
function getExt(filePath: string): string {
  const base = filePath.split(/[/\\]/).pop() || filePath;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}

interface FolderInfo {
  totalSize: number;
  fileCount: number;
  folderCount: number;
  filesByType: Record<string, number>;
  largestFile: { name: string; size: number } | null;
  newestFile: { name: string; modified: number } | null;
  oldestFile: { name: string; modified: number } | null;
}

interface PreviewPanelProps {
  filePath: string | null;
  searchQuery?: string;
  snippet?: string;
}

export function PreviewPanel({ filePath, searchQuery, snippet }: PreviewPanelProps) {
  const { settings } = useSettings();
  const { t } = useTranslation();
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [fileDate, setFileDate] = useState<number | null>(null);
  const [folderInfo, setFolderInfo] = useState<FolderInfo | null>(null);
  const [showFolderDetails, setShowFolderDetails] = useState(false);

  useEffect(() => {
    if (!filePath) { setContent(null); setFileSize(null); setFileDate(null); setFolderInfo(null); return; }
    const ext = getExt(filePath);
    let cancelled = false;
    setLoading(true); setError(null); setContent(null); setFolderInfo(null);
    const apply = <T,>(fn: (v: T) => void) => (v: T) => { if (!cancelled) fn(v); };
    (async () => {
      try {
        // Check if it's a directory
        const listResult = await api.listFiles(filePath);
        if (cancelled) return;
        if (listResult.entries) {
          // It's a directory — get recursive size from backend
          const entries = listResult.entries;
          const files = entries.filter((e) => !e.isDirectory);
          const folders = entries.filter((e) => e.isDirectory);
          const filesByType: Record<string, number> = {};
          for (const f of files) {
            const cat = getFileTypeLabel(f.extension);
            filesByType[cat] = (filesByType[cat] || 0) + 1;
          }
          const largestFile = files.length > 0 ? files.reduce((a, b) => a.size > b.size ? a : b) : null;
          const newestFile = files.length > 0 ? files.reduce((a, b) => a.modified > b.modified ? a : b) : null;
          const oldestFile = files.length > 0 ? files.reduce((a, b) => a.modified < b.modified ? a : b) : null;
          // Get accurate recursive folder size from backend
          let totalSize = 0;
          try {
            const sizeResult = await api.getFolderSize(filePath);
            if (cancelled) return;
            totalSize = sizeResult.totalSize;
          } catch {
            // Fallback to listing sizes
            totalSize = entries.reduce((sum, e) => sum + e.size, 0);
          }
          apply(setFolderInfo)({
            totalSize,
            fileCount: files.length,
            folderCount: folders.length,
            filesByType,
            largestFile: largestFile ? { name: largestFile.name, size: largestFile.size } : null,
            newestFile: newestFile ? { name: newestFile.name, modified: newestFile.modified } : null,
            oldestFile: oldestFile ? { name: oldestFile.name, modified: oldestFile.modified } : null,
          });
          apply(setFileSize)(totalSize);
          apply(setFileDate)(null);
        } else {
          // It's a file
          if (IMAGE_EXT.has(ext)) apply(setContent)(await api.getImagePreview(filePath));
          else if (ext === '.pdf') apply(setContent)(await api.getPdfPreview(filePath));
          else if (TEXT_EXT.has(ext)) apply(setContent)(await api.getTextPreview(filePath));
        }
      } catch (err) {
        if (cancelled) return;
        // If listFiles fails, try as file
        try {
          if (IMAGE_EXT.has(ext)) apply(setContent)(await api.getImagePreview(filePath));
          else if (ext === '.pdf') apply(setContent)(await api.getPdfPreview(filePath));
          else if (TEXT_EXT.has(ext)) apply(setContent)(await api.getTextPreview(filePath));
        } catch (err2) { apply(setError)(String(err2)); }
      }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [filePath]);

  if (!filePath) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6" style={{ color: 'var(--color-text-muted)' }}>
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none" style={{ opacity: 0.3, marginBottom: 12 }}>
          <rect x="8" y="6" width="32" height="36" rx="3" stroke="currentColor" strokeWidth="2" />
          <path d="M16 18H32M16 24H28M16 30H24" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <p className="text-sm text-center">{t('previewSelect')}</p>
      </div>
    );
  }

  const fileName = filePath.split(/[/\\]/).pop() || filePath;
  const ext = getExt(filePath);
  const dirPath = filePath.substring(0, Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\')));
  const isImage = IMAGE_EXT.has(ext);
  const isText = TEXT_EXT.has(ext);
  const isVideo = VIDEO_EXT.has(ext);
  const isAudio = AUDIO_EXT.has(ext);
  const isArchive = ARCHIVE_EXT.has(ext);
  const isDoc = DOC_EXT.has(ext);
  const isFolder = !!folderInfo;

  const header = (
    <div className="px-3 py-2" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
      <div className="flex items-center gap-2">
        <span className="text-2xl">{isFolder ? '📁' : getFileIcon(ext)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium truncate" style={{ color: 'var(--color-text)' }} title={filePath}>
            {fileName}
          </div>
        </div>
      </div>
    </div>
  );

  // Folder properties
  const folderProperties = folderInfo && (
    <div className="px-3 py-2" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
      <div className="text-[10px] uppercase tracking-wider font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('properties')}</div>
      <div className="space-y-1">
        <PropertyRow label={t('fileName')} value={fileName} />
        <PropertyRow label={t('fileType')} value={t('folderType')} />
        <PropertyRow label={t('fileSize')} value={formatSize(folderInfo.totalSize, settings.lang)} />
        <PropertyRow label={t('filesCount')} value={String(folderInfo.fileCount)} />
        <PropertyRow label={t('foldersCount')} value={String(folderInfo.folderCount)} />
        <PropertyRow label={t('location')} value={dirPath} full />
      </div>
      {/* Toggle button for detailed info */}
      <button type="button" onClick={() => setShowFolderDetails(!showFolderDetails)}
        className="mt-2 text-[11px] px-2 py-1 rounded transition-all"
        style={{ color: 'var(--color-accent)', background: showFolderDetails ? 'color-mix(in srgb, var(--color-accent) 10%, transparent)' : 'transparent' }}>
        {showFolderDetails ? `▲ ${t('hideDetails')}` : `▼ ${t('showDetails')}`}
      </button>
      {/* Detailed info - toggleable */}
      {showFolderDetails && (
        <>
          {folderInfo.largestFile && <PropertyRow label={t('largestFile')} value={`${folderInfo.largestFile.name} (${formatSize(folderInfo.largestFile.size, settings.lang)})`} />}
          {folderInfo.newestFile && <PropertyRow label={t('newestFile')} value={`${folderInfo.newestFile.name} (${formatDate(folderInfo.newestFile.modified, settings.lang)})`} />}
          {folderInfo.oldestFile && <PropertyRow label={t('oldestFile')} value={`${folderInfo.oldestFile.name} (${formatDate(folderInfo.oldestFile.modified, settings.lang)})`} />}
          {/* File types breakdown */}
          {Object.keys(folderInfo.filesByType).length > 0 && (
            <div className="mt-2">
              <div className="text-[10px] uppercase tracking-wider font-semibold mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('byTypeLabel')}</div>
              <div className="space-y-0.5">
                {Object.entries(folderInfo.filesByType).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([type, count]) => (
                  <div key={type} className="flex justify-between text-[10px]">
                    <span style={{ color: 'var(--color-text)' }}>{type}</span>
                    <span style={{ color: 'var(--color-text-muted)' }}>{count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );

  // File properties
  const properties = (
    <div className="px-3 py-2" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
      <div className="text-[10px] uppercase tracking-wider font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('properties')}</div>
      <div className="space-y-1">
        <PropertyRow label={t('fileName')} value={fileName} />
        <PropertyRow label={t('fileType')} value={getFileTypeLabel(ext)} />
        <PropertyRow label={t('extension')} value={ext || '—'} />
        <PropertyRow label={t('fileSize')} value={formatSize(fileSize || 0, settings.lang)} />
        <PropertyRow label={t('dateModified')} value={fileDate ? formatDate(fileDate, settings.lang) : '—'} />
        <PropertyRow label={t('location')} value={dirPath} full />
      </div>
    </div>
  );

  // Search snippet display
  const searchSnippet = snippet && searchQuery && (
    <div className="px-3 py-2" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
      <div className="text-[10px] uppercase tracking-wider font-semibold mb-2" style={{ color: 'var(--color-accent)' }}>🔍 {t('foundLabel')}</div>
      <div className="text-[12px] leading-relaxed p-2 rounded-lg" style={{ background: 'color-mix(in srgb, var(--color-accent) 5%, transparent)', color: 'var(--color-text)' }}>
        {highlightMatch(snippet, searchQuery).map((part, i) =>
          part.highlighted
            ? <mark key={i} className="px-0.5 rounded" style={{ background: 'color-mix(in srgb, var(--color-accent) 30%, transparent)', color: 'var(--color-accent)', fontWeight: 600 }}>{part.text}</mark>
            : <span key={i}>{part.text}</span>
        )}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="h-full flex flex-col">
        {header}{isFolder ? folderProperties : properties}{searchSnippet}
        <div className="flex-1 flex items-center justify-center" style={{ color: 'var(--color-text-muted)' }}>
          <span className="animate-pulse">{t('loadingDots')}</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex flex-col">
        {header}{isFolder ? folderProperties : properties}{searchSnippet}
        <div className="flex-1 flex items-center justify-center p-4 text-xs" style={{ color: '#f87171' }}>{error}</div>
      </div>
    );
  }

  const preview = (() => {
    if (isFolder) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-3" style={{ color: 'var(--color-text-muted)' }}>
          <span className="text-4xl" style={{ opacity: 0.5 }}>📁</span>
          <p className="text-sm text-center">{folderInfo ? `${folderInfo.fileCount} ${t('filesAndFolders').split(',')[0]}, ${folderInfo.folderCount} ${t('filesAndFolders').split(',')[1]}` : ''}</p>
        </div>
      );
    }
    if (isImage && content?.startsWith('data:image')) {
      return <div className="flex-1 flex items-center justify-center p-3 overflow-hidden"><img src={content} alt="preview" className="max-h-full max-w-full object-contain rounded-lg shadow-lg" /></div>;
    }
    if (ext === '.pdf' && content?.startsWith('data:application/pdf')) {
      return <iframe src={content} title="PDF" className="flex-1 w-full border-0" />;
    }
    if (isVideo) {
      return <div className="flex-1 flex items-center justify-center p-3"><video controls className="max-h-full max-w-full rounded-lg"><track kind="captions" /></video></div>;
    }
    if (isAudio) {
      return <div className="flex-1 flex flex-col items-center justify-center p-6 gap-4"><span className="text-4xl" style={{ opacity: 0.5 }}>🎵</span><audio controls className="w-full max-w-[200px]" /></div>;
    }
    if (isArchive) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-3" style={{ color: 'var(--color-text-muted)' }}>
          <span className="text-4xl" style={{ opacity: 0.5 }}>📦</span>
          <p className="text-sm text-center">{t('archive')}</p>
          <p className="text-[11px] text-center" style={{ opacity: 0.6 }}>{t('doubleClickToView')}</p>
        </div>
      );
    }
    if (isDoc) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-3" style={{ color: 'var(--color-text-muted)' }}>
          <span className="text-4xl" style={{ opacity: 0.5 }}>{getFileIcon(ext)}</span>
          <p className="text-sm text-center">{getFileTypeLabel(ext)}</p>
        </div>
      );
    }
    if (isText && content) {
      return <pre className="flex-1 overflow-auto p-3 text-[12px] font-mono whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{content}</pre>;
    }
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6" style={{ color: 'var(--color-text-muted)' }}>
        <span className="text-3xl mb-2" style={{ opacity: 0.3 }}>📄</span>
        <p className="text-xs text-center">{t('previewUnavailable')}</p>
      </div>
    );
  })();

  return (
    <div className="h-full flex flex-col">
      {header}{isFolder ? folderProperties : properties}{searchSnippet}{preview}
    </div>
  );
}

function PropertyRow({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <div className={`flex ${full ? 'flex-col' : 'items-start gap-2'}`}>
      <span className="text-[11px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>{label}:</span>
      <span className={`text-[11px] ${full ? 'mt-0.5' : ''} break-all`} style={{ color: 'var(--color-text)' }} title={value}>{value}</span>
    </div>
  );
}

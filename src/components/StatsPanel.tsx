import { useMemo } from 'react';
import type { FileEntry } from '../types';
import { useSettings } from '../context/SettingsContext';
import { useTranslation } from '../i18n';
import { formatSize } from '../utils/format';

interface StatsPanelProps {
  entries: FileEntry[];
  currentPath: string;
}

interface FileStats {
  totalFiles: number;
  totalFolders: number;
  totalSize: number;
  byType: Record<string, { count: number; size: number }>;
  largestFiles: FileEntry[];
  largestFolders: FileEntry[];
  recentFiles: FileEntry[];
  oldestFiles: FileEntry[];
  sizeDistribution: { label: string; count: number; color: string }[];
}

function getFileCategory(ext: string): string {
  const categories: Record<string, string[]> = {
    images: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico'],
    documents: ['.pdf', '.doc', '.docx', '.odt', '.rtf', '.epub'],
    text: ['.txt', '.md', '.log'],
    spreadsheets: ['.xls', '.xlsx', '.csv'],
    presentations: ['.ppt', '.pptx'],
    video: ['.mp4', '.avi', '.mkv', '.mov', '.webm', '.wmv'],
    audio: ['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac'],
    code: ['.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.h', '.cs', '.go', '.rs', '.rb', '.php'],
    web: ['.html', '.htm', '.css', '.scss', '.less'],
    data: ['.json', '.xml', '.yaml', '.yml', '.sql'],
    archives: ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'],
    executables: ['.exe', '.msi', '.app', '.dmg'],
    other: [],
  };

  for (const [category, exts] of Object.entries(categories)) {
    if (exts.includes(ext.toLowerCase())) return category;
  }
  return 'other';
}

const CATEGORY_COLORS: Record<string, string> = {
  images: '#60a5fa',
  documents: '#f87171',
  text: '#a78bfa',
  spreadsheets: '#34d399',
  presentations: '#fbbf24',
  video: '#f472b6',
  audio: '#2dd4bf',
  code: '#818cf8',
  web: '#fb923c',
  data: '#a3e635',
  archives: '#94a3b8',
  executables: '#e879f9',
  other: '#64748b',
};

const CATEGORY_LABELS: Record<string, Record<string, string>> = {
  ru: { images: 'Изображения', documents: 'Документы', text: 'Текст', spreadsheets: 'Таблицы', presentations: 'Презентации', video: 'Видео', audio: 'Аудио', code: 'Код', web: 'Веб', data: 'Данные', archives: 'Архивы', executables: 'Исполняемые', other: 'Другое' },
  en: { images: 'Images', documents: 'Documents', text: 'Text', spreadsheets: 'Spreadsheets', presentations: 'Presentations', video: 'Video', audio: 'Audio', code: 'Code', web: 'Web', data: 'Data', archives: 'Archives', executables: 'Executables', other: 'Other' },
  zh: { images: '图片', documents: '文档', text: '文本', spreadsheets: '表格', presentations: '演示', video: '视频', audio: '音频', code: '代码', web: '网页', data: '数据', archives: '压缩包', executables: '可执行文件', other: '其他' },
  es: { images: 'Imágenes', documents: 'Documentos', text: 'Texto', spreadsheets: 'Hojas de cálculo', presentations: 'Presentaciones', video: 'Video', audio: 'Audio', code: 'Código', web: 'Web', data: 'Datos', archives: 'Archivos', executables: 'Ejecutables', other: 'Otros' },
  ja: { images: '画像', documents: 'ドキュメント', text: 'テキスト', spreadsheets: 'スプレッドシート', presentations: 'プレゼン', video: 'ビデオ', audio: 'オーディオ', code: 'コード', web: 'ウェブ', data: 'データ', archives: 'アーカイブ', executables: '実行ファイル', other: 'その他' },
  de: { images: 'Bilder', documents: 'Dokumente', text: 'Text', spreadsheets: 'Tabellenkalkulationen', presentations: 'Präsentationen', video: 'Video', audio: 'Audio', code: 'Code', web: 'Web', data: 'Daten', archives: 'Archive', executables: 'Ausführbare', other: 'Andere' },
  fr: { images: 'Images', documents: 'Documents', text: 'Texte', spreadsheets: 'Feuilles de calcul', presentations: 'Présentations', video: 'Vidéo', audio: 'Audio', code: 'Code', web: 'Web', data: 'Données', archives: 'Archives', executables: 'Exécutables', other: 'Autres' },
  ar: { images: 'صور', documents: 'مستندات', text: 'نص', spreadsheets: 'جداول', presentations: 'عروض', video: 'فيديو', audio: 'صوت', code: 'كود', web: 'ويب', data: 'بيانات', archives: 'أرشيف', executables: 'ملفات تنفيذية', other: 'أخرى' },
};

export function StatsPanel({ entries, currentPath }: StatsPanelProps) {
  const { settings } = useSettings();
  const { t } = useTranslation();
  const catLabels = CATEGORY_LABELS[settings.lang] || CATEGORY_LABELS.en;
  const stats = useMemo<FileStats>(() => {
    const files = entries.filter((e) => !e.isDirectory);
    const folders = entries.filter((e) => e.isDirectory);

    const byType: Record<string, { count: number; size: number }> = {};
    for (const file of files) {
      const categoryKey = getFileCategory(file.extension);
      const categoryLabel = catLabels[categoryKey] || categoryKey;
      if (!byType[categoryLabel]) byType[categoryLabel] = { count: 0, size: 0 };
      byType[categoryLabel].count++;
      byType[categoryLabel].size += file.size;
    }

    const largestFiles = [...files].sort((a, b) => b.size - a.size).slice(0, 5);
    const largestFolders = [...folders].sort((a, b) => b.size - a.size).slice(0, 5);
    const recentFiles = [...files].sort((a, b) => b.modified - a.modified).slice(0, 5);
    const oldestFiles = [...files].sort((a, b) => a.modified - b.modified).slice(0, 5);

    // Include folder sizes in total (use stat.size which is the directory entry size)
    const totalSize = files.reduce((sum, f) => sum + f.size, 0) + folders.reduce((sum, f) => sum + f.size, 0);

    // Size distribution
    const sizeLabels = settings.lang === 'en'
      ? ['< 1 KB', '1-10 KB', '10-100 KB', '100 KB - 1 MB', '1-10 MB', '> 10 MB']
      : settings.lang === 'zh'
      ? ['< 1 KB', '1-10 KB', '10-100 KB', '100 KB - 1 MB', '1-10 MB', '> 10 MB']
      : ['< 1 КБ', '1-10 КБ', '10-100 КБ', '100 КБ - 1 МБ', '1-10 МБ', '> 10 МБ'];
    const sizeDistribution = sizeLabels.map((label, i) => ({ label, count: 0, color: ['#34d399', '#60a5fa', '#fbbf24', '#fb923c', '#f87171', '#ef4444'][i] }));

    for (const file of files) {
      const size = file.size;
      if (size < 1024) sizeDistribution[0].count++;
      else if (size < 10 * 1024) sizeDistribution[1].count++;
      else if (size < 100 * 1024) sizeDistribution[2].count++;
      else if (size < 1024 * 1024) sizeDistribution[3].count++;
      else if (size < 10 * 1024 * 1024) sizeDistribution[4].count++;
      else sizeDistribution[5].count++;
    }

    return {
      totalFiles: files.length,
      totalFolders: folders.length,
      totalSize,
      byType,
      largestFiles,
      largestFolders,
      recentFiles,
      oldestFiles,
      sizeDistribution,
    };
  }, [entries, catLabels]);

  if (entries.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-6" style={{ color: 'var(--color-text-muted)' }}>
        <div className="text-center">
          <span className="text-4xl block mb-2" style={{ opacity: 0.3 }}>📊</span>
          <p className="text-sm">{t('noDataToAnalyze')}</p>
        </div>
      </div>
    );
  }

  const sortedCategories = Object.entries(stats.byType).sort((a, b) => b[1].count - a[1].count);

  return (
    <div className="h-full overflow-auto p-4 space-y-4">
      {/* Header */}
      <div className="text-center pb-3" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
        <h3 className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{t('folderStats')}</h3>
        <p className="text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
          {currentPath.split(/[/\\]/).pop() || currentPath}
        </p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg p-2 text-center" style={{ background: 'var(--color-surface-lighter)' }}>
          <div className="text-lg font-bold" style={{ color: 'var(--color-accent)' }}>{stats.totalFiles}</div>
          <div className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{t('filesCount')}</div>
        </div>
        <div className="rounded-lg p-2 text-center" style={{ background: 'var(--color-surface-lighter)' }}>
          <div className="text-lg font-bold" style={{ color: 'var(--color-accent)' }}>{stats.totalFolders}</div>
          <div className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{t('foldersCount')}</div>
        </div>
        <div className="rounded-lg p-2 text-center" style={{ background: 'var(--color-surface-lighter)' }}>
          <div className="text-lg font-bold" style={{ color: 'var(--color-accent)' }}>{formatSize(stats.totalSize, settings.lang)}</div>
          <div className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{t('totalSize')}</div>
        </div>
      </div>

      {/* Largest Folders */}
      {stats.largestFolders.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('largestFolders')}</h4>
          <div className="space-y-1">
            {stats.largestFolders.map((folder) => (
              <div key={folder.path} className="flex items-center gap-2 text-[10px] py-0.5">
                <span className="truncate flex-1" style={{ color: 'var(--color-text)' }}>📁 {folder.name}</span>
                <span className="shrink-0 tabular-nums" style={{ color: 'var(--color-text-muted)' }}>{formatSize(folder.size, settings.lang)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* File Types */}
      {sortedCategories.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('byType')}</h4>
          <div className="space-y-1.5">
            {sortedCategories.slice(0, 8).map(([category, data]) => {
              const percentage = stats.totalFiles > 0 ? (data.count / stats.totalFiles) * 100 : 0;
              const color = CATEGORY_COLORS[category] || '#64748b';
              return (
                <div key={category}>
                  <div className="flex justify-between text-[10px] mb-0.5">
                    <span style={{ color: 'var(--color-text)' }}>{category}</span>
                    <span style={{ color: 'var(--color-text-muted)' }}>{data.count} ({percentage.toFixed(0)}%)</span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-surface-lighter)' }}>
                    <div className="h-full rounded-full transition-all" style={{ background: color, width: `${percentage}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Size Distribution */}
      <div>
        <h4 className="text-[11px] font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('sizeDistribution')}</h4>
        <div className="flex gap-1 items-end h-16">
          {stats.sizeDistribution.map((item) => {
            const maxCount = Math.max(...stats.sizeDistribution.map((d) => d.count), 1);
            const height = (item.count / maxCount) * 100;
            return (
              <div key={item.label} className="flex-1 flex flex-col items-center gap-1">
                <div
                  className="w-full rounded-t transition-all"
                  style={{ background: item.color, height: `${Math.max(height, 4)}%`, minHeight: 4 }}
                  title={`${item.label}: ${item.count}`}
                />
                <div className="text-[8px] text-center" style={{ color: 'var(--color-text-muted)' }}>
                  {item.count}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex gap-1 mt-1">
          {stats.sizeDistribution.map((item) => (
            <div key={item.label} className="flex-1 text-center">
              <div className="text-[7px]" style={{ color: 'var(--color-text-muted)' }}>{item.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Largest Files */}
      {stats.largestFiles.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('largestFiles')}</h4>
          <div className="space-y-1">
            {stats.largestFiles.map((file) => (
              <div key={file.path} className="flex items-center gap-2 text-[10px] py-0.5">
                <span className="truncate flex-1" style={{ color: 'var(--color-text)' }}>{file.name}</span>
                <span className="shrink-0 tabular-nums" style={{ color: 'var(--color-text-muted)' }}>{formatSize(file.size, settings.lang)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Files */}
      {stats.recentFiles.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('recentFiles')}</h4>
          <div className="space-y-1">
            {stats.recentFiles.map((file) => (
              <div key={file.path} className="flex items-center gap-2 text-[10px] py-0.5">
                <span className="truncate flex-1" style={{ color: 'var(--color-text)' }}>{file.name}</span>
                <span className="shrink-0" style={{ color: 'var(--color-text-muted)' }}>
                  {new Date(file.modified).toLocaleDateString(settings.lang === 'ru' ? 'ru-RU' : settings.lang === 'en' ? 'en-US' : settings.lang === 'zh' ? 'zh-CN' : settings.lang === 'de' ? 'de-DE' : settings.lang === 'fr' ? 'fr-FR' : settings.lang === 'es' ? 'es-ES' : settings.lang === 'ja' ? 'ja-JP' : settings.lang === 'ar' ? 'ar-SA' : 'ru-RU')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Oldest Files */}
      {stats.oldestFiles.length > 0 && (
        <div>
          <h4 className="text-[11px] font-semibold mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('oldestFiles')}</h4>
          <div className="space-y-1">
            {stats.oldestFiles.map((file) => (
              <div key={file.path} className="flex items-center gap-2 text-[10px] py-0.5">
                <span className="truncate flex-1" style={{ color: 'var(--color-text)' }}>{file.name}</span>
                <span className="shrink-0" style={{ color: 'var(--color-text-muted)' }}>
                  {new Date(file.modified).toLocaleDateString(settings.lang === 'ru' ? 'ru-RU' : settings.lang === 'en' ? 'en-US' : settings.lang === 'zh' ? 'zh-CN' : settings.lang === 'de' ? 'de-DE' : settings.lang === 'fr' ? 'fr-FR' : settings.lang === 'es' ? 'es-ES' : settings.lang === 'ja' ? 'ja-JP' : settings.lang === 'ar' ? 'ar-SA' : 'ru-RU')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

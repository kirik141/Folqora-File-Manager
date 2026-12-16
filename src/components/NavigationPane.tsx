import { useEffect, useState, useCallback } from 'react';
import type { QuickLocation } from '../api/client';
import type { FileEntry } from '../types';
import * as api from '../api/client';
import { useTranslation } from '../i18n';

interface NavigationPaneProps {
  quickAccess: QuickLocation[];
  drives: FileEntry[];
  currentPath: string;
  onNavigate: (path: string) => void;
}

function NavItem({ icon, label, path, active, onNavigate }: { icon: string; label: string; path: string; active: boolean; onNavigate: (p: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(path)}
      className="nav-item w-full text-left"
      style={active ? { background: 'color-mix(in srgb, var(--color-accent) 15%, transparent)', color: 'var(--color-accent)', fontWeight: 500 } : undefined}
      title={path}
    >
      <span className="shrink-0 w-5 text-center text-base">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

function FolderNode({ entry, currentPath, depth, onNavigate, icon }: { entry: FileEntry; currentPath: string; depth: number; onNavigate: (p: string) => void; icon?: string }) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const isCurrentOrAncestor = currentPath.startsWith(entry.path);
  const isActive = currentPath.replace(/\\/g, '/') === entry.path.replace(/\\/g, '/');

  useEffect(() => { if (isCurrentOrAncestor && !expanded) setExpanded(true); }, [isCurrentOrAncestor]);

  const loadChildren = useCallback(async () => {
    if (children.length > 0) return;
    setLoading(true);
    try { const data = await api.listFiles(entry.path); setChildren(data.entries.filter((e) => e.isDirectory)); }
    catch {} finally { setLoading(false); }
  }, [entry.path, children.length]);

  const toggle = async () => {
    if (!expanded && children.length === 0) await loadChildren();
    setExpanded(!expanded);
  };

  return (
    <div>
      <div
        className={`flex items-center gap-1 py-[5px] px-2 rounded-md cursor-pointer text-[13px] transition-colors ${isActive ? '' : 'hover-item'}`}
        style={{
          paddingLeft: `${depth * 16 + 8}px`,
          ...(isActive ? { background: 'color-mix(in srgb, var(--color-accent) 20%, transparent)', color: 'var(--color-accent)', fontWeight: 500 } : { color: 'var(--color-text)' }),
        }}
        onClick={() => onNavigate(entry.path)}
      >
        <button
          type="button"
          className="w-4 h-4 flex items-center justify-center text-[10px] shrink-0 rounded"
          style={{ color: 'var(--color-text-muted)' }}
          onClick={(e) => { e.stopPropagation(); toggle(); }}
        >
          {loading ? '…' : expanded ? '▼' : '▶'}
        </button>
        <span className="text-base shrink-0">{icon ?? (expanded ? '📂' : '📁')}</span>
        <span className="truncate">{entry.name}</span>
      </div>
      {expanded && children.map((child) => (
        <FolderNode key={child.path} entry={child} currentPath={currentPath} depth={depth + 1} onNavigate={onNavigate} />
      ))}
    </div>
  );
}

export function NavigationPane({ quickAccess, drives, currentPath, onNavigate }: NavigationPaneProps) {
  const { t } = useTranslation();
  const normCurrent = currentPath.replace(/\\/g, '/').toLowerCase();
  const isActive = (p: string) => normCurrent === p.replace(/\\/g, '/').toLowerCase();
  const [showDrives, setShowDrives] = useState(true);
  const [showQuickAccess, setShowQuickAccess] = useState(true);

  return (
    <div className="h-full overflow-y-auto py-2 px-1.5 space-y-1">
      <section>
        <button
          type="button"
          onClick={() => setShowQuickAccess(!showQuickAccess)}
          className="nav-section-title w-full text-left flex items-center gap-1"
        >
          <svg width="8" height="8" viewBox="0 0 8 8" className={`transition-transform ${showQuickAccess ? 'rotate-90' : ''}`}>
            <path d="M2 1L6 4L2 7" stroke="currentColor" strokeWidth="1.5" fill="none" />
          </svg>
          {t('quickAccess')}
        </button>
        {showQuickAccess && (
          <div className="space-y-0.5">
            {quickAccess.map((loc) => {
              const locNameMap: Record<string, string> = {
                home: t('locHome'), desktop: t('locDesktop'), documents: t('locDocuments'),
                downloads: t('locDownloads'), pictures: t('locPictures'), music: t('locMusic'), videos: t('locVideos'),
              };
              return <NavItem key={loc.id} icon={loc.icon} label={locNameMap[loc.id] || loc.name} path={loc.path} active={isActive(loc.path)} onNavigate={onNavigate} />;
            })}
          </div>
        )}
      </section>
      <section>
        <button
          type="button"
          onClick={() => setShowDrives(!showDrives)}
          className="nav-section-title w-full text-left flex items-center gap-1"
        >
          <svg width="8" height="8" viewBox="0 0 8 8" className={`transition-transform ${showDrives ? 'rotate-90' : ''}`}>
            <path d="M2 1L6 4L2 7" stroke="currentColor" strokeWidth="1.5" fill="none" />
          </svg>
          {t('drives')}
        </button>
        {showDrives && (
          <div className="space-y-0.5">
            {drives.map((drive) => (
              <FolderNode key={drive.path} entry={drive} currentPath={currentPath} depth={0} onNavigate={onNavigate} icon="💾" />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

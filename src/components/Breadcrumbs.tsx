interface BreadcrumbsProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Breadcrumbs({ currentPath, onNavigate }: BreadcrumbsProps) {
  if (!currentPath) return null;
  const isWin = /^[A-Za-z]:/.test(currentPath) || currentPath.includes('\\');
  const segments: { label: string; path: string }[] = [];

  if (isWin) {
    const normalized = currentPath.replace(/\//g, '\\');
    const parts = normalized.split('\\').filter(Boolean);
    let built = '';
    for (let i = 0; i < parts.length; i++) {
      if (i === 0 && /^[A-Za-z]:$/.test(parts[i])) built = parts[i] + '\\';
      else built = built.endsWith('\\') ? built + parts[i] : built + '\\' + parts[i];
      segments.push({ label: parts[i], path: built });
    }
  } else {
    const parts = currentPath.split('/').filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      segments.push({ label: parts[i], path: '/' + parts.slice(0, i + 1).join('/') });
    }
  }

  return (
    <nav className="flex items-center gap-0.5 px-4 py-2 text-[13px] overflow-x-auto shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)', background: 'color-mix(in srgb, var(--color-surface-light) 30%, transparent)' }}>
      {segments.map((seg, i) => (
        <span key={`${seg.path}-${i}`} className="flex items-center shrink-0">
          {i > 0 && <svg width="12" height="12" viewBox="0 0 12 12" className="mx-0.5 shrink-0" style={{ color: 'color-mix(in srgb, var(--color-text-muted) 50%, transparent)' }}><path d="M4 2L8 6L4 10" stroke="currentColor" strokeWidth="1.5" fill="none" /></svg>}
          <button
            type="button"
            onClick={() => onNavigate(seg.path)}
            className="px-2 py-1 rounded-md transition-all truncate max-w-[180px]"
            style={i === segments.length - 1
              ? { color: 'var(--color-accent)', fontWeight: 500, background: 'color-mix(in srgb, var(--color-accent) 10%, transparent)' }
              : { color: 'var(--color-text-muted)' }
            }
            onMouseEnter={(e) => { if (i !== segments.length - 1) { e.currentTarget.style.color = 'var(--color-text)'; e.currentTarget.style.background = 'var(--color-surface-lighter)'; } }}
            onMouseLeave={(e) => { if (i !== segments.length - 1) { e.currentTarget.style.color = 'var(--color-text-muted)'; e.currentTarget.style.background = 'transparent'; } }}
            title={seg.path}
          >
            {i === 0 && /^[A-Za-z]:\\?$/.test(seg.label) ? <span className="flex items-center gap-1"><span>💾</span><span>{seg.label}</span></span> : seg.label}
          </button>
        </span>
      ))}
    </nav>
  );
}

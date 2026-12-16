import { useEffect, useRef } from 'react';

export interface ContextMenuAction {
  label: string;
  icon?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
}

export function ContextMenu({ x, y, actions, onClose }: { x: number; y: number; actions: ContextMenuAction[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('mousedown', handleClick); document.removeEventListener('keydown', handleKey); };
  }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.right > window.innerWidth) el.style.left = `${x - rect.width}px`;
    if (rect.bottom > window.innerHeight) el.style.top = `${y - rect.height}px`;
  }, [x, y]);

  return (
    <div ref={ref} className="fixed z-50 min-w-[200px] py-1.5 animate-in"
      style={{ left: x, top: y, background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', borderRadius: 12, boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {actions.map((action, i) => {
        if (action.separator) return <div key={`sep-${i}`} className="mx-2 my-1" style={{ height: 1, background: 'var(--color-surface-border)' }} />;
        return (
          <button key={action.label} type="button" disabled={action.disabled}
            onClick={() => { action.onClick(); onClose(); }}
            className="w-full text-left px-3 py-1.5 text-[13px] flex items-center gap-2.5 transition-colors disabled:opacity-40 rounded-md"
            style={{ color: action.danger ? 'var(--color-danger)' : 'var(--color-text)' }}
          >
            {action.icon && <span className="w-5 text-center">{action.icon}</span>}
            {action.label}
          </button>
        );
      })}
    </div>
  );
}

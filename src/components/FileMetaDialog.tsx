import { useEffect, useState } from 'react';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useExtraT } from '../i18n-extra';
import { Tooltip } from './Tooltip';

export const LABEL_COLORS = [
  '#ff6b6b', '#ffa94d', '#fcc419', '#51cf66',
  '#4dabf7', '#9775fa', '#f783ac', '#8b8fa3',
];

interface FileMetaDialogProps {
  open: boolean;
  paths: string[];
  onClose: () => void;
  onSaved?: () => void;
}

export function FileMetaDialog({ open, paths, onClose, onSaved }: FileMetaDialogProps) {
  const { t } = useTranslation();
  const x = useExtraT();
  const [tags, setTags] = useState<string[]>([]);
  const [color, setColor] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [known, setKnown] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || paths.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const [meta, allTags] = await Promise.all([api.metaGet(paths), api.metaTags()]);
        if (cancelled) return;
        const first = meta[paths[0]];
        setTags(first?.tags ? [...first.tags] : []);
        setColor(first?.color);
        setInput('');
        setKnown(Array.isArray(allTags) ? allTags : []);
      } catch {
        if (!cancelled) { setTags([]); setColor(undefined); }
      }
    })();
    return () => { cancelled = true; };
  }, [open, paths]);

  if (!open || paths.length === 0) return null;

  const addTag = (raw: string) => {
    const value = raw.trim().replace(/^#/, '');
    if (!value) return;
    if (!tags.includes(value)) setTags([...tags, value]);
    setInput('');
  };

  const save = async () => {
    setSaving(true);
    try {
      const pending = input.trim();
      const finalTags = pending && !tags.includes(pending.replace(/^#/, '')) ? [...tags, pending.replace(/^#/, '')] : tags;
      for (const p of paths) await api.metaSet(p, finalTags, color);
      onSaved?.();
    } finally {
      setSaving(false);
      setInput('');
      onClose();
    }
  };

  const suggestions = known.filter((tag) => !tags.includes(tag)).slice(0, 8);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-md mx-4 rounded-2xl overflow-hidden animate-in"
        style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
        <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--color-surface-border)' }}>
          <div className="min-w-0">
            <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>🏷️ {x('fmTitle')}</h3>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--color-text-muted)' }} title={paths[0]}>
              {paths.length === 1 ? (paths[0].split(/[/\\]/).pop() || paths[0]) : `${x('fmApplyTo')}: ${paths.length}`}
            </p>
          </div>
          <Tooltip label={t('cancel')} align="right">
            <button type="button" onClick={onClose} className="p-1 rounded hover-item" style={{ color: 'var(--color-text-muted)' }}>✕</button>
          </Tooltip>
        </div>

        <div className="px-6 py-4 space-y-4">
          <div>
            <label className="text-xs font-medium mb-2 block" style={{ color: 'var(--color-text-muted)' }}>{x('fmTags')}</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {tags.length === 0 ? (
                <span className="text-[11px]" style={{ color: 'var(--color-text-muted)', opacity: 0.7 }}>—</span>
              ) : tags.map((tag) => (
                <span key={tag} className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md"
                  style={{ background: 'color-mix(in srgb, var(--color-accent) 14%, transparent)', color: 'var(--color-accent)' }}>
                  #{tag}
                  <button type="button" onClick={() => setTags(tags.filter((tg) => tg !== tag))}
                    className="text-[10px] leading-none" style={{ color: 'var(--color-text-muted)' }}>✕</button>
                </span>
              ))}
            </div>
            <input value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); addTag(input); }
                if (e.key === 'Backspace' && !input && tags.length > 0) setTags(tags.slice(0, -1));
              }}
              placeholder={x('fmTagHint')}
              className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {suggestions.map((tag) => (
                  <button key={tag} type="button" onClick={() => addTag(tag)}
                    className="text-[11px] px-2 py-0.5 rounded-md hover-item"
                    style={{ color: 'var(--color-text-muted)', border: '1px solid var(--color-surface-border)' }}>#{tag}</button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-medium mb-2 block" style={{ color: 'var(--color-text-muted)' }}>{x('fmColor')}</label>
            <div className="flex items-center gap-2 flex-wrap">
              <button type="button" onClick={() => setColor(undefined)}
                className="text-[11px] px-2.5 py-1 rounded-lg"
                style={{
                  color: color ? 'var(--color-text-muted)' : 'var(--color-accent)',
                  border: `1px solid ${color ? 'var(--color-surface-border)' : 'var(--color-accent)'}`,
                }}>{x('fmNone')}</button>
              {LABEL_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)}
                  className="w-6 h-6 rounded-full transition-all"
                  style={{
                    background: c,
                    boxShadow: color === c ? `0 0 0 2px var(--color-surface-light), 0 0 0 4px ${c}` : 'none',
                  }} />
              ))}
            </div>
          </div>

          <p className="text-[10px]" style={{ color: 'var(--color-text-muted)', opacity: 0.7 }}>{x('fmHint')}</p>
        </div>

        <div className="px-6 py-3 flex gap-2 justify-end border-t" style={{ borderColor: 'var(--color-surface-border)' }}>
          <button type="button" onClick={onClose} className="btn-secondary">{t('cancel')}</button>
          <button type="button" onClick={save} disabled={saving} className="btn-primary disabled:opacity-50">{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

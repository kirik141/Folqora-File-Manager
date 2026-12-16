import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useExtraT } from '../i18n-extra';
import type { Workspace } from '../types';
import { Tooltip } from './Tooltip';

interface WorkspacesPanelProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

interface FormState {
  id?: string;
  name: string;
  note: string;
  folders: string[];
}

const EMPTY_FORM: FormState = { name: '', note: '', folders: [] };

export function WorkspacesPanel({ open, onClose, onNavigate }: WorkspacesPanelProps) {
  const { t } = useTranslation();
  const x = useExtraT();
  const [items, setItems] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.workspacesList();
      setItems(Array.isArray(rows) ? rows : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  if (!open) return null;

  const addFolder = async () => {
    const picked = await api.pickFolder();
    if (!picked || !form) return;
    if (form.folders.includes(picked)) return;
    setForm({ ...form, folders: [...form.folders, picked] });
  };

  const save = async () => {
    if (!form || !form.name.trim()) return;
    setSaving(true);
    try {
      const saved = await api.workspacesSave({ id: form.id, name: form.name, note: form.note, folders: form.folders });
      if (!saved) setMessage(x('wsFoldersGone'));
      setForm(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (workspace: Workspace) => {
    if (!confirm(x('wsConfirmDelete'))) return;
    await api.workspacesDelete(workspace.id);
    await load();
  };

  const startEdit = (workspace: Workspace) => {
    setForm({ id: workspace.id, name: workspace.name, note: workspace.note, folders: [...workspace.folders] });
  };

  return (
    <div className="absolute right-0 top-12 bottom-8 w-[400px] z-40 animate-slide-in flex flex-col"
      style={{ background: 'var(--color-surface-light)', borderLeft: '1px solid var(--color-surface-border)', boxShadow: '-8px 0 24px rgba(0,0,0,0.3)' }}>
      <div className="flex items-center justify-between px-3 py-2 shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
        <span className="text-xs font-semibold truncate" style={{ color: 'var(--color-text)' }}>🗂️ {x('wsTitle')}</span>
        <div className="flex items-center gap-1">
          <Tooltip label={x('wsNew')}>
            <button type="button" onClick={() => setForm({ ...EMPTY_FORM })}
              className="p-1 rounded hover-item" style={{ color: 'var(--color-accent)' }}>＋</button>
          </Tooltip>
          <Tooltip label={t('refresh')}>
            <button type="button" onClick={load} className="p-1 rounded hover-item" style={{ color: 'var(--color-text-muted)' }}>🔄</button>
          </Tooltip>
          <Tooltip label={t('cancel')} align="right">
            <button type="button" onClick={onClose} className="p-1 rounded hover-item" style={{ color: 'var(--color-text-muted)' }}>✕</button>
          </Tooltip>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {form && (
          <div className="px-3 py-3 space-y-2" style={{ borderBottom: '1px solid var(--color-surface-border)', background: 'var(--color-surface)' }}>
            <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--color-text-muted)' }}>
              {form.id ? x('wsEdit') : x('wsNew')}
            </div>
            <input value={form.name} autoFocus onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={x('wsName')}
              className="w-full rounded-lg px-2.5 py-1.5 text-[12px] focus:outline-none"
              style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
            <textarea value={form.note} rows={2} onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder={x('wsNote')}
              className="w-full rounded-lg px-2.5 py-1.5 text-[12px] resize-none focus:outline-none"
              style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
            <div className="space-y-1">
              {form.folders.map((folder) => (
                <div key={folder} className="flex items-center gap-1.5 px-2 py-1 rounded-lg"
                  style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)' }}>
                  <span className="text-[10px] text-xs shrink-0">📁</span>
                  <span className="text-[11px] truncate flex-1" title={folder} style={{ color: 'var(--color-text-muted)' }}>{folder}</span>
                  <button type="button" className="text-[10px] shrink-0" style={{ color: 'var(--color-danger)' }}
                    onClick={() => setForm({ ...form, folders: form.folders.filter((f) => f !== folder) })}>✕</button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={addFolder} className="text-[11px] px-2 py-1 rounded-lg"
                style={{ color: 'var(--color-accent)', border: '1px solid var(--color-surface-border)', background: 'var(--color-surface-light)' }}>
                ＋ {x('wsAddFolder')}
              </button>
              <div className="flex-1" />
              <button type="button" onClick={() => setForm(null)} className="text-[11px] px-2 py-1 rounded-lg"
                style={{ color: 'var(--color-text-muted)' }}>{t('cancel')}</button>
              <button type="button" onClick={save} disabled={saving || !form.name.trim()} className="btn-primary !py-1 !px-3 !text-[11px] disabled:opacity-50">
                {x('wsSave')}
              </button>
            </div>
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-xs animate-pulse" style={{ color: 'var(--color-text-muted)' }}>
            {t('loadingDots')}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2 px-4 text-center" style={{ color: 'var(--color-text-muted)' }}>
            <span className="text-3xl" style={{ opacity: 0.35 }}>🗂️</span>
            <p className="text-xs">{x('wsEmpty')}</p>
          </div>
        ) : (
          items.map((workspace) => (
            <div key={workspace.id} className="px-3 py-2.5" style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-surface-border) 55%, transparent)' }}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-medium truncate" title={workspace.name} style={{ color: 'var(--color-text)' }}>{workspace.name}</div>
                  {workspace.note && (
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{workspace.note}</div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Tooltip label={x('wsEdit')} align="right">
                    <button type="button" onClick={() => startEdit(workspace)} className="p-1 rounded hover-item text-[11px]"
                      style={{ color: 'var(--color-text-muted)' }}>✏️</button>
                  </Tooltip>
                  <Tooltip label={x('wsDelete')} align="right">
                    <button type="button" onClick={() => remove(workspace)} className="p-1 rounded hover-item text-[11px]"
                      style={{ color: 'var(--color-danger)' }}>🗑️</button>
                  </Tooltip>
                </div>
              </div>
              <div className="mt-1.5 space-y-0.5">
                {workspace.folders.length === 0 ? (
                  <div className="text-[10px]" style={{ color: 'var(--color-text-muted)', opacity: 0.7 }}>{x('wsFoldersGone')}</div>
                ) : workspace.folders.map((folder) => (
                  <button key={folder} type="button" onClick={() => onNavigate(folder)}
                    className="w-full flex items-center gap-1.5 px-2 py-1 rounded-lg text-left hover-item"
                    title={`${x('wsFolderHint')}: ${folder}`}>
                    <span className="text-[11px] shrink-0">📁</span>
                    <span className="text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>{folder}</span>
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {message && (
        <div className="px-3 py-2 text-[11px] shrink-0" style={{ borderTop: '1px solid var(--color-surface-border)', color: 'var(--color-warning)' }}>
          {message}
        </div>
      )}
    </div>
  );
}

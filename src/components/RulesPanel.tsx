import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useExtraT } from '../i18n-extra';
import type { AppliedRule, Rule } from '../types';
import { Tooltip } from './Tooltip';

interface RulesPanelProps {
  open: boolean;
  onClose: () => void;
  onApplied?: () => void;
}

interface FormState {
  id?: string;
  name: string;
  sourceFolder: string;
  destFolder: string;
  action: 'move' | 'copy';
  extensionsText: string;
  nameContains: string;
  olderThanDays: string;
  minSizeMB: string;
  enabled: boolean;
}

const EMPTY: FormState = {
  name: '', sourceFolder: '', destFolder: '', action: 'move',
  extensionsText: '', nameContains: '', olderThanDays: '', minSizeMB: '', enabled: true,
};

function folderShort(path: string): string {
  const parts = path.split(/[/\\]/).filter(Boolean);
  return parts.length <= 2 ? path : `…\\${parts.slice(-2).join('\\')}`;
}

export function RulesPanel({ open, onClose, onApplied }: RulesPanelProps) {
  const { t } = useTranslation();
  const x = useExtraT();
  const [rules, setRules] = useState<Rule[]>([]);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try { setRules(await api.rulesList()); } catch { setRules([]); }
  }, []);

  useEffect(() => { if (open) load(); }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const off = api.onRuleApplied((applied: AppliedRule) => {
      setMessage(`${x('ruApplied')}: ${applied.ruleName} → ${folderShort(applied.to)}`);
      onApplied?.();
    });
    return () => off();
  }, [open, onApplied, x]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!open) return null;

  const pickSource = async () => {
    const picked = await api.pickFolder();
    if (picked && form) setForm({ ...form, sourceFolder: picked });
  };
  const pickDest = async () => {
    const picked = await api.pickFolder();
    if (picked && form) setForm({ ...form, destFolder: picked });
  };

  const save = async () => {
    if (!form || !form.sourceFolder || !form.destFolder) { setMessage(x('ruHint')); return; }
    setSaving(true);
    try {
      await api.rulesSave({
        id: form.id,
        name: form.name || x('ruNew'),
        sourceFolder: form.sourceFolder,
        destFolder: form.destFolder,
        action: form.action,
        extensions: form.extensionsText.split(/[,\s;]+/).map((e) => e.replace(/^\./, '')).filter(Boolean),
        nameContains: form.nameContains,
        olderThanDays: Number(form.olderThanDays) || 0,
        minSizeMB: Number(form.minSizeMB) || 0,
        enabled: form.enabled,
      });
      setForm(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (rule: Rule) => {
    await api.rulesToggle(rule.id, !rule.enabled);
    await load();
  };

  const remove = async (rule: Rule) => {
    if (!confirm(x('ruConfirmDelete'))) return;
    await api.rulesDelete(rule.id);
    await load();
  };

  const edit = (rule: Rule) => setForm({
    id: rule.id,
    name: rule.name,
    sourceFolder: rule.sourceFolder,
    destFolder: rule.destFolder,
    action: rule.action,
    extensionsText: rule.extensions.join(', '),
    nameContains: rule.nameContains,
    olderThanDays: rule.olderThanDays ? String(rule.olderThanDays) : '',
    minSizeMB: rule.minSizeMB ? String(rule.minSizeMB) : '',
    enabled: rule.enabled,
  });

  const field = 'w-full rounded-lg px-2.5 py-1.5 text-[12px] focus:outline-none';
  const fieldStyle = { background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' };

  return (
    <div className="absolute right-0 top-12 bottom-8 w-[400px] z-40 animate-slide-in flex flex-col"
      style={{ background: 'var(--color-surface-light)', borderLeft: '1px solid var(--color-surface-border)', boxShadow: '-8px 0 24px rgba(0,0,0,0.3)' }}>
      <div className="flex items-center justify-between px-3 py-2 shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
        <span className="text-xs font-semibold truncate" style={{ color: 'var(--color-text)' }}>🧩 {x('ruTitle')}</span>
        <div className="flex items-center gap-1">
          <Tooltip label={x('ruNew')}>
            <button type="button" onClick={() => setForm({ ...EMPTY })} className="p-1 rounded hover-item" style={{ color: 'var(--color-accent)' }}>＋</button>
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
              {form.id ? x('ruEdit') : x('ruNew')}
            </div>
            <input value={form.name} autoFocus placeholder={x('ruName')} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={field} style={fieldStyle} />

            <div className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{x('ruSource')}</div>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 text-[11px] truncate px-2 py-1 rounded-lg" title={form.sourceFolder}
                style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: form.sourceFolder ? 'var(--color-text)' : 'var(--color-text-muted)' }}>
                {form.sourceFolder ? folderShort(form.sourceFolder) : '—'}
              </div>
              <button type="button" onClick={pickSource} className="text-[11px] px-2 py-1 rounded-lg"
                style={{ color: 'var(--color-accent)', border: '1px solid var(--color-surface-border)' }}>📂</button>
            </div>

            <div className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{x('ruDest')}</div>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 text-[11px] truncate px-2 py-1 rounded-lg" title={form.destFolder}
                style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: form.destFolder ? 'var(--color-text)' : 'var(--color-text-muted)' }}>
                {form.destFolder ? folderShort(form.destFolder) : '—'}
              </div>
              <button type="button" onClick={pickDest} className="text-[11px] px-2 py-1 rounded-lg"
                style={{ color: 'var(--color-accent)', border: '1px solid var(--color-surface-border)' }}>📂</button>
            </div>

            <div className="flex items-center gap-2">
              <select value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value as 'move' | 'copy' })}
                className="text-[11px] px-2 py-1 rounded-lg focus:outline-none" style={fieldStyle}>
                <option value="move">{x('ruMove')}</option>
                <option value="copy">{x('ruCopy')}</option>
              </select>
              <input value={form.extensionsText} placeholder={`${x('ruExt')}: pdf, jpg`} onChange={(e) => setForm({ ...form, extensionsText: e.target.value })}
                className={field} style={fieldStyle} />
            </div>
            <input value={form.nameContains} placeholder={`${x('ruNameContains')} (${x('ruAny')})`} onChange={(e) => setForm({ ...form, nameContains: e.target.value })}
              className={field} style={fieldStyle} />
            <div className="flex items-center gap-2">
              <input value={form.olderThanDays} type="number" min={0} placeholder={`${x('ruOlder')} (0)`}
                onChange={(e) => setForm({ ...form, olderThanDays: e.target.value })} className={field} style={fieldStyle} />
              <input value={form.minSizeMB} type="number" min={0} placeholder={`${x('ruMinSize')} (0)`}
                onChange={(e) => setForm({ ...form, minSizeMB: e.target.value })} className={field} style={fieldStyle} />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1" />
              <button type="button" onClick={() => setForm(null)} className="text-[11px] px-2 py-1 rounded-lg" style={{ color: 'var(--color-text-muted)' }}>{t('cancel')}</button>
              <button type="button" onClick={save} disabled={saving || !form.sourceFolder || !form.destFolder}
                className="btn-primary !py-1 !px-3 !text-[11px] disabled:opacity-50">{x('ruSave')}</button>
            </div>
          </div>
        )}

        {rules.length === 0 && !form ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2 px-4 text-center" style={{ color: 'var(--color-text-muted)' }}>
            <span className="text-3xl" style={{ opacity: 0.35 }}>🧩</span>
            <p className="text-xs">{x('ruEmpty')}</p>
          </div>
        ) : rules.map((rule) => (
          <div key={rule.id} className="px-3 py-2.5" style={{ borderBottom: '1px solid color-mix(in srgb, var(--color-surface-border) 55%, transparent)' }}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-medium truncate" style={{ color: rule.enabled ? 'var(--color-text)' : 'var(--color-text-muted)' }}>{rule.name}</div>
                <div className="text-[10px] truncate" title={`${rule.sourceFolder} → ${rule.destFolder}`} style={{ color: 'var(--color-text-muted)' }}>
                  {folderShort(rule.sourceFolder)} → {folderShort(rule.destFolder)}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: 'var(--color-text-muted)', opacity: 0.8 }}>
                  {rule.action === 'copy' ? x('ruCopy') : x('ruMove')}
                  {rule.extensions.length > 0 ? ` · .${rule.extensions.join(', .')}` : ` · ${x('ruAny')}`}
                  {rule.olderThanDays > 0 ? ` · ${rule.olderThanDays} ${x('ruOlder').toLowerCase()}` : ''}
                  {rule.minSizeMB > 0 ? ` · >${rule.minSizeMB} ${x('ruMinSize').toLowerCase()}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Tooltip label={rule.enabled ? x('ruEnabled') : x('ruDisabled')} align="right">
                  <button type="button" onClick={() => toggle(rule)} className="p-1 rounded hover-item text-[11px]"
                    style={{ color: rule.enabled ? 'var(--color-success)' : 'var(--color-text-muted)' }}>{rule.enabled ? '✅' : '⏸'}</button>
                </Tooltip>
                <Tooltip label={x('ruEdit')} align="right">
                  <button type="button" onClick={() => edit(rule)} className="p-1 rounded hover-item text-[11px]" style={{ color: 'var(--color-text-muted)' }}>✏️</button>
                </Tooltip>
                <Tooltip label={x('ruDelete')} align="right">
                  <button type="button" onClick={() => remove(rule)} className="p-1 rounded hover-item text-[11px]" style={{ color: 'var(--color-danger)' }}>🗑️</button>
                </Tooltip>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="px-3 py-2 text-[10px] shrink-0" style={{ borderTop: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)' }}>
        {message || x('ruHint')}
      </div>
    </div>
  );
}

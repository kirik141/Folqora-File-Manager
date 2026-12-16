import { useEffect, useState } from 'react';
import type { RenameProgress, RenameSuggestion } from '../types';
import * as api from '../api/client';
import { useTranslation } from '../i18n';

interface RenameButtonProps { selectedPaths: string[]; allSelectedPaths?: string[]; onRenamed: () => void; }

const MEDIA_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.tif', '.tiff', '.avif', '.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.wmv', '.3gp', '.mpg', '.mpeg']);

export function RenameButton({ selectedPaths, allSelectedPaths, onRenamed }: RenameButtonProps) {
  const { t, lang } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<RenameSuggestion[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [progress, setProgress] = useState<RenameProgress | null>(null);
  const [fastMode, setFastMode] = useState(true);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [renameMode, setRenameMode] = useState<'smart' | 'date' | 'datetime' | 'template' | 'vision'>('smart');
  const [visionStatus, setVisionStatus] = useState<{ available: boolean; model: string | null; installCommand: string } | null>(null);

  const [templatePreset, setTemplatePreset] = useState('type_text');
  const [customTemplate, setCustomTemplate] = useState('');

  useEffect(() => { const unsub = window.electronAPI.onRenameProgress((p) => { setProgress(p as RenameProgress); }); return () => unsub(); }, []);

  const loadStatus = (mode: 'vision') => {
    api.visionStatus().then(setVisionStatus).catch(() => setVisionStatus(null));
  };

  const runSuggest = async (mode: typeof renameMode, paths: string[]) => {
    const baseFiles = paths.filter((p) => !p.endsWith('/') && !p.endsWith('\\'));
    if (baseFiles.length === 0 && mode !== 'vision') return;
    setSuggestions([]); // Clear old suggestions
    setShowModal(false); // Close any old modal
    setLoading(true); setProgress({ current: 0, total: paths.length, currentFile: '', status: 'running' });
    try {
      let files = baseFiles;
      // In the photo mode a selected folder is scanned for pictures and videos.
      if (mode === 'vision') {
        const expanded: string[] = [];
        for (const p of paths) {
          const isDir = p.endsWith('/') || p.endsWith('\\');
          if (!isDir) { expanded.push(p); continue; }
          try {
            const res = await api.listFiles(p);
            for (const e of res.entries) {
              if (!e.isDirectory && MEDIA_EXTS.has((e.extension || '').toLowerCase())) expanded.push(e.path);
            }
          } catch {}
        }
        files = expanded;
      }
      if (files.length === 0) { setLoading(false); setProgress(null); return; }
      // Pass mode and template as part of the mode string
      let modeParam: string = mode;
      if (mode === 'template') {
        if (templatePreset === 'custom' && customTemplate) {
          modeParam = `template:custom:${encodeURIComponent(customTemplate)}`;
        } else {
          modeParam = `template:${templatePreset}`;
        }
      }
      if (mode === 'vision') modeParam = `vision:${lang}`;
      if (files.length === 1) { const s = await api.suggestRename(files[0], modeParam); setSuggestions([s]); }
      else { const batch = await api.suggestBatchRename(files, fastMode, modeParam); setSuggestions(batch); }
      setShowModal(true);
    } catch (err) { alert(`Error: ${err}`); }
    finally { setLoading(false); setProgress(null); }
  };

  const handleSuggest = () => runSuggest(renameMode, selectedPaths);
  const handleVisionClick = () => {
    setRenameMode('vision');
    loadStatus('vision');
    const paths = allSelectedPaths && allSelectedPaths.length > 0 ? allSelectedPaths : selectedPaths;
    runSuggest('vision', paths);
  };
  const handleApply = async () => {
    setLoading(true); setProgress({ current: 0, total: suggestions.length, currentFile: '', status: 'running' });
    try {
      if (suggestions.length === 1) await api.applyRename(suggestions[0]);
      else await api.applyBatchRename(suggestions);
      setShowModal(false); setSuggestions([]); onRenamed();
    } catch (err) { alert(`Error: ${err}`); }
    finally { setLoading(false); setProgress(null); }
  };

  const startEdit = (i: number) => { setEditIndex(i); setEditValue(suggestions[i].newName); };
  const confirmEdit = () => {
    if (editIndex === null) return;
    const s = suggestions[editIndex];
    const dir = s.oldPath.substring(0, Math.max(s.oldPath.lastIndexOf('/'), s.oldPath.lastIndexOf('\\')));
    const updated = [...suggestions]; updated[editIndex] = { ...s, newName: editValue, newPath: dir + '/' + editValue };
    setSuggestions(updated); setEditIndex(null);
  };
  const removeSuggestion = (i: number) => setSuggestions(suggestions.filter((_, j) => j !== i));

  const filesOnly = selectedPaths.filter((p) => { const n = p.split(/[/\\]/).pop() || ''; return n && !n.startsWith('.'); });
  const allPaths = allSelectedPaths && allSelectedPaths.length > 0 ? allSelectedPaths : selectedPaths;
  const pct = progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  const renameBtnBase = "inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium transition-all border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
  const renameBtnMain = `${renameBtnBase} rounded-l-lg border-r-0`;
  const renameBtnSelect = `${renameBtnBase} rounded-r-lg border-l-0 px-2`;
  const renameBtnShared = { background: 'var(--color-surface)', borderColor: 'var(--color-surface-border)', color: 'var(--color-text)' };

  return (
    <>
      <div className="flex items-center flex-wrap gap-y-1">
        <button type="button" disabled={(filesOnly.length === 0 && !(renameMode === 'vision' && selectedPaths.length > 0)) || loading} onClick={handleSuggest}
          className={renameBtnMain}
          style={{ ...renameBtnShared, background: filesOnly.length > 0 ? 'var(--color-surface-lighter)' : 'var(--color-surface)' }}>
          {loading ? `⏳ ${pct}%` : filesOnly.length > 1 ? `📝 ${t('rename')} (${filesOnly.length})` : `📝 ${t('renameSmart')}`}
        </button>
        <select value={renameMode} onChange={(e) => {
            const next = e.target.value as typeof renameMode;
            setRenameMode(next);
            if (next === 'vision') loadStatus(next);
          }}
          className={renameBtnSelect}
          style={renameBtnShared}>
          <option value="smart">{t('modeSmart')}</option>
          <option value="vision">🖼 {t('modeVision')}</option>
          <option value="template">{t('modeTemplate')}</option>
          <option value="date">{t('modeDate')}</option>
          <option value="datetime">{t('modeDatetime')}</option>
        </select>
        <button type="button" onClick={handleVisionClick} disabled={allPaths.length === 0 || loading}
          title={`${t('modeVision')}: ${t('renameSmart')}`}
          className={`${renameBtnBase} rounded-lg ml-1`}
          style={{ ...renameBtnShared, background: 'var(--color-surface-lighter)' }}>
          🖼️
        </button>
        {renameMode === 'vision' && visionStatus && !visionStatus.available && (
          <span className="ml-2 text-[11px] leading-tight max-w-[360px]" style={{ color: 'var(--color-warning, var(--color-text-muted))' }} title={visionStatus.installCommand}>
            {t('visionNoModel')}
          </span>
        )}
      </div>
      {renameMode === 'template' && (
        <div className="flex items-center">
          <select value={templatePreset} onChange={(e) => setTemplatePreset(e.target.value)}
            className={`${renameBtnBase} rounded-l-lg border-r-0`}
            style={renameBtnShared}>
            <option value="type_text">{t('tmplTypeText')}</option>
            <option value="text_date">{t('tmplTextDate')}</option>
            <option value="type_date">{t('tmplTypeDate')}</option>
            <option value="text_number">{t('tmplTextNumber')}</option>
            <option value="surname_number_date">{t('tmplTopicNumberDate')}</option>
            <option value="custom">{t('tmplCustom')}</option>
          </select>
          {templatePreset === 'custom' && (
            <input type="text" value={customTemplate} onChange={(e) => setCustomTemplate(e.target.value)}
              placeholder="{text}_{date}_{number}"
              className={`${renameBtnBase} rounded-r-lg border-l-0 w-40`}
              style={renameBtnShared} />
          )}
        </div>
      )}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
          <div className="w-full max-w-2xl mx-4 rounded-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
              <div>
                <h3 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>{t('renameTitle')}</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{suggestions.length} {t('statusBarFiles')} · {t('renameHint')}</p>
                {suggestions.some((s) => s.source === 'date') && (
                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{t('visionFallback')}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                {filesOnly.length > 1 && !loading && (
                  <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--color-text-muted)' }}>
                    <div className="relative">
                      <input type="checkbox" checked={fastMode} onChange={(e) => setFastMode(e.target.checked)} className="sr-only peer" />
                      <div className="w-8 h-4 rounded-full" style={{ background: fastMode ? 'var(--color-accent)' : 'var(--color-surface-lighter)' }} />
                      <div className="absolute left-0.5 top-0.5 w-3 h-3 bg-white rounded-full shadow-sm" style={{ transform: fastMode ? 'translateX(16px)' : 'translateX(0)', transition: 'transform 0.15s' }} />
                    </div>{t('renameWithoutOcr')}</label>
                )}
                <button type="button" onClick={() => setShowModal(false)} className="p-1 rounded-lg" style={{ color: 'var(--color-text-muted)' }}>✕</button>
              </div>
            </div>

            {progress && progress.status === 'running' && (
              <div className="px-6 py-3" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
                <div className="flex justify-between text-xs mb-1.5" style={{ color: 'var(--color-text-muted)' }}>
                  <span className="truncate max-w-[300px]">{progress.currentFile || '…'}</span>
                  <span className="tabular-nums">{progress.current}/{progress.total}</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-surface-lighter)' }}>
                  <div className="h-full rounded-full transition-all" style={{ background: 'var(--color-accent)', width: `${pct}%` }} />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2 min-h-0">
              {suggestions.length === 0 && <div className="text-center py-8" style={{ color: 'var(--color-text-muted)' }}>{t('renameNoSuggestions')}</div>}
              {suggestions.map((s, i) => (
                <div key={s.oldPath} className="rounded-xl p-3 group transition-all" style={{ background: 'var(--color-surface)', border: `1px solid ${editIndex === i ? 'var(--color-accent)' : 'var(--color-surface-border)'}` }}>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] truncate max-w-[180px] shrink-0" style={{ color: 'var(--color-text-muted)' }} title={s.oldName}>{s.oldName}</span>
                    <span style={{ color: 'var(--color-accent)' }}>→</span>
                    {editIndex === i ? (
                      <div className="flex items-center gap-1 flex-1">
                        <input type="text" value={editValue} onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditIndex(null); }}
                          className="flex-1 rounded-lg px-2 py-1 text-[13px] focus:outline-none"
                          style={{ background: 'var(--color-surface-lighter)', border: '1px solid var(--color-accent)', color: 'var(--color-text)' }} autoFocus />
                        <button type="button" onClick={confirmEdit} className="text-xs px-2 py-1 rounded-lg" style={{ background: 'var(--color-accent)', color: 'white' }}>✓</button>
                      </div>
                    ) : (
                      <span className="flex-1 text-[13px] font-medium cursor-pointer truncate" style={{ color: 'var(--color-accent)' }} onClick={() => startEdit(i)} title="Click to edit">{s.newName}</span>
                    )}
                    <button type="button" onClick={() => removeSuggestion(i)} className="opacity-0 group-hover:opacity-100 transition-opacity text-xs p-1 rounded" style={{ color: 'var(--color-text-muted)' }}>✕</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-6 py-4 flex gap-2 justify-end" style={{ borderTop: '1px solid var(--color-surface-border)' }}>
              <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">{t('renameCancel')}</button>
              <button type="button" onClick={handleApply} disabled={loading || suggestions.length === 0} className="btn-primary disabled:opacity-50">
                {loading ? '⏳…' : `✓ ${t('renameApply')} (${suggestions.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

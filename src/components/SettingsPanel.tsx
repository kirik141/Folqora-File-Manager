import { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import type { AccentPreset, ThemePreset, LangPreset } from '../types';
import { LANGUAGES, useTranslation } from '../i18n';
import { Toggle } from './Toggle';
import { loadHotkeys, saveHotkeys, resetHotkeys, formatHotkey, getHotkeyEntries, type HotkeyConfig } from '../utils/hotkeys';

const THEMES: { id: ThemePreset; emoji: string; labelKey: 'themeDark' | 'themeMidnight' | 'themeLight'; bg: string }[] = [
  { id: 'dark', emoji: '🌙', labelKey: 'themeDark', bg: '#1a1d23' },
  { id: 'midnight', emoji: '🌑', labelKey: 'themeMidnight', bg: '#0f1117' },
  { id: 'light', emoji: '☀️', labelKey: 'themeLight', bg: '#f8f9fa' },
];

const ACCENTS: { id: AccentPreset; color: string; gradient: string }[] = [
  { id: 'indigo', color: '#6366f1', gradient: 'linear-gradient(135deg, #6366f1, #8b5cf6)' },
  { id: 'blue', color: '#3b82f6', gradient: 'linear-gradient(135deg, #3b82f6, #60a5fa)' },
  { id: 'emerald', color: '#10b981', gradient: 'linear-gradient(135deg, #10b981, #34d399)' },
  { id: 'rose', color: '#f43f5e', gradient: 'linear-gradient(135deg, #f43f5e, #fb7185)' },
  { id: 'amber', color: '#f59e0b', gradient: 'linear-gradient(135deg, #f59e0b, #fbbf24)' },
];

const FONT_SIZES = [
  { id: 'sm' as const, labelKey: 'fontSizeSmall' as const },
  { id: 'md' as const, labelKey: 'fontSizeMedium' as const },
  { id: 'lg' as const, labelKey: 'fontSizeLarge' as const },
];

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, updateSettings } = useSettings();
  const { t } = useTranslation();
  const [hotkeys, setHotkeys] = useState<HotkeyConfig>(loadHotkeys);
  const [editingHotkey, setEditingHotkey] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setHotkeys(loadHotkeys());
    }
  }, [open]);

  const handleSaveHotkeys = () => {
    saveHotkeys(hotkeys);
  };

  const handleResetHotkeys = () => {
    const defaults = resetHotkeys();
    setHotkeys(defaults);
  };

  const handleHotkeyChange = (action: string, value: string) => {
    setHotkeys(prev => ({ ...prev, [action]: value }));
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-md mx-4 rounded-2xl overflow-hidden animate-in" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
        <div className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
          <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>{t('settings')}</h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg" style={{ color: 'var(--color-text-muted)' }}>✕</button>
        </div>
        <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto">
          <section>
            <h3 className="text-[11px] uppercase tracking-wider font-medium mb-3" style={{ color: 'var(--color-text-muted)' }}>{t('languageSection')}</h3>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <button key={l.id} type="button" onClick={() => updateSettings({ lang: l.id as LangPreset })}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] transition-all"
                  style={{ border: `1px solid ${settings.lang === l.id ? 'var(--color-accent)' : 'var(--color-surface-border)'}`, background: settings.lang === l.id ? 'color-mix(in srgb, var(--color-accent) 10%, transparent)' : 'transparent', color: settings.lang === l.id ? 'var(--color-accent)' : 'var(--color-text)' }}>
                  <span>{l.flag}</span><span>{l.label}</span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3 className="text-[11px] uppercase tracking-wider font-medium mb-3" style={{ color: 'var(--color-text-muted)' }}>{t('theme')}</h3>
            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((th) => (
                <button key={th.id} type="button" onClick={() => updateSettings({ theme: th.id })}
                  className="flex flex-col items-center gap-2 px-3 py-3 rounded-xl transition-all"
                  style={{ border: `2px solid ${settings.theme === th.id ? 'var(--color-accent)' : 'var(--color-surface-border)'}`, background: settings.theme === th.id ? 'color-mix(in srgb, var(--color-accent) 8%, transparent)' : 'transparent', color: settings.theme === th.id ? 'var(--color-accent)' : 'var(--color-text)' }}>
                  <div className="w-full h-8 rounded-lg overflow-hidden" style={{ background: th.bg, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div className="w-full h-full flex items-center justify-center text-xs opacity-70">{th.emoji}</div>
                  </div>
                  <span className="text-xs font-medium">{t(th.labelKey)}</span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3 className="text-[11px] uppercase tracking-wider font-medium mb-3" style={{ color: 'var(--color-text-muted)' }}>{t('accentColor')}</h3>
            <div className="flex flex-wrap gap-3">
              {ACCENTS.map((a) => (
                <button key={a.id} type="button" onClick={() => updateSettings({ accent: a.id })} title={a.id}
                  className="w-10 h-10 rounded-xl border-2 transition-all hover:scale-110"
                  style={{ 
                    background: a.gradient, 
                    borderColor: settings.accent === a.id ? 'white' : 'transparent', 
                    transform: settings.accent === a.id ? 'scale(1.1)' : undefined, 
                    boxShadow: settings.accent === a.id ? `0 0 20px ${a.color}40` : undefined 
                  }} />
              ))}
            </div>
          </section>
          <section>
            <h3 className="text-[11px] uppercase tracking-wider font-medium mb-3" style={{ color: 'var(--color-text-muted)' }}>{t('fontSize')}</h3>
            <div className="grid grid-cols-3 gap-2">
              {FONT_SIZES.map((fs) => (
                <button key={fs.id} type="button" onClick={() => updateSettings({ fontSize: fs.id })}
                  className="px-3 py-2 rounded-xl text-sm transition-all"
                  style={{ border: `1px solid ${settings.fontSize === fs.id ? 'var(--color-accent)' : 'var(--color-surface-border)'}`, background: settings.fontSize === fs.id ? 'color-mix(in srgb, var(--color-accent) 10%, transparent)' : 'transparent', color: settings.fontSize === fs.id ? 'var(--color-accent)' : 'var(--color-text)' }}>
                  {t(fs.labelKey)}
                </button>
              ))}
            </div>
          </section>
          <section>
            <label className="text-[11px] uppercase tracking-wider font-medium block mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('sidebarWidth')}: {settings.sidebarWidth}px</label>
            <input type="range" min={150} max={400} step={10} value={settings.sidebarWidth} onChange={(e) => updateSettings({ sidebarWidth: Number(e.target.value) })} className="w-full" style={{ accentColor: 'var(--color-accent)' }} />
          </section>
          <section>
            <label className="text-[11px] uppercase tracking-wider font-medium block mb-2" style={{ color: 'var(--color-text-muted)' }}>{t('previewWidth')}: {settings.previewWidth}px</label>
            <input type="range" min={200} max={500} step={10} value={settings.previewWidth} onChange={(e) => updateSettings({ previewWidth: Number(e.target.value) })} className="w-full" style={{ accentColor: 'var(--color-accent)' }} />
          </section>
          <section>
            <label className="flex items-center gap-3 cursor-pointer">
              <Toggle checked={settings.compactMode} onChange={(v) => updateSettings({ compactMode: v })} />
              <span className="text-sm" style={{ color: 'var(--color-text)' }}>{t('compactMode')}</span>
            </label>
          </section>
          <section>
            <label className="flex items-center gap-3 cursor-pointer">
              <Toggle checked={settings.autoIndexOnStart} onChange={(v) => updateSettings({ autoIndexOnStart: v })} />
              <span className="text-sm" style={{ color: 'var(--color-text)' }}>{t('autoIndexOnStart')}</span>
            </label>
          </section>
          <section>
            <label className="flex items-center gap-3 cursor-pointer">
              <Toggle checked={settings.showFileNameTranslation} onChange={(v) => updateSettings({ showFileNameTranslation: v })} />
              <span className="text-sm" style={{ color: 'var(--color-text)' }}>{t('fileNamesLang')}</span>
            </label>
          </section>
          
          {/* Hotkeys Section */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[11px] uppercase tracking-wider font-medium" style={{ color: 'var(--color-text-muted)' }}>{t('hotkeys')}</h3>
              <button type="button" onClick={handleResetHotkeys} className="text-[10px] px-2 py-1 rounded" style={{ color: 'var(--color-accent)', background: 'color-mix(in srgb, var(--color-accent) 10%, transparent)' }}>
                {t('resetToDefaults')}
              </button>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {getHotkeyEntries(hotkeys).map((entry) => (
                <div key={entry.action} className="flex items-center justify-between py-1">
                  <span className="text-[12px]" style={{ color: 'var(--color-text)' }}>{entry.label}</span>
                  {editingHotkey === entry.action ? (
                    <input
                      type="text"
                      value={entry.hotkey}
                      onChange={(e) => handleHotkeyChange(entry.action, e.target.value)}
                      onBlur={() => {
                        setEditingHotkey(null);
                        handleSaveHotkeys();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          setEditingHotkey(null);
                          handleSaveHotkeys();
                        }
                        if (e.key === 'Escape') {
                          setHotkeys(loadHotkeys());
                          setEditingHotkey(null);
                        }
                      }}
                      autoFocus
                      className="w-24 text-[11px] px-2 py-1 rounded text-right"
                      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-accent)', color: 'var(--color-text)' }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingHotkey(entry.action)}
                      className="text-[11px] px-2 py-1 rounded font-mono"
                      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)' }}
                    >
                      {formatHotkey(entry.hotkey)}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
        <div className="px-6 py-4 flex justify-end" style={{ borderTop: '1px solid var(--color-surface-border)' }}>
          <button type="button" onClick={onClose} className="btn-primary">{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

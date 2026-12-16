import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AppSettings, AccentPreset, ThemePreset, LangPreset } from '../types';
import { setLang } from '../i18n';

const STORAGE_KEY = 'sfm-settings';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accent: 'indigo',
  lang: 'ru',
  fontSize: 'md',
  sidebarWidth: 240,
  previewWidth: 300,
  compactMode: false,
  autoIndexOnStart: false,
  showFileNameTranslation: true,
};

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const THEME_VARS: Record<ThemePreset, Record<string, string>> = {
  dark: {
    '--color-surface': '#1a1d23', '--color-surface-light': '#22262e', '--color-surface-lighter': '#2a2f3a',
    '--color-surface-border': '#363c4a', '--color-text': '#f3f4f6', '--color-text-muted': '#9ca3af',
    '--color-header-bg': 'rgba(34, 38, 46, 0.85)',
  },
  midnight: {
    '--color-surface': '#0c0e14', '--color-surface-light': '#12151c', '--color-surface-lighter': '#1a1f2b',
    '--color-surface-border': '#2a3142', '--color-text': '#e8eaf0', '--color-text-muted': '#8b93a8',
    '--color-header-bg': 'rgba(12, 14, 20, 0.92)',
    '--color-danger': '#ef4444', '--color-danger-hover': '#f87171',
  },
  light: {
    '--color-surface': '#f4f5f7', '--color-surface-light': '#ffffff', '--color-surface-lighter': '#eef0f4',
    '--color-surface-border': '#d8dce5', '--color-text': '#1a1d23', '--color-text-muted': '#6b7280',
    '--color-header-bg': 'rgba(255, 255, 255, 0.92)',
    '--color-danger': '#ef4444', '--color-danger-hover': '#dc2626',
  },
};

const ACCENT_VARS: Record<AccentPreset, { accent: string; hover: string }> = {
  indigo: { accent: '#6366f1', hover: '#818cf8' },
  blue: { accent: '#3b82f6', hover: '#60a5fa' },
  emerald: { accent: '#10b981', hover: '#34d399' },
  rose: { accent: '#f43f5e', hover: '#fb7185' },
  amber: { accent: '#f59e0b', hover: '#fbbf24' },
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_SETTINGS };
}

function applySettingsToDom(settings: AppSettings): void {
  const root = document.documentElement;
  const theme = THEME_VARS[settings.theme];
  const accent = ACCENT_VARS[settings.accent];

  for (const [key, val] of Object.entries(theme)) {
    root.style.setProperty(key, val);
  }
  root.style.setProperty('--color-accent', accent.accent);
  root.style.setProperty('--color-accent-hover', accent.hover);
  root.style.setProperty('--sidebar-width', `${settings.sidebarWidth}px`);
  root.style.setProperty('--preview-width', `${settings.previewWidth}px`);

  root.classList.remove('font-sm', 'font-md', 'font-lg');
  root.classList.add(`font-${settings.fontSize}`);

  root.classList.toggle('compact-mode', settings.compactMode);
  root.classList.toggle('theme-light', settings.theme === 'light');

  setLang(settings.lang);
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  useEffect(() => {
    applySettingsToDom(settings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}

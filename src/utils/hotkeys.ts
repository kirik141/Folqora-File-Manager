// Hotkey configuration system

export interface HotkeyConfig {
  // File operations
  rename: string;
  delete: string;
  copy: string;
  cut: string;
  paste: string;
  selectAll: string;
  
  // Navigation
  goUp: string;
  goBack: string;
  goForward: string;
  refresh: string;
  
  // View
  togglePreview: string;
  toggleHidden: string;
  
  // Search
  search: string;
  searchByName: string;
  searchByContent: string;
  
  // AI
  aiAssistant: string;
  
  // Other
  properties: string;
  newFolder: string;
  newFile: string;
}

export const DEFAULT_HOTKEYS: HotkeyConfig = {
  // File operations
  rename: 'F2',
  delete: 'Delete',
  copy: 'Ctrl+C',
  cut: 'Ctrl+X',
  paste: 'Ctrl+V',
  selectAll: 'Ctrl+A',
  
  // Navigation
  goUp: 'Alt+Up',
  goBack: 'Alt+Left',
  goForward: 'Alt+Right',
  refresh: 'F5',
  
  // View
  togglePreview: 'Ctrl+P',
  toggleHidden: 'Ctrl+H',
  
  // Search
  search: 'Ctrl+F',
  searchByName: 'Ctrl+Shift+F',
  searchByContent: 'Ctrl+Shift+G',
  
  // AI
  aiAssistant: 'Ctrl+Shift+A',
  
  // Other
  properties: 'Alt+Enter',
  newFolder: 'Ctrl+Shift+N',
  newFile: 'Ctrl+N',
};

const STORAGE_KEY = 'sfm-hotkeys';

/**
 * Load hotkey configuration from localStorage
 */
export function loadHotkeys(): HotkeyConfig {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return { ...DEFAULT_HOTKEYS, ...JSON.parse(saved) };
    }
  } catch {}
  return { ...DEFAULT_HOTKEYS };
}

/**
 * Save hotkey configuration to localStorage
 */
export function saveHotkeys(hotkeys: HotkeyConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(hotkeys));
  } catch {}
}

/**
 * Reset hotkeys to defaults
 */
export function resetHotkeys(): HotkeyConfig {
  const defaults = { ...DEFAULT_HOTKEYS };
  saveHotkeys(defaults);
  return defaults;
}

/**
 * Format hotkey for display
 */
export function formatHotkey(hotkey: string): string {
  return hotkey
    .replace('Ctrl', navigator.platform.includes('Mac') ? '⌘' : 'Ctrl')
    .replace('Alt', navigator.platform.includes('Mac') ? '⌥' : 'Alt')
    .replace('Shift', navigator.platform.includes('Mac') ? '⇧' : 'Shift')
    .replace('Enter', '↵')
    .replace('Delete', 'Del')
    .replace('Backspace', '⌫')
    .replace(' ', ' + ');
}

/**
 * Check if a keyboard event matches a hotkey
 */
export function matchesHotkey(e: KeyboardEvent, hotkey: string): boolean {
  const parts = hotkey.split('+').map(p => p.trim().toLowerCase());
  const key = e.key.toLowerCase();
  
  const ctrlRequired = parts.includes('ctrl');
  const altRequired = parts.includes('alt');
  const shiftRequired = parts.includes('shift');
  const keyPart = parts.find(p => !['ctrl', 'alt', 'shift'].includes(p));
  
  // Check modifier keys
  if (ctrlRequired !== (e.ctrlKey || e.metaKey)) return false;
  if (altRequired !== e.altKey) return false;
  if (shiftRequired !== e.shiftKey) return false;
  
  // Check main key
  if (keyPart) {
    if (keyPart === 'f5' && key !== 'f5') return false;
    if (keyPart === 'f2' && key !== 'f2') return false;
    if (keyPart === 'delete' && key !== 'delete') return false;
    if (keyPart === 'enter' && key !== 'enter') return false;
    if (keyPart.length === 1 && key !== keyPart) return false;
  }
  
  return true;
}

/**
 * Get all hotkey entries as array
 */
export function getHotkeyEntries(hotkeys: HotkeyConfig): Array<{ action: string; label: string; hotkey: string }> {
  const labels: Record<keyof HotkeyConfig, string> = {
    rename: 'Переименовать',
    delete: 'Удалить',
    copy: 'Копировать',
    cut: 'Вырезать',
    paste: 'Вставить',
    selectAll: 'Выбрать все',
    goUp: 'Вверх',
    goBack: 'Назад',
    goForward: 'Вперёд',
    refresh: 'Обновить',
    togglePreview: 'Панель предпросмотра',
    toggleHidden: 'Скрытые файлы',
    search: 'Поиск',
    searchByName: 'Поиск по имени',
    searchByContent: 'Поиск по содержимому',
    aiAssistant: 'AI-помощник',
    properties: 'Свойства',
    newFolder: 'Новая папка',
    newFile: 'Новый файл',
  };
  
  return Object.entries(hotkeys).map(([action, hotkey]) => ({
    action,
    label: labels[action as keyof HotkeyConfig] || action,
    hotkey,
  }));
}

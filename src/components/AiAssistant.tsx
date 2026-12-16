import { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import * as api from '../api/client';
import { useTranslation } from '../i18n';
import { useSettings } from '../context/SettingsContext';
import type { FileEntry } from '../types';

interface Message {
  role: 'user' | 'ai';
  text: string;
  actions?: { label: string; type: string; params: Record<string, string>; executed?: boolean }[];
  model?: string;
  streaming?: boolean;
}

interface AiAssistantProps {
  currentPath: string;
  entries: FileEntry[];
  selectedPaths?: Set<string>;
  onNavigate: (path: string) => void;
  onRefresh: () => void;
}

export function AiAssistant({ currentPath, entries, selectedPaths, onNavigate, onRefresh }: AiAssistantProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [ollamaConnected, setOllamaConnected] = useState<boolean | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [ollamaUrl, setOllamaUrl] = useState('http://127.0.0.1:11434');
  const [ollamaModels, setOllamaModels] = useState<{ name: string; size: number; free?: boolean; licenseInfo?: any }[]>([]);
  const [ollamaModel, setOllamaModel] = useState('');
  const [licenseWarning, setLicenseWarning] = useState<string | null>(null);
  const [detectedModels, setDetectedModels] = useState<{ name: string; source: string; path?: string; size?: number; available?: boolean }[]>([]);
  const [recommendedModels, setRecommendedModels] = useState<{ name: string; license: string; free: boolean; size: string; description: string; installCommand: string }[]>([]);
  // AI mode: 'builtin' = встроенный, 'local' = локальная модель. The choice is
  // kept between launches.
  const [aiMode, setAiMode] = useState<'builtin' | 'local'>(() => {
    try { return localStorage.getItem('sfm-ai-mode') === 'local' ? 'local' : 'builtin'; } catch { return 'builtin'; }
  });
  const changeAiMode = (mode: 'builtin' | 'local') => {
    setAiMode(mode);
    try { localStorage.setItem('sfm-ai-mode', mode); } catch {}
  };
  const endRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startLeft: 0, startTop: 0 });
  const posRef = useRef<{ left: number; top: number } | null>(null);
  const skipClickRef = useRef(false);
  const streamedRef = useRef(false);
  // Tokens arrive many times per second; group them so the panel redraws less.
  const pendingRef = useRef('');
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPending = useCallback(() => {
    if (flushTimerRef.current) { clearTimeout(flushTimerRef.current); flushTimerRef.current = null; }
    const text = pendingRef.current;
    if (!text) return;
    pendingRef.current = '';
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === 'ai' && last.streaming) {
        return [...prev.slice(0, -1), { ...last, text: last.text + text }];
      }
      return [...prev, { role: 'ai', text, streaming: true }];
    });
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Check connection and detect models on mount
  useEffect(() => {
    api.ollamaCheck().then((r) => setOllamaConnected(r.ok)).catch(() => setOllamaConnected(false));
    api.ollamaConfig('get').then((cfg) => {
      if (cfg?.url) setOllamaUrl(cfg.url);
      if (cfg?.model) setOllamaModel(cfg.model);
    }).catch(() => {});
    // Load detected models
    api.ollamaDetectLocalModels().then((models) => {
      setDetectedModels(models);
      // Auto-select first available model if none selected
      if (models.length > 0 && !ollamaModel) {
        const available = models.find(m => m.available);
        if (available) setOllamaModel(available.name);
      }
    }).catch(() => {});
  }, []);

  // Listen for streaming responses
  useEffect(() => {
    const unsub = api.onAiChatStream((chunk) => {
      if (chunk.done) {
        flushPending();
        setStreaming(false);
        streamedRef.current = true;
        const parsedActions = chunk.actions && chunk.actions.length > 0
          ? chunk.actions.map((a) => ({ label: a.label, type: a.type, params: a.params, executed: false }))
          : undefined;
        setMessages((prev) => {
          const hasStreaming = prev.some((m) => m.streaming);
          if (hasStreaming) {
            return prev.map((m) => {
              if (!m.streaming) return m;
              const text = chunk.final && chunk.final.trim() ? chunk.final : m.text;
              return { ...m, text, streaming: false, actions: parsedActions ?? m.actions };
            });
          }
          if (chunk.final && chunk.final.trim()) {
            const last = prev[prev.length - 1];
            // The invoke result may have added the same reply already.
            if (last && last.role === 'ai' && last.text.trim() === chunk.final.trim()) {
              return prev.map((m, i) => i === prev.length - 1
                ? { ...m, actions: m.actions && m.actions.length > 0 ? m.actions : parsedActions }
                : m);
            }
            const next = [...prev, { role: 'ai' as const, text: chunk.final, actions: parsedActions }];
            return next.length > 50 ? next.slice(-50) : next;
          }
          return prev;
        });
        return;
      }
      pendingRef.current += chunk.text;
      if (!flushTimerRef.current) flushTimerRef.current = setTimeout(flushPending, 50);
    });
    return unsub;
  }, [flushPending]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      const btn = btnRef.current;
      const panel = panelRef.current;
      if (!btn || !panel) return;
      if (!btn.contains(e.target as Node) && !panel.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const handleDragStart = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, startLeft: rect.left, startTop: rect.top };
  }, []);

  useEffect(() => {
    const DRAG_THRESHOLD = 6;
    let dragging = false;
    const handleMove = (e: MouseEvent) => {
      if (!dragRef.current.active) return;
      const btn = btnRef.current;
      if (!btn) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (!dragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        dragging = true;
        document.body.style.userSelect = 'none';
      }
      let newLeft = dragRef.current.startLeft + dx;
      let newTop = dragRef.current.startTop + dy;
      newLeft = Math.max(0, Math.min(window.innerWidth - 56, newLeft));
      newTop = Math.max(0, Math.min(window.innerHeight - 56, newTop));
      btn.style.left = newLeft + 'px';
      btn.style.top = newTop + 'px';
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
      posRef.current = { left: newLeft, top: newTop };
    };
    const handleUp = () => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      if (dragging) skipClickRef.current = true;
      dragging = false;
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => { window.removeEventListener('mousemove', handleMove); window.removeEventListener('mouseup', handleUp); };
  }, []);

  // Execute an AI action with safety checks
  const executeAction = useCallback(async (action: { type: string; params: Record<string, string> }) => {
    try {
      switch (action.type) {
        case 'open_folder': {
          const path = action.params.path;
          if (path) {
            onNavigate(path);
            setMessages((prev) => [...prev, { role: 'ai', text: `${t('open')}: ${path.split(/[/\\]/).pop()}` }]);
          }
          break;
        }
        case 'open_file': {
          const path = action.params.path;
          if (path) await api.openFile(path);
          break;
        }
        case 'create_folder': {
          const name = action.params.name;
          if (name && currentPath) {
            // Confirm before creating
            const confirmed = window.confirm(
              settings.lang === 'en' ? `Create folder "${name}"?` :
              settings.lang === 'zh' ? `创建文件夹"${name}"？` :
              `Создать папку «${name}»?`
            );
            if (confirmed) {
              await api.createFolder(currentPath, name);
              onRefresh();
              setMessages((prev) => [...prev, { role: 'ai', text: `${t('done')}: ${name}` }]);
            }
          }
          break;
        }
        case 'move_to_folder': {
          const dest = action.params.destination;
          if (dest) {
            setMessages((prev) => [...prev, {
              role: 'ai',
              text: `${t('move')} → ${dest.split(/[/\\]/).pop()}`,
              actions: [{ label: `${t('open')} ${dest.split(/[/\\]/).pop()}`, type: 'open_folder', params: { path: dest } }],
            }]);
          }
          break;
        }
        case 'group_by_type': {
          setMessages((prev) => [...prev, {
            role: 'ai',
            text: `${t('contextCopy')}: ${t('selectAll')} → ${t('contextZip')}`,
          }]);
          break;
        }
        case 'search_files': {
          const query = action.params.query;
          if (!query) break;
          try {
            const found = await api.search(query, 'name', currentPath || undefined, undefined, false);
            const items = found.results.slice(0, 8);
            if (items.length === 0) {
              setMessages((prev) => [...prev, {
                role: 'ai',
                text: settings.lang === 'ru' ? `🔍 Ничего не найдено по запросу «${query}».` : `🔍 Nothing found for "${query}".`,
              }]);
              break;
            }
            const isDir = (r: { extension?: string }) => !r.extension;
            const lines = items.map((r) => `• ${isDir(r) ? '📁' : '📄'} ${r.name}`).join('\n');
            setMessages((prev) => [...prev, {
              role: 'ai',
              text: (settings.lang === 'ru' ? `🔍 Найдено (${found.results.length}):\n` : `🔍 Found (${found.results.length}):\n`) + lines,
              actions: items.map((r) => ({
                label: `${isDir(r) ? '📁' : '📄'} ${r.name}`,
                type: isDir(r) ? 'open_folder' : 'open_file',
                params: { path: r.path },
              })),
            }]);
          } catch (err) {
            setMessages((prev) => [...prev, { role: 'ai', text: `${t('errorTitle')}: ${err}` }]);
          }
          break;
        }
        case 'move_file': {
          const source = action.params.path;
          const dest = action.params.destination;
          if (source && dest) {
            const sourceName = source.split(/[/\\]/).pop();
            const destName = dest.split(/[/\\]/).pop();
            const confirmed = window.confirm(
              settings.lang === 'en' ? `Move "${sourceName}" to "${destName}"?` :
              settings.lang === 'zh' ? `将"${sourceName}"移动到"${destName}"？` :
              `Переместить «${sourceName}» в «${destName}»?`
            );
            if (confirmed) {
              await api.undoableMove([source], dest);
              onRefresh();
              setMessages((prev) => [...prev, { role: 'ai', text: `${t('done')}: ${sourceName} → ${destName}` }]);
            }
          }
          break;
        }
        case 'copy_file': {
          const source = action.params.path;
          const dest = action.params.destination;
          if (source && dest) {
            const sourceName = source.split(/[/\\]/).pop();
            const destName = dest.split(/[/\\]/).pop();
            const confirmed = window.confirm(
              settings.lang === 'en' ? `Copy "${sourceName}" to "${destName}"?` :
              settings.lang === 'zh' ? `将"${sourceName}"复制到"${destName}"？` :
              `Скопировать «${sourceName}» в «${destName}»?`
            );
            if (confirmed) {
              await api.copyFiles([source], dest);
              onRefresh();
              setMessages((prev) => [...prev, { role: 'ai', text: `${t('done')}: ${sourceName} → ${destName}` }]);
            }
          }
          break;
        }
        case 'delete_file': {
          const filePath = action.params.path;
          if (filePath) {
            const fileName = filePath.split(/[/\\]/).pop();
            const confirmed = window.confirm(
              settings.lang === 'en' ? `Delete "${fileName}"? This can be undone with Ctrl+Z.` :
              settings.lang === 'zh' ? `删除"${fileName}"？可以通过Ctrl+Z撤销。` :
              `Удалить «${fileName}»? Это можно отменить через Ctrl+Z.`
            );
            if (confirmed) {
              await api.undoableDelete([filePath]);
              onRefresh();
              setMessages((prev) => [...prev, { role: 'ai', text: `${t('done')}: ${fileName} ${settings.lang === 'en' ? 'deleted' : settings.lang === 'zh' ? '已删除' : 'удалён'}` }]);
            }
          }
          break;
        }
        case 'batch_rename': {
          const paths = action.params.paths?.split(',').filter(Boolean) || [];
          const pattern = action.params.pattern;
          if (paths.length > 0 && pattern) {
            const confirmed = window.confirm(
              settings.lang === 'en' ? `Rename ${paths.length} files with pattern "${pattern}"?` :
              settings.lang === 'zh' ? `使用模式"${pattern}"重命名${paths.length}个文件？` :
              `Переименовать ${paths.length} файлов по шаблону «${pattern}»?`
            );
            if (confirmed) {
              const suggestions = await api.suggestBatchRename(paths, false, `template:custom:${encodeURIComponent(pattern)}`);
              if (suggestions.length > 0) {
                await api.applyBatchRename(suggestions);
                onRefresh();
                setMessages((prev) => [...prev, { role: 'ai', text: `${t('done')}: ${suggestions.length} ${settings.lang === 'en' ? 'files renamed' : settings.lang === 'zh' ? '个文件已重命名' : 'файлов переименовано'}` }]);
              }
            }
          }
          break;
        }
        case 'smart_rename': {
          const filePath = action.params.path;
          if (filePath) {
            const fileName = filePath.split(/[/\\]/).pop();
            setMessages((prev) => [...prev, { role: 'ai', text: `${settings.lang === 'en' ? 'Analyzing' : settings.lang === 'zh' ? '分析中' : 'Анализируем'} "${fileName}"...` }]);
            try {
              const suggestion = await api.suggestRename(filePath, 'smart');
              if (suggestion && suggestion.newName !== suggestion.oldName) {
                const confirmed = window.confirm(
                  settings.lang === 'en' ? `Rename "${fileName}" to "${suggestion.newName}"?` :
                  settings.lang === 'zh' ? `将"${fileName}"重命名为"${suggestion.newName}"？` :
                  `Переименовать «${fileName}» в «${suggestion.newName}»?`
                );
                if (confirmed) {
                  await api.undoableRename(suggestion.oldPath, suggestion.newPath);
                  onRefresh();
                  setMessages((prev) => [...prev, { role: 'ai', text: `${t('done')}: ${fileName} → ${suggestion.newName}` }]);
                }
              } else {
                setMessages((prev) => [...prev, { role: 'ai', text: `${settings.lang === 'en' ? 'Current name looks good' : settings.lang === 'zh' ? '当前名称看起来不错' : 'Текущее имя выглядит хорошо'}` }]);
              }
            } catch (err) {
              setMessages((prev) => [...prev, { role: 'ai', text: `${t('errorTitle')}: ${err}` }]);
            }
          }
          break;
        }
      }
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'ai', text: `${t('errorTitle')}: ${err}` }]);
    }
  }, [currentPath, onNavigate, onRefresh, t, settings.lang]);

  const handleSend = async () => {
    if (!input.trim() || streaming) return;
    const userMsg: Message = { role: 'user', text: input };
    setMessages((prev) => {
      const next = [...prev, userMsg];
      return next.length > 50 ? next.slice(-50) : next;
    });
    const userQuery = input;
    setInput('');
    setThinking(true);
    setStreaming(true);
    streamedRef.current = false;

    try {
      await api.aiSetMode(aiMode);
      // Always send the whole folder so counts and statistics stay correct;
      // the selected paths travel as a separate hint.
      const result = await api.aiChat(userQuery, entries, {
        lang: settings.lang,
        currentPath,
        selectedPaths: selectedPaths ? Array.from(selectedPaths) : [],
      });

      const parsed = typeof result === 'string'
        ? { text: result, actions: [] as { label: string; type: string; params: Record<string, string> }[] }
        : result && typeof result === 'object'
          ? { text: result.text || '', actions: result.actions || [] }
          : null;

      const actions: Message['actions'] = parsed && parsed.actions.length > 0
        ? parsed.actions.map((a) => ({ label: a.label, type: a.type, params: a.params, executed: false }))
        : undefined;

      // The streamed answer and the returned answer are the same reply. The
      // stream event and the invoke result can arrive in either order, so the
      // last AI bubble is updated instead of adding a second one.
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        const sameReply = last && last.role === 'ai' && !last.streaming && parsed &&
          parsed.text.trim().length > 0 &&
          (streamedRef.current || last.text.trim() === parsed.text.trim());
        if (sameReply) {
          return prev.map((m, i) => i === prev.length - 1
            ? { ...m, text: parsed.text || m.text, actions: m.actions && m.actions.length > 0 ? m.actions : actions }
            : m);
        }
        const text = parsed && parsed.text ? parsed.text : t('errorTitle');
        const next = [...prev, { role: 'ai' as const, text, actions }];
        return next.length > 50 ? next.slice(-50) : next;
      });
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'ai', text: `${t('errorTitle')}: ${err}` }]);
    }

    setStreaming(false);
    setThinking(false);
  };

  const handleCancel = () => {
    api.aiCancel().catch(() => {});
    flushPending();
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
    setStreaming(false);
    setThinking(false);
  };

  const handleSaveSettings = async () => {
    await api.ollamaConfig('set', { url: ollamaUrl, model: ollamaModel });
    const check = await api.ollamaCheck();
    setOllamaConnected(check.ok);
    if (check.ok) {
      const models = await api.ollamaModels();
      setOllamaModels(models);
    }
    setShowSettings(false);
  };

  const handleTestConnection = async () => {
    await api.ollamaConfig('set', { url: ollamaUrl });
    const check = await api.ollamaCheck();
    setOllamaConnected(check.ok);
    if (check.ok) {
      const models = await api.ollamaModels();
      setOllamaModels(models);
    }
  };

  const loadDetectedModels = async () => {
    try {
      const detected = await api.ollamaDetectLocalModels();
      setDetectedModels(detected);
      // Also populate ollamaModels for the select dropdown
      if (detected.length > 0) {
        const modelList = detected.map(m => ({
          name: m.name,
          size: m.size || 0,
          free: true,
          licenseInfo: null,
        }));
        setOllamaModels(modelList);
      }
      const recommended = await api.ollamaRecommendedModels();
      setRecommendedModels(recommended);
    } catch {}
  };

  const quickActions = [
    { label: t('aiStats'), cmd: settings.lang === 'en' ? 'how many files' : settings.lang === 'zh' ? '多少文件' : 'сколько файлов' },
    { label: t('aiReport'), cmd: settings.lang === 'en' ? 'folder stats' : settings.lang === 'zh' ? '文件夹统计' : 'отчёт по папке' },
    { label: t('aiLarge'), cmd: settings.lang === 'en' ? 'large files' : settings.lang === 'zh' ? '大文件' : 'большие файлы' },
    { label: t('aiDuplicates'), cmd: settings.lang === 'en' ? 'duplicates' : settings.lang === 'zh' ? '重复文件' : 'дубликаты' },
    { label: t('aiExtensions'), cmd: settings.lang === 'en' ? 'file types' : settings.lang === 'zh' ? '文件类型' : 'типы файлов' },
    { label: t('aiHelp'), cmd: settings.lang === 'en' ? 'help' : settings.lang === 'zh' ? '帮助' : 'помощь' },
  ];

  return (
    <>
      <button type="button" ref={btnRef} onClick={() => {
          if (skipClickRef.current) { skipClickRef.current = false; return; }
          setOpen(!open);
        }} onMouseDown={handleDragStart}
        className="fixed z-40 w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shadow-2xl select-none"
        style={{ 
          bottom: 20, right: 20, 
          background: 'linear-gradient(135deg, var(--color-accent), color-mix(in srgb, var(--color-accent) 70%, #a29bfe))', 
          color: 'white', 
          boxShadow: '0 8px 32px var(--color-accent-glow), 0 2px 8px rgba(0,0,0,0.3)',
          cursor: 'grab',
          transition: 'box-shadow 0.2s ease, filter 0.2s ease',
        }}>
        {open ? '✕' : '🤖'}
      </button>

      {open && (
        <div ref={panelRef}
          className="fixed z-40 w-[380px] max-h-[520px] flex flex-col rounded-2xl overflow-hidden"
          style={{ bottom: 84, right: 20, background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.05)', animation: 'animateIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }}>
          <div className="px-4 py-3 flex items-center gap-2" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
            <span className="text-lg">🤖</span>
            <span className="text-sm font-semibold flex-1" style={{ color: 'var(--color-text)' }}>{t('aiAssistant')}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full" style={{
              background: ollamaConnected === true ? 'color-mix(in srgb, #10b981 15%, transparent)' : ollamaConnected === false ? 'color-mix(in srgb, #ef4444 15%, transparent)' : 'var(--color-surface-lighter)',
              color: ollamaConnected === true ? '#10b981' : ollamaConnected === false ? '#ef4444' : 'var(--color-text-muted)',
            }}>
              {ollamaConnected === true ? 'Ollama ✓' : ollamaConnected === false ? 'Ollama ✗' : '...'}
            </span>
            <button type="button" onClick={() => { setShowSettings(!showSettings); if (!showSettings) { if (ollamaConnected) { api.ollamaModels().then(setOllamaModels).catch(() => {}); } loadDetectedModels(); } }}
              className="p-1 rounded-lg text-xs" style={{ color: 'var(--color-text-muted)' }}>⚙</button>
          </div>

          {/* AI Mode Selector */}
          <div className="px-4 py-2 flex gap-1" style={{ borderBottom: '1px solid var(--color-surface-border)', background: 'var(--color-surface)' }}>
            <button type="button" onClick={() => changeAiMode('builtin')}
              className="flex-1 px-2 py-1.5 rounded-lg text-[11px] transition-all"
              style={{
                background: aiMode === 'builtin' ? 'var(--color-accent)' : 'transparent',
                color: aiMode === 'builtin' ? 'white' : 'var(--color-text-muted)',
                border: '1px solid ' + (aiMode === 'builtin' ? 'var(--color-accent)' : 'var(--color-surface-border)')
              }}>
              🧠 {settings.lang === 'en' ? 'Built-in' : settings.lang === 'zh' ? '内置' : 'Встроенный'}
            </button>
            <button type="button" onClick={() => changeAiMode('local')}
              className="flex-1 px-2 py-1.5 rounded-lg text-[11px] transition-all"
              style={{
                background: aiMode === 'local' ? 'var(--color-accent)' : 'transparent',
                color: aiMode === 'local' ? 'white' : 'var(--color-text-muted)',
                border: '1px solid ' + (aiMode === 'local' ? 'var(--color-accent)' : 'var(--color-surface-border)')
              }}>
              🦙 {settings.lang === 'en' ? 'Local Model' : settings.lang === 'zh' ? '本地模型' : 'Локальная модель'}
            </button>
          </div>

          {/* Settings panel */}
          {showSettings && (
            <div className="px-4 py-3 space-y-3" style={{ borderBottom: '1px solid var(--color-surface-border)', background: 'var(--color-surface)' }}>
              <div>
                <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Ollama URL:</label>
                <div className="flex gap-2">
                  <input type="text" value={ollamaUrl} onChange={(e) => setOllamaUrl(e.target.value)}
                    className="flex-1 rounded-lg px-2 py-1 text-[12px] focus:outline-none"
                    style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
                  <button type="button" onClick={handleTestConnection} className="px-2 py-1 rounded-lg text-[11px]"
                    style={{ background: 'var(--color-accent)', color: 'white' }}>Test</button>
                </div>
              </div>
              {ollamaModels.length > 0 && (
                <div>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Model:</label>
                  <select value={ollamaModel} onChange={(e) => {
                    const selected = e.target.value;
                    setOllamaModel(selected);
                    // Check license
                    const model = ollamaModels.find((m) => m.name === selected);
                    if (model && model.free === false && !model.licenseInfo) {
                      setLicenseWarning(settings.lang === 'en'
                        ? `⚠️ Model "${selected}" is not in the free models list. License not verified.`
                        : settings.lang === 'zh'
                        ? `⚠️ 模型"${selected}"不在免费模型列表中。许可证未验证。`
                        : `⚠️ Модель «${selected}» не в списке свободных моделей. Лицензия не проверена.`);
                    } else {
                      setLicenseWarning(null);
                    }
                  }}
                    className="w-full rounded-lg px-2 py-1 text-[12px] focus:outline-none"
                    style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }}>
                    {ollamaModels.map((m) => (
                      <option key={m.name} value={m.name}>
                        {m.name} {m.free ? '✓' : m.licenseInfo ? '' : '?'}
                      </option>
                    ))}
                  </select>
                  {licenseWarning && (
                    <p className="text-[10px] mt-1 px-1" style={{ color: '#f59e0b' }}>{licenseWarning}</p>
                  )}
                  <p className="text-[10px] mt-1 px-1" style={{ color: 'var(--color-text-muted)', opacity: 0.6 }}>
                    {settings.lang === 'en' ? '✓ = Free license verified' :
                     settings.lang === 'zh' ? '✓ = 已验证免费许可证' :
                     '✓ = Свободная лицензия подтверждена'}
                  </p>
                </div>
              )}
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setShowSettings(false)} className="px-3 py-1 rounded-lg text-[12px]"
                  style={{ background: 'var(--color-surface-lighter)', color: 'var(--color-text-muted)' }}>{t('cancel')}</button>
                <button type="button" onClick={handleSaveSettings} className="px-3 py-1 rounded-lg text-[12px]"
                  style={{ background: 'var(--color-accent)', color: 'white' }}>{t('done')}</button>
              </div>

              {/* Detected models */}
              {detectedModels.length > 0 && (
                <div>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                    {settings.lang === 'en' ? 'Detected local models:' : settings.lang === 'zh' ? '检测到的本地模型：' : 'Обнаруженные локальные модели:'}
                  </label>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {detectedModels.map((m, i) => (
                      <button key={i} type="button"
                        onClick={() => {
                          setOllamaModel(m.name);
                          setOllamaUrl(m.source === 'lmstudio' ? 'http://127.0.0.1:1234' : ollamaUrl);
                        }}
                        className="w-full flex items-center gap-2 text-[10px] p-1.5 rounded transition-all text-left"
                        style={{
                          background: ollamaModel === m.name ? 'color-mix(in srgb, var(--color-accent) 15%, transparent)' : 'var(--color-surface-light)',
                          border: ollamaModel === m.name ? '1px solid var(--color-accent)' : '1px solid transparent',
                        }}>
                        <span style={{ color: m.source === 'ollama' ? '#10b981' : '#3b82f6' }}>{m.source === 'ollama' ? '🦙' : '🖥️'}</span>
                        <span className="flex-1 truncate" style={{ color: 'var(--color-text)' }}>{m.name}</span>
                        <span style={{ color: 'var(--color-text-muted)', fontSize: '9px' }}>{m.source}</span>
                        {ollamaModel === m.name && <span style={{ color: 'var(--color-accent)' }}>✓</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommended models */}
              {recommendedModels.length > 0 && (
                <div>
                  <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>
                    {settings.lang === 'en' ? 'Recommended free models:' : settings.lang === 'zh' ? '推荐的免费模型：' : 'Рекомендуемые бесплатные модели:'}
                  </label>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {recommendedModels.map((m, i) => (
                      <div key={i} className="flex items-center gap-2 text-[10px] p-1 rounded" style={{ background: 'var(--color-surface-light)' }}>
                        <span style={{ color: '#10b981' }}>✓</span>
                        <div className="flex-1 min-w-0">
                          <div className="truncate" style={{ color: 'var(--color-text)' }}>{m.name} ({m.size})</div>
                          <div className="truncate" style={{ color: 'var(--color-text-muted)', opacity: 0.6 }}>{m.description}</div>
                        </div>
                        <span className="text-[8px] px-1 rounded" style={{ background: 'color-mix(in srgb, #10b981 15%, transparent)', color: '#10b981' }}>{m.license}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Setup guide */}
              <div className="rounded-lg p-3 text-[11px] leading-relaxed space-y-2" style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)' }}>
                <div className="font-semibold text-[12px]" style={{ color: 'var(--color-text)' }}>
                  {settings.lang === 'en' ? 'How to set up Ollama:' : settings.lang === 'zh' ? '如何设置 Ollama：' : 'Как настроить Ollama:'}
                </div>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    {settings.lang === 'en'
                      ? <>Install Ollama from <span style={{ color: 'var(--color-accent)' }}>ollama.com</span></>
                      : settings.lang === 'zh'
                      ? <>从 <span style={{ color: 'var(--color-accent)' }}>ollama.com</span> 安装 Ollama</>
                      : <>Установите Ollama с <span style={{ color: 'var(--color-accent)' }}>ollama.com</span></>}
                  </li>
                  <li>
                    {settings.lang === 'en'
                      ? 'Download a model (open terminal):'
                      : settings.lang === 'zh'
                      ? '下载模型（打开终端）：'
                      : 'Скачайте модель (откройте терминал):'}
                    <code className="block mt-1 px-2 py-1 rounded text-[10px]" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }}>
                      ollama pull qwen2.5:1.5b
                    </code>
                    <span className="text-[10px]" style={{ opacity: 0.6 }}>
                      {settings.lang === 'en'
                        ? '(small and fast, ~400 MB)'
                        : settings.lang === 'zh'
                        ? '（小巧快速，约 400 MB）'
                        : '(маленькая и быстрая, ~400 МБ)'}
                    </span>
                  </li>
                  <li>
                    {settings.lang === 'en'
                      ? <>For better results use: <code className="px-1 rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }}>ollama pull qwen2.5:3b</code> (~2 GB)</>
                      : settings.lang === 'zh'
                      ? <>更好的效果：<code className="px-1 rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }}>ollama pull qwen2.5:3b</code>（~2 GB）</>
                      : <>Для лучшего результата: <code className="px-1 rounded" style={{ background: 'var(--color-surface)', color: 'var(--color-accent)' }}>ollama pull qwen2.5:3b</code> (~2 ГБ)</>}
                  </li>
                  <li>
                    {settings.lang === 'en'
                      ? 'Ollama runs automatically after install — no need to start it manually'
                      : settings.lang === 'zh'
                      ? '安装后 Ollama 自动运行，无需手动启动'
                      : 'После установки Ollama запускается автоматически — вручную запускать не нужно'}
                  </li>
                  <li>
                    {settings.lang === 'en'
                      ? 'Press "Test" above and select your model'
                      : settings.lang === 'zh'
                      ? '点击上面的"测试"并选择模型'
                      : 'Нажмите «Тест» выше и выберите модель'}
                  </li>
                </ol>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0" style={{ maxHeight: 360 }}>
            {messages.length === 0 && (
              <div className="text-center py-4">
                <div className="text-3xl mb-2">👋</div>
                <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{t('aiWelcome')}</p>
                <div className="flex flex-wrap gap-1.5 mt-3 justify-center">
                  {quickActions.map((a) => (
                    <button key={a.cmd} type="button" onClick={() => setInput(a.cmd)}
                      className="text-xs px-2.5 py-1.5 rounded-lg transition-all"
                      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)' }}>{a.label}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className="max-w-[85%] rounded-xl px-3 py-2 text-[13px]"
                  style={{ background: msg.role === 'user' ? 'var(--color-accent)' : 'var(--color-surface)', color: msg.role === 'user' ? 'white' : 'var(--color-text)', border: msg.role === 'user' ? 'none' : '1px solid var(--color-surface-border)', lineHeight: '1.5' }}>
                  {msg.role === 'ai' ? (
                    <div className="ai-markdown"><ReactMarkdown>{msg.text}</ReactMarkdown></div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  )}
                  {msg.streaming && <span className="animate-pulse">▎</span>}
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {msg.actions.map((a, j) => (
                        <button key={j} type="button"
                          onClick={() => { if (!a.executed) { executeAction(a); setMessages((prev) => prev.map((m, idx) => idx === i ? { ...m, actions: m.actions?.map((act, aj) => aj === j ? { ...act, executed: true } : act) } : m)); } }}
                          className="text-xs px-2 py-1 rounded-md transition-all hover:opacity-80"
                          style={{ background: a.executed ? 'var(--color-surface-lighter)' : 'var(--color-accent)', color: a.executed ? 'var(--color-text-muted)' : 'white', cursor: a.executed ? 'default' : 'pointer' }}>
                          {a.executed ? '✓' : a.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {thinking && !streaming && <div className="flex justify-start"><div className="rounded-xl px-3 py-2 text-[13px] animate-pulse" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text-muted)' }}>{t('aiThinking')}</div></div>}
            <div ref={endRef} />
          </div>
          <div className="px-3 py-2.5 flex gap-2" style={{ borderTop: '1px solid var(--color-surface-border)' }}>
            <input type="text" value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }}
              placeholder={t('aiPlaceholder')}
              disabled={streaming}
              className="flex-1 rounded-lg px-3 py-2 text-[13px] focus:outline-none"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)', opacity: streaming ? 0.6 : 1 }} />
            {streaming ? (
              <button type="button" onClick={handleCancel} className="px-3 py-2 rounded-lg text-sm"
                style={{ background: '#ef4444', color: 'white' }}>⏹</button>
            ) : (
              <button type="button" onClick={handleSend} className="px-3 py-2 rounded-lg text-sm"
                style={{ background: 'var(--color-accent)', color: 'white' }}>➤</button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

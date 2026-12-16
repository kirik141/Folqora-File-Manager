import { useEffect, useState } from 'react';
import { useTranslation } from '../i18n';
import { useSettings } from '../context/SettingsContext';
import { Tooltip } from './Tooltip';

interface HelpItem {
  icon: string;
  name: string;
  text: string;
}

interface HelpSection {
  title: string;
  items: HelpItem[];
}

const RU: HelpSection[] = [
  {
    title: 'Шапка окна',
    items: [
      { icon: '▦ ▧', name: 'Вид таблица / карточки', text: 'Переключает показ файлов: список с колонками или плитка карточек.' },
      { icon: '🗂️', name: 'Пространства', text: 'Именованные наборы папок с заметкой. Клик по папке открывает её. Полезно, когда один проект лежит в разных местах.' },
      { icon: '📜', name: 'Лента активности', text: 'История операций: переименование, перемещение, удаление, раскладка по папкам. У записи есть кнопка «Отменить».' },
      { icon: '🗑️', name: 'Корзина', text: 'Файлы, удалённые приложением. Можно вернуть на место или удалить навсегда. Показывает, сколько места освободится.' },
      { icon: '📊', name: 'Статистика', text: 'Разбор текущей папки: число файлов, размер, типы файлов.' },
      { icon: '🧩', name: 'Правила', text: 'Автоматика: новый файл в папке подходит под условие — приложение переносит или копирует его в нужную папку. Работает, пока окно открыто.' },
      { icon: '❓', name: 'Справка', text: 'Это окно. Здесь описаны все кнопки и функции.' },
      { icon: '⚙️', name: 'Настройки', text: 'Язык, тема, цвет акцента, размер шрифта, компактный режим, ширина панелей.' },
    ],
  },
  {
    title: 'Панель инструментов',
    items: [
      { icon: '⬆️', name: 'Наверх', text: 'Открывает папку уровнем выше. Клавиша Backspace.' },
      { icon: '🔄', name: 'Обновить', text: 'Перечитывает текущую папку. Клавиша F5.' },
      { icon: '📂', name: 'Открыть папку', text: 'Выбор папки как корневой для поиска и индекса.' },
      { icon: '📁', name: 'Новая папка', text: 'Создаёт папку в текущем месте.' },
      { icon: 'Новый файл', name: 'Новый файл', text: 'Создаёт пустой файл. Можно выбрать тип: текст, JSON, скрипт и другие.' },
      { icon: '📋', name: 'Копировать', text: 'Кладёт выделенное в буфер приложения. Ctrl+C, вставка — Ctrl+V.' },
      { icon: '✂️', name: 'Переместить', text: 'Кладёт выделенное в буфер для переноса. Ctrl+X.' },
      { icon: '🗑️', name: 'Удалить', text: 'Переносит выделенное в корзину с возможностью вернуть. Клавиша Delete.' },
      { icon: '📦', name: 'Архив', text: 'Сжимает выделенное в ZIP-архив.' },
      { icon: '⚖️', name: 'Сравнение папок', text: 'Показывает, что есть только слева, только справа и что отличается. Сравнение по размеру, дате или хешу.' },
      { icon: '🧬', name: 'Дубликаты', text: 'Ищет файлы с одинаковым содержимым по хешу и показывает, сколько места можно освободить.' },
      { icon: '🔍', name: 'Индексировать', text: 'Строит базу для поиска по содержимому. Нужна для поиска по тексту и описанию.' },
      { icon: '📌', name: 'Вставить', text: 'Появляется, когда в буфере есть файлы. Копирует или переносит их в текущую папку.' },
      { icon: '🖼️', name: 'Имя по содержанию', text: 'Кнопка 🖼️ в панели инструментов. Смотрит на фото или кадр видео и даёт имя по тому, что там видно. Можно выбрать папку целиком — приложение найдёт в ней фото и видео. Для этого нужен локальный ИИ: скачайте Ollama с ollama.com и в командной строке выполните: ollama pull moondream (около 1,7 ГБ). Без модели имя берётся из текста на фото или по дате.' },
      { icon: '🌐', name: 'Перевод имён', text: 'Переименовывает файлы на язык приложения. Пример: spiderfoot станет «паучья_лапа». Если имя уже на этом языке, оно не меняется. Для перевода нужна ИИ-модель: установите Ollama и выполните: ollama pull qwen2.5:1.5b.' },
    ],
  },
  {
    title: 'Файлы и просмотр',
    items: [
      { icon: '🖱️', name: 'Двойной клик', text: 'Открывает папку или запускает файл программой по умолчанию.' },
      { icon: '🖱️', name: 'Правая кнопка', text: 'Меню: открыть, открыть программой, переименовать, копировать, переместить, вставить, удалить, архив, свойства, теги.' },
      { icon: '␣', name: 'Пробел', text: 'Быстрый просмотр выделенного файла. Пробел или Escape закрывают окно.' },
      { icon: 'F2', name: 'Переименовать', text: 'Правит имя прямо в списке.' },
      { icon: '🏷️', name: 'Теги и цвет', text: 'Метки и цвет для файлов и папок. Хранятся в приложении, сами файлы не меняются. Метку видно в списке и в карточках.' },
      { icon: 'Ctrl+A', name: 'Выделить всё', text: 'Выделяет все файлы в текущем виде.' },
      { icon: 'Esc', name: 'Снять выбор', text: 'Закрывает окно или снимает выделение.' },
    ],
  },
  {
    title: 'Поиск',
    items: [
      { icon: '🔎', name: 'По имени', text: 'Ищет по названию файла. Работает без индекса.' },
      { icon: '📄', name: 'По содержимому', text: 'Ищет текст внутри файлов. Нужен индекс.' },
      { icon: '💡', name: 'По описанию', text: 'Ищет по смыслу запроса, а не по точному слову.' },
      { icon: '🌍', name: 'По всему устройству', text: 'Ищет на всех дисках, а не только в текущей папке. Может быть медленным.' },
    ],
  },
  {
    title: 'Где хранятся данные',
    items: [
      { icon: '💾', name: 'Корзина', text: 'В папке данных приложения, файл sfm-trash-index.json. Копии старше 30 дней удаляются при запуске.' },
      { icon: '🏷️', name: 'Теги и цвет', text: 'Файл sfm-file-meta.json в папке данных приложения.' },
      { icon: '🗂️', name: 'Пространства', text: 'Файл sfm-workspaces.json в папке данных приложения.' },
      { icon: '📜', name: 'Лента активности', text: 'Файл operation-history.json. Хранит последние операции для отмены.' },
    ],
  },
];

const EN: HelpSection[] = [
  {
    title: 'Window header',
    items: [
      { icon: '▦ ▧', name: 'Table / cards view', text: 'Switches the file list between a table with columns and a grid of cards.' },
      { icon: '🗂️', name: 'Workspaces', text: 'Named sets of folders with a note. Click a folder to open it. Useful when one project lives in several places.' },
      { icon: '📜', name: 'Activity', text: 'History of operations: rename, move, delete, sorting. Each entry has a Revert button.' },
      { icon: '🗑️', name: 'Trash', text: 'Files deleted by the app. Restore them or delete them forever. Shows how much space you can free.' },
      { icon: '📊', name: 'Statistics', text: 'Breakdown of the current folder: file count, size, file types.' },
      { icon: '🧩', name: 'Rules', text: 'Automation: when a new file in a folder fits a condition, the app moves or copies it to the right folder. Works while the window is open.' },
      { icon: '❓', name: 'Help', text: 'This window. It describes every button and feature.' },
      { icon: '⚙️', name: 'Settings', text: 'Language, theme, accent colour, font size, compact mode, panel widths.' },
    ],
  },
  {
    title: 'Toolbar',
    items: [
      { icon: '⬆️', name: 'Up', text: 'Opens the parent folder. Key: Backspace.' },
      { icon: '🔄', name: 'Refresh', text: 'Reads the current folder again. Key: F5.' },
      { icon: '📂', name: 'Open folder', text: 'Picks a root folder for search and indexing.' },
      { icon: '📁', name: 'New folder', text: 'Creates a folder in the current place.' },
      { icon: 'New file', name: 'New file', text: 'Creates an empty file. Pick a type: text, JSON, script and more.' },
      { icon: '📋', name: 'Copy', text: 'Puts the selection in the app clipboard. Ctrl+C, paste with Ctrl+V.' },
      { icon: '✂️', name: 'Move', text: 'Puts the selection in the clipboard to move it. Ctrl+X.' },
      { icon: '🗑️', name: 'Delete', text: 'Moves the selection to the trash, so it can come back. Key: Delete.' },
      { icon: '📦', name: 'Archive', text: 'Packs the selection into a ZIP archive.' },
      { icon: '⚖️', name: 'Compare folders', text: 'Shows what is only on the left, only on the right, and what differs. Compares by size, date or hash.' },
      { icon: '🧬', name: 'Duplicates', text: 'Finds files with the same content by hash and shows how much space you can free.' },
      { icon: '🔍', name: 'Index', text: 'Builds the database for content search. Needed for search by text and meaning.' },
      { icon: '📌', name: 'Paste', text: 'Appears when the clipboard holds files. Copies or moves them into the current folder.' },
      { icon: '🖼️', name: 'Name by content', text: 'The 🖼️ button in the toolbar. It looks at a photo or a video frame and gives a name from what it shows. You can pick a whole folder for photos and videos. Needs a local AI model: install Ollama from ollama.com and run: ollama pull moondream (about 1.7 GB). Without a model the name comes from text on the photo or from the date.' },
      { icon: '🌐', name: 'Translate names', text: 'Renames files into the app language. Example: spiderfoot becomes «паучья_лапа». A name already in that language stays the same. Needs an AI model: install Ollama and run: ollama pull qwen2.5:1.5b.' },
    ],
  },
  {
    title: 'Files and preview',
    items: [
      { icon: '🖱️', name: 'Double click', text: 'Opens a folder or starts a file with the default program.' },
      { icon: '🖱️', name: 'Right click', text: 'Menu: open, open with, rename, copy, move, paste, delete, archive, properties, tags.' },
      { icon: '␣', name: 'Space', text: 'Quick look at the selected file. Space or Escape closes it.' },
      { icon: 'F2', name: 'Rename', text: 'Edits the name right in the list.' },
      { icon: '🏷️', name: 'Tags and colour', text: 'Labels and a colour for files and folders. Kept in the app, the files do not change. Shown in the list and on the cards.' },
      { icon: 'Ctrl+A', name: 'Select all', text: 'Selects every file in the current view.' },
      { icon: 'Esc', name: 'Clear selection', text: 'Closes a window or clears the selection.' },
    ],
  },
  {
    title: 'Search',
    items: [
      { icon: '🔎', name: 'By name', text: 'Searches the file name. Works without an index.' },
      { icon: '📄', name: 'By content', text: 'Searches text inside files. Needs an index.' },
      { icon: '💡', name: 'By description', text: 'Searches by the meaning of the query, not by the exact word.' },
      { icon: '🌍', name: 'Whole device', text: 'Searches all drives, not only the current folder. Can be slow.' },
    ],
  },
  {
    title: 'Where data is kept',
    items: [
      { icon: '💾', name: 'Trash', text: 'In the app data folder, file sfm-trash-index.json. Copies older than 30 days are removed on start.' },
      { icon: '🏷️', name: 'Tags and colour', text: 'File sfm-file-meta.json in the app data folder.' },
      { icon: '🗂️', name: 'Workspaces', text: 'File sfm-workspaces.json in the app data folder.' },
      { icon: '📜', name: 'Activity', text: 'File operation-history.json. Keeps recent operations for revert.' },
    ],
  },
];

interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
}

export function HelpDialog({ open, onClose }: HelpDialogProps) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const [query, setQuery] = useState('');
  const sections = settings.lang === 'ru' ? RU : EN;
  const title = settings.lang === 'ru' ? 'Справка' : 'Help';
  const searchHint = settings.lang === 'ru' ? 'Найти кнопку или функцию' : 'Find a button or a feature';
  const nothing = settings.lang === 'ru' ? 'Ничего не найдено' : 'Nothing found';

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = sections
    .map((section) => ({
      title: section.title,
      items: section.items.filter((item) => !q || `${item.name} ${item.text} ${item.icon}`.toLowerCase().includes(q)),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-2xl mx-4 rounded-2xl overflow-hidden animate-in flex flex-col"
        style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)', maxHeight: '82vh' }}>
        <div className="px-6 py-4 border-b flex items-start justify-between gap-3 shrink-0" style={{ borderColor: 'var(--color-surface-border)' }}>
          <div className="min-w-0">
            <h3 className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>❓ {title}</h3>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
              {settings.lang === 'ru' ? 'Что делает каждая кнопка и функция' : 'What every button and feature does'}
            </p>
          </div>
          <Tooltip label={t('cancel')} align="right">
            <button type="button" onClick={onClose} className="p-1 rounded hover-item" style={{ color: 'var(--color-text-muted)' }}>✕</button>
          </Tooltip>
        </div>

        <div className="px-6 py-3 shrink-0" style={{ borderBottom: '1px solid var(--color-surface-border)' }}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} autoFocus
            placeholder={searchHint}
            className="w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)', color: 'var(--color-text)' }} />
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {filtered.length === 0 ? (
            <p className="text-center text-xs py-10" style={{ color: 'var(--color-text-muted)' }}>{nothing}</p>
          ) : filtered.map((section) => (
            <div key={section.title} className="mb-4 last:mb-0">
              <div className="text-[10px] uppercase tracking-wider font-semibold mb-2"
                style={{ color: 'var(--color-text-muted)', opacity: 0.8 }}>{section.title}</div>
              <div className="space-y-1.5">
                {section.items.map((item) => (
                  <div key={`${section.title}-${item.name}`} className="flex items-start gap-3 px-3 py-2 rounded-lg"
                    style={{ background: 'var(--color-surface)', border: '1px solid var(--color-surface-border)' }}>
                    <span className="text-sm shrink-0 w-8 text-center leading-6">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium" style={{ color: 'var(--color-text)' }}>{item.name}</div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{item.text}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-6 py-3 flex justify-end border-t shrink-0" style={{ borderColor: 'var(--color-surface-border)' }}>
          <button type="button" onClick={onClose} className="btn-primary">{t('done')}</button>
        </div>
      </div>
    </div>
  );
}

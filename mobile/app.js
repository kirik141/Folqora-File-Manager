const openBtn = document.getElementById('openBtn');
const listEl = document.getElementById('list');
const crumbsEl = document.getElementById('crumbs');
const searchEl = document.getElementById('search');
const statusEl = document.getElementById('status');
const previewEl = document.getElementById('preview');

let stack = []; // {handle, name}
let currentEntries = [];
let filter = '';

function fmtSize(n) {
  if (n == null) return '';
  if (n < 1024) return n + ' Б';
  if (n < 1024*1024) return (n/1024).toFixed(1) + ' КБ';
  return (n/(1024*1024)).toFixed(1) + ' МБ';
}

function iconFor(entry) {
  if (entry.kind === 'directory') return '📁';
  const n = entry.name.toLowerCase();
  if (/\.(png|jpe?g|gif|webp|svg)$/.test(n)) return '🖼️';
  if (/\.(mp4|webm|mov)$/.test(n)) return '🎬';
  if (/\.(mp3|wav|ogg|flac)$/.test(n)) return '🎵';
  if (/\.(pdf)$/.test(n)) return '📕';
  if (/\.(zip|rar|7z|tar|gz)$/.test(n)) return '📦';
  if (/\.(docx?|xlsx?|pptx?)$/.test(n)) return '📄';
  return '📄';
}

async function loadDir() {
  const cur = stack[stack.length - 1];
  if (!cur) { listEl.innerHTML = '<div class="empty">Откройте папку, чтобы начать</div>'; crumbsEl.innerHTML = ''; statusEl.textContent = ''; return; }
  statusEl.textContent = 'Загрузка...';
  const entries = [];
  try {
    for await (const [name, handle] of cur.handle.entries()) {
      let size = null;
      if (handle.kind === 'file') {
        try { const f = await handle.getFile(); size = f.size; } catch {}
      }
      entries.push({ name, handle, kind: handle.kind, size });
    }
  } catch (e) {
    statusEl.textContent = 'Ошибка чтения: ' + e.message;
    return;
  }
  entries.sort((a,b) => (a.kind !== b.kind ? (a.kind === 'directory' ? -1 : 1) : a.name.localeCompare(b.name, 'ru')));
  currentEntries = entries;
  render();
  statusEl.textContent = entries.length + ' объектов';
}

function render() {
  const q = filter.trim().toLowerCase();
  const shown = q ? currentEntries.filter(e => e.name.toLowerCase().includes(q)) : currentEntries;
  if (!shown.length) { listEl.innerHTML = '<div class="empty">Пусто</div>'; return; }
  listEl.innerHTML = '';
  for (const e of shown) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `
      <div class="icon">${iconFor(e)}</div>
      <div class="meta">
        <div class="name">${escapeHtml(e.name)}</div>
        <div class="sub">${e.kind === 'directory' ? 'папка' : fmtSize(e.size)}</div>
      </div>
      <div class="actions">
        ${e.kind === 'file' ? '<button class="btn btn-secondary" data-act="preview">👁</button>' : ''}
        <button class="btn btn-danger" data-act="delete">🗑</button>
      </div>
    `;
    row.addEventListener('click', (ev) => {
      if (ev.target && ev.target.dataset && ev.target.dataset.act) return;
      if (e.kind === 'directory') openChild(e);
      else previewFile(e);
    });
    row.querySelector('[data-act="delete"]')?.addEventListener('click', (ev) => { ev.stopPropagation(); deleteEntry(e); });
    row.querySelector('[data-act="preview"]')?.addEventListener('click', (ev) => { ev.stopPropagation(); previewFile(e); });
    listEl.appendChild(row);
  }
  renderCrumbs();
}

function renderCrumbs() {
  crumbsEl.innerHTML = '';
  stack.forEach((s, i) => {
    const span = document.createElement('span');
    span.textContent = (i === 0 ? '📂 ' : '') + s.name;
    span.addEventListener('click', () => {
      stack = stack.slice(0, i + 1);
      loadDir();
    });
    crumbsEl.appendChild(span);
    if (i < stack.length - 1) {
      const sep = document.createElement('span');
      sep.textContent = '›';
      crumbsEl.appendChild(sep);
    }
  });
}

async function openChild(e) {
  stack.push({ handle: e.handle, name: e.name });
  await loadDir();
}

async function goUp() {
  if (stack.length > 1) { stack.pop(); await loadDir(); }
}

async function deleteEntry(e) {
  if (!confirm('Удалить «' + e.name + '»?')) return;
  const parent = stack[stack.length - 1].handle;
  try {
    await parent.removeEntry(e.name, { recursive: e.kind === 'directory' });
    await loadDir();
  } catch (err) {
    alert('Не удалось удалить: ' + err.message);
  }
}

async function previewFile(e) {
  previewEl.hidden = false;
  previewEl.innerHTML = '<div class="sub">Загрузка...</div>';
  try {
    const file = await e.handle.getFile();
    const name = e.name.toLowerCase();
    if (/\.(png|jpe?g|gif|webp|svg)$/.test(name)) {
      const url = URL.createObjectURL(file);
      previewEl.innerHTML = `<img src="${url}" alt="" />`;
    } else if (/\.(txt|md|json|csv|log|xml|html|css|js|ts)$/.test(name) || file.size < 200000) {
      const text = await file.text();
      previewEl.innerHTML = `<pre>${escapeHtml(text.slice(0, 20000))}</pre>`;
    } else {
      previewEl.innerHTML = `<div class="sub">Предпросмотр недоступен. Размер: ${fmtSize(file.size)}</div>`;
    }
  } catch (err) {
    previewEl.innerHTML = `<div class="sub">Ошибка: ${escapeHtml(err.message)}</div>`;
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

openBtn.addEventListener('click', async () => {
  if (!('showDirectoryPicker' in window)) {
    alert('Браузер не поддерживает выбор папки. Используйте Chrome на Android.');
    return;
  }
  try {
    const handle = await window.showDirectoryPicker();
    stack = [{ handle, name: handle.name || 'Папка' }];
    await loadDir();
  } catch (e) {
    if (e && e.name !== 'AbortError') alert('Ошибка: ' + e.message);
  }
});

searchEl.addEventListener('input', () => {
  filter = searchEl.value;
  render();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

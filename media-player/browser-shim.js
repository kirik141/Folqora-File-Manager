// Локальный слой для одиночного HTML-файла (без Electron и без интернета).
(function () {
  var FILES = new Map();
  var DIRS = new Map();
  var SAVES = new Map();
  var counter = 0;

  function nextId(prefix) { return prefix + (++counter); }
  function registerFile(file) {
    var id = 'mpf_' + (++counter) + '_' + String(file.name || 'file').replace(/[^\w.\-]/g, '_');
    FILES.set(id, file);
    return id;
  }
  async function getFile(path) {
    var v = FILES.get(path);
    if (!v) return null;
    if (v instanceof File) return v;
    if (v && typeof v.getFile === 'function') return await v.getFile();
    return null;
  }
  function toBase64(buf) {
    var binary = '';
    var bytes = new Uint8Array(buf);
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  var mpApi = {
    openFiles: function () {
      return new Promise(function (resolve) {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.multiple = true;
        inp.accept = 'audio/*,video/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus,.mp4,.webm,.mkv,.avi,.mov,.ts,.m3u,.pls,.cue,.srt,.ass,.vtt';
        inp.onchange = function () {
          resolve(Array.from(inp.files || []).map(registerFile));
        };
        inp.oncancel = function () { resolve([]); };
        document.body.appendChild(inp);
        inp.click();
        setTimeout(function () { inp.remove(); }, 2000);
      });
    },
    openFolder: async function () {
      if (!window.showDirectoryPicker) {
        alert('Выбор папки нужен браузер Edge или Chrome. В других браузерах откройте файлы по одному.');
        return null;
      }
      try {
        var handle = await window.showDirectoryPicker();
        var id = nextId('mpd_');
        DIRS.set(id, handle);
        return id;
      } catch (e) {
        return null;
      }
    },
    readDirRecursive: async function (dirId) {
      var handle = DIRS.get(dirId);
      if (!handle) return [];
      var out = [];
      async function walk(h) {
        for await (var entry of h.values()) {
          if (entry.kind === 'file') {
            var file = await entry.getFile();
            out.push(registerFile(file));
          } else if (entry.kind === 'directory') {
            await walk(entry);
          }
        }
      }
      await walk(handle);
      return out;
    },
    saveFile: async function (name, filters) {
      var id = nextId('mps_');
      SAVES.set(id, { name: name || 'file', filters: filters, handle: null });
      if (window.showSaveFilePicker) {
        try {
          var opts = { suggestedName: name };
          if (filters && filters.length) {
            opts.types = filters.map(function (f) {
              return {
                description: f.name,
                accept: { 'text/plain': (f.extensions || []).map(function (e) { return '.' + e; }) }
              };
            });
          }
          var fh = await window.showSaveFilePicker(opts);
          SAVES.set(id, { handle: fh, name: name });
          return id;
        } catch (e) {
          if (e && e.name === 'AbortError') return null;
        }
      }
      return id;
    },
    writeFile: async function (path, content) {
      var info = SAVES.get(path);
      if (info && info.handle) {
        try {
          var w = await info.handle.createWritable();
          await w.write(content);
          await w.close();
          return true;
        } catch (e) {
          console.error(e);
          return false;
        }
      }
      downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), (info && info.name) || 'download');
      return true;
    },
    readFileBase64: async function (p) {
      var file = await getFile(p);
      if (!file) return null;
      return toBase64(await file.arrayBuffer());
    },
    readFileText: async function (p) {
      var file = await getFile(p);
      if (!file) return null;
      return await file.text();
    },
    exists: async function (p) {
      return FILES.has(p) || SAVES.has(p) || DIRS.has(p);
    },
    stat: async function (p) {
      var file = await getFile(p);
      if (file) return { size: file.size, mtime: file.lastModified };
      return { size: 0 };
    },
    storeGet: function (k) {
      try {
        var raw = localStorage.getItem('mp_store_' + k);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return localStorage.getItem('mp_store_' + k);
      }
    },
    storeSet: function (k, v) {
      try { localStorage.setItem('mp_store_' + k, JSON.stringify(v)); }
      catch (e) { localStorage.setItem('mp_store_' + k, String(v)); }
    },
    storeGetAll: function () {
      var out = {};
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key && key.indexOf('mp_store_') === 0) {
          var k = key.slice('mp_store_'.length);
          try { out[k] = JSON.parse(localStorage.getItem(key)); }
          catch (e) { out[k] = localStorage.getItem(key); }
        }
      }
      return out;
    },
    fullscreen: function (v) {
      if (v) {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
      } else if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    },
    alwaysOnTop: function () {},
    minimize: function () {},
    maximize: function () {},
    close: function () { window.close(); },
    setBounds: function () {},
    getBounds: function () { return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }; },
    setTitle: function (t) { document.title = t; },
    openExternal: function (u) { window.open(u, '_blank'); },
    showItem: function (p) { alert('Файл: ' + p); },
    screenshotSave: async function (dataUrl) {
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'screenshot.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    recordSave: async function (b64, ext) {
      var bin = atob(b64);
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      downloadBlob(new Blob([arr], { type: 'application/octet-stream' }), 'recording.' + (ext || 'webm'));
    },
    autostartGet: async function () { return false; },
    autostartSet: async function () {},
    onMediaKey: function () {},
  };

  window.mp = mpApi;
})();

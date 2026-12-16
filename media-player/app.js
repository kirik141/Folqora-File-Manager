/* Media Player renderer */
const $ = (id) => document.getElementById(id);

// ---------- State ----------
const state = {
  tracks: [],          // {id,name,url,path,file,type,meta:{}}
  currentIndex: -1,
  currentMedia: null,  // 'audio' | 'video'
  shuffle: false,
  repeat: 'none',      // none/one/all
  queue: [],
  favorites: new Set(),
  library: [],         // scanned tracks metadata
  history: [],
  subtitles: [],       // {start,end,text}
  subOffset: 0,
  subsOn: true,
  ab: { a: null, b: null, active: false },
  crossfade: false,
  gapless: false,
  replayGain: false,
  recording: false,
  mini: false,
  themePreset: 'dark',
  accentPreset: 'indigo',
  lang: 'ru',
  hotkeys: {},
  settings: {},
};

let audioCtx = null;
let sourceAudio = null, sourceVideo = null;
let eqNodes = [];
let bassNode = null, compNode = null, convolver = null, dryGain = null, wetGain = null, surroundNode = null, analyser = null, masterGain = null, streamDest = null;
let mediaRecorder = null, recordedChunks = [];

const audioEl = $('audio');
const videoEl = $('video');
const visualizer = $('visualizer');
const vctx = visualizer.getContext('2d');

const MEDIA_EXT = /\.(mp3|wav|ogg|flac|m4a|aac|opus|mp4|webm|mkv|avi|mov|ts|m3u|pls|cue)$/i;
const AUDIO_EXT = /\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i;
const VIDEO_EXT = /\.(mp4|webm|mkv|avi|mov|ts|ogv)$/i;

function isAudio(n){ return AUDIO_EXT.test(n); }
function isVideo(n){ return VIDEO_EXT.test(n); }
function basename(p){ return String(p).split(/[\\/]/).pop(); }
function extOf(n){ return (n.match(/\.([^.]+)$/) || [,''])[1].toLowerCase(); }
function formatTime(s){
  if(!isFinite(s)||s<0) return '0:00';
  const m=Math.floor(s/60), sec=Math.floor(s%60);
  return m+':'+String(sec).padStart(2,'0');
}
function uid(){ return Math.random().toString(36).slice(2)+Date.now().toString(36); }
function escapeHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

// ---------- i18n (local, does not touch src/i18n.ts) ----------
const I18N = {
  ru: { play:'Воспроизвести', pause:'Пауза' },
  en: { play:'Play', pause:'Pause' },
};
function t(k){ return (I18N[state.lang] && I18N[state.lang][k]) || k; }

// ---------- Audio graph ----------
function ensureAudioCtx(){
  if (audioCtx) return audioCtx;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  // sources
  try { sourceAudio = audioCtx.createMediaElementSource(audioEl); } catch(e){}
  try { sourceVideo = audioCtx.createMediaElementSource(videoEl); } catch(e){}
  // nodes
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 1;
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  compNode = audioCtx.createDynamicsCompressor();
  compNode.threshold.value = -24; compNode.knee.value = 30; compNode.ratio.value = 12; compNode.attack.value = 0.003; compNode.release.value = 0.25;
  bassNode = audioCtx.createBiquadFilter(); bassNode.type = 'lowshelf'; bassNode.frequency.value = 120; bassNode.gain.value = 0;
  surroundNode = audioCtx.createStereoPanner(); surroundNode.pan.value = 0;
  // EQ chain
  eqNodes = [];
  const freqs = [31,62,125,250,500,1000,2000,4000,8000,16000];
  let prev = bassNode;
  // order: source -> bass -> eq bands -> comp -> surround -> analyser -> master -> dest
  // We'll connect sources to bassNode
  freqs.forEach((f,i)=>{
    const b = audioCtx.createBiquadFilter();
    b.type = 'peaking'; b.frequency.value = f; b.Q.value = 1.4; b.gain.value = 0;
    eqNodes.push(b);
  });
  // convolver for reverb
  convolver = audioCtx.createConvolver();
  convolver.buffer = makeImpulseResponse(audioCtx, 1.2, 2.0);
  wetGain = audioCtx.createGain(); wetGain.gain.value = 0;
  dryGain = audioCtx.createGain(); dryGain.gain.value = 1;
  // connect
  if (sourceAudio) sourceAudio.connect(bassNode);
  if (sourceVideo) sourceVideo.connect(bassNode);
  // bass -> first eq
  bassNode.connect(eqNodes[0]);
  for (let i=0;i<eqNodes.length-1;i++) eqNodes[i].connect(eqNodes[i+1]);
  eqNodes[eqNodes.length-1].connect(compNode);
  // comp -> surround
  compNode.connect(surroundNode);
  // surround -> dry + wet
  surroundNode.connect(dryGain);
  surroundNode.connect(convolver);
  convolver.connect(wetGain);
  dryGain.connect(analyser);
  wetGain.connect(analyser);
  analyser.connect(masterGain);
  masterGain.connect(audioCtx.destination);
  streamDest = audioCtx.createMediaStreamDestination();
  masterGain.connect(streamDest);
  return audioCtx;
}

function makeImpulseResponse(ctx, duration, decay){
  const rate = ctx.sampleRate;
  const len = Math.floor(rate*duration);
  const buf = ctx.createBuffer(2, len, rate);
  for (let c=0;c<2;c++){
    const ch = buf.getChannelData(c);
    for (let i=0;i<len;i++){
      ch[i] = (Math.random()*2-1) * Math.pow(1 - i/len, decay);
    }
  }
  return buf;
}

function applyEqEnabled(){
  const on = $('eqEnabled').checked;
  eqNodes.forEach(n => { n.gain.value = on ? (parseFloat(n.dataset && n.dataset.val) || n.gain.value) : 0; });
}

// ---------- Внешний вид (тема/акцент) ----------
const THEMES = {
  dark: { '--bg':'#0f1115','--surf':'#1a1d23','--surf2':'#23272f','--text':'#e6e8eb','--muted':'#9aa0a6','--border':'#2a2f3a' },
  midnight: { '--bg':'#0a0c10','--surf':'#0f1117','--surf2':'#161a22','--text':'#e8eaf0','--muted':'#8b93a8','--border':'#2a3142' },
  light: { '--bg':'#f5f6f8','--surf':'#ffffff','--surf2':'#eef0f3','--text':'#1a1d23','--muted':'#5a6068','--border':'#d8dce3' },
};
const ACCENTS = { indigo:'#4f8cff', blue:'#3b82f6', emerald:'#10b981', rose:'#f43f5e', amber:'#f59e0b' };
function applyAppearance(){
  const th = THEMES[state.themePreset] || THEMES.dark;
  const root = document.documentElement;
  for (const [k,v] of Object.entries(th)) root.style.setProperty(k, v);
  const acc = ACCENTS[state.accentPreset] || ACCENTS.indigo;
  root.style.setProperty('--acc', acc);
  document.body.classList.toggle('light', state.themePreset === 'light');
}

// ---------- Track management ----------
function addTrack(t){
  t.id = t.id || uid();
  t.meta = t.meta || {};
  state.tracks.push(t);
  renderTrackList();
  if (state.currentIndex === -1 && state.tracks.length) playIndex(0);
  parseMetadata(t).then(m => { if(m){ t.meta = Object.assign(t.meta, m); renderTrackList(); updateMetaPanel(); } });
}

function removeTrack(i){
  if (i<0||i>=state.tracks.length) return;
  const t = state.tracks[i];
  try { if (t.url && t.url.startsWith('blob:')) URL.revokeObjectURL(t.url); } catch(e){}
  state.tracks.splice(i,1);
  if (state.currentIndex === i) { state.currentIndex = -1; stopPlayback(); }
  else if (state.currentIndex > i) state.currentIndex--;
  renderTrackList();
}

async function fileToTrack(file){
  const url = URL.createObjectURL(file);
  return { name: file.name, url, file, type: isVideo(file.name)?'video':'audio', path: null };
}
async function pathToTrack(p){
  const name = basename(p);
  let url = null;
  try {
    const b64 = await window.mp.readFileBase64(p);
    if (b64){ const mime = mimeFor(name); const bin = atob(b64); const arr = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i); const blob = new Blob([arr],{type:mime}); url = URL.createObjectURL(blob); }
  } catch(e){}
  return { name, url, file: null, type: isVideo(name)?'video':'audio', path: p };
}
function mimeFor(n){
  const e = extOf(n);
  const map = {mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',flac:'audio/flac',m4a:'audio/mp4',aac:'audio/aac',opus:'audio/ogg',mp4:'video/mp4',webm:'video/webm',mkv:'video/x-matroska',avi:'video/x-msvideo',mov:'video/quicktime',ts:'video/mp2t'};
  return map[e] || 'application/octet-stream';
}

async function loadFilesInput(list){
  const arr = Array.from(list);
  for (const f of arr){
    if (f instanceof File) {
      if (!MEDIA_EXT.test(f.name)) continue;
      if (/\.(m3u|pls|cue)$/i.test(f.name)) { await importPlaylistFile(f); continue; }
      addTrack(await fileToTrack(f));
    } else if (typeof f === 'string') {
      if (!MEDIA_EXT.test(f)) continue;
      if (/\.(m3u|pls|cue)$/i.test(f)) { await importPlaylistPath(f); continue; }
      addTrack(await pathToTrack(f));
    }
  }
}

// ---------- Playback ----------
function currentTrack(){ return state.tracks[state.currentIndex]; }
function currentEl(){
  if (state.currentMedia === 'video') return videoEl;
  if (state.currentMedia === 'audio') return audioEl;
  const t = currentTrack();
  if (t && isVideo(t.name)) return videoEl;
  if (t) return audioEl;
  return videoEl.src ? videoEl : audioEl;
}

function playTrackObj(t){
  if (!t) return;
  let idx = state.tracks.indexOf(t);
  if (idx < 0) { state.tracks.push(t); idx = state.tracks.length-1; }
  playIndex(idx);
}
function playIndex(i){
  if (i<0 || i>=state.tracks.length) return;
  state.currentIndex = i;
  const t = state.tracks[i];
  audioEl._cfStarted = false; videoEl._cfStarted = false;
  const url = t.url;
  const video = isVideo(t.name);
  // stop other
  if (video){
    audioEl.pause();
    audioEl.style.display='none';
    videoEl.style.display='block';
    videoEl.src = url || '';
    state.currentMedia = 'video';
    videoEl.play().catch(()=>{});
  } else {
    videoEl.pause();
    videoEl.style.display='none';
    audioEl.style.display='block';
    audioEl.src = url || '';
    state.currentMedia = 'audio';
    audioEl.play().catch(()=>{});
  }
  // replaygain
  applyMasterGain();
  $('now').textContent = t.name;
  $('mTitle').textContent = t.meta.title || t.name;
  updateMetaPanel();
  renderTrackList();
  updateMediaSession(t);
  // history
  state.history.unshift({ name: t.name, time: Date.now() });
  state.history = state.history.slice(0,200);
  saveState();
  // preload next for gapless/crossfade
  preloadNext();
  // resume position
  if (state.settings.resumePos && t.meta && t.meta.lastPos) {
    const el = currentEl();
    el.addEventListener('loadedmetadata', function once(){
      el.currentTime = t.meta.lastPos || 0;
      el.removeEventListener('loadedmetadata', once);
    });
  }
}

function stopPlayback(){
  audioEl.pause(); videoEl.pause();
}

function togglePlay(){
  const el = currentEl();
  if (!el || !el.src) return;
  if (el.paused) el.play().catch(()=>{}); else el.pause();
}
function nextTrack(){
  if (!state.tracks.length) return;
  if (state.repeat === 'one') { playIndex(state.currentIndex); return; }
  let i = state.currentIndex;
  if (state.shuffle) {
    i = Math.floor(Math.random()*state.tracks.length);
  } else {
    i = (i + 1) % state.tracks.length;
    if (i === 0 && state.repeat === 'none' && state.currentIndex === state.tracks.length-1) {
      // stop at end
      stopPlayback(); renderTrackList(); return;
    }
  }
  playIndex(i);
}
function prevTrack(){
  if (!state.tracks.length) return;
  const el = currentEl();
  if (el && el.currentTime > 3) { el.currentTime = 0; return; }
  let i = state.currentIndex - 1;
  if (i < 0) i = state.tracks.length - 1;
  playIndex(i);
}

// crossfade/gapless preload
let preloadedEl = null;
function preloadNext(){
  if (!state.gapless && !state.crossfade) return;
  const ni = (state.currentIndex + 1) % state.tracks.length;
  const t = state.tracks[ni];
  if (!t || !t.url) return;
  if (preloadedEl) { preloadedEl.pause(); preloadedEl.removeAttribute('src'); }
  preloadedEl = document.createElement('audio');
  preloadedEl.src = t.url;
  preloadedEl.preload = 'auto';
  preloadedEl.load();
}
function handleTimeUpdate(){
  const el = currentEl();
  if (!el) return;
  const dur = el.duration;
  if (!dur) return;
  // seek bar
  $('seek').value = (el.currentTime/dur*1000) || 0;
  $('time').textContent = formatTime(el.currentTime);
  $('dur').textContent = formatTime(dur);
  $('play').textContent = el.paused ? '▶' : '⏸';
  // A-B
  if (state.ab.active && state.ab.b != null && el.currentTime >= state.ab.b) {
    el.currentTime = state.ab.a;
  }
  // crossfade
  if (state.crossfade && dur - el.currentTime <= 6 && !el._cfStarted) {
    el._cfStarted = true;
    crossfadeToNext();
  }
  // save position
  const tr = currentTrack();
  if (tr) { tr.meta = tr.meta||{}; tr.meta.lastPos = el.currentTime; }
}
function handleEnded(){
  const tr = currentTrack();
  if (tr && tr.meta) tr.meta.lastPos = 0;
  if (state.repeat === 'one') { playIndex(state.currentIndex); return; }
  if (state.crossfade) return; // handled
  nextTrack();
}
audioEl.addEventListener('timeupdate', handleTimeUpdate);
videoEl.addEventListener('timeupdate', handleTimeUpdate);
audioEl.addEventListener('ended', handleEnded);
videoEl.addEventListener('ended', handleEnded);
function syncPlayBtn(){
  const t = currentTrack();
  const el = t ? currentEl() : null;
  $('play').textContent = (el && el.src && !el.paused) ? '⏸' : '▶';
}
audioEl.addEventListener('play', ()=>{ ensureAudioCtx(); if(audioCtx && audioCtx.state==='suspended') audioCtx.resume(); applyMasterGain(); syncPlayBtn(); });
videoEl.addEventListener('play', ()=>{ ensureAudioCtx(); if(audioCtx && audioCtx.state==='suspended') audioCtx.resume(); applyMasterGain(); syncPlayBtn(); });
audioEl.addEventListener('pause', ()=>{ syncPlayBtn(); });
videoEl.addEventListener('pause', ()=>{ syncPlayBtn(); });
audioEl.addEventListener('ended', ()=>{ syncPlayBtn(); });
videoEl.addEventListener('ended', ()=>{ syncPlayBtn(); });

function crossfadeToNext(){
  const el = currentEl();
  const ni = (state.currentIndex+1)%state.tracks.length;
  const t = state.tracks[ni];
  if (!t || !t.url) return;
  // fade out current over 5s while starting next
  const cfDur = 5;
  const start = audioCtx ? audioCtx.currentTime : 0;
  if (masterGain) {
    // fade out
    masterGain.gain.cancelScheduledValues(start);
    masterGain.gain.setValueAtTime(masterGain.gain.value, start);
    masterGain.gain.linearRampToValueAtTime(0, start+cfDur);
  }
  // start next after small delay in same element by switching src? Simpler: load next into same element after fade
  setTimeout(()=>{
    playIndex(ni);
    if (masterGain) {
      const s = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(s);
      masterGain.gain.setValueAtTime(0, s);
      masterGain.gain.linearRampToValueAtTime(1, s+cfDur);
    }
  }, (cfDur-1)*1000);
}

// volume
let volumeLevel = 1;
$('vol').addEventListener('input', ()=>{
  volumeLevel = parseFloat($('vol').value);
  audioEl.volume = 1; videoEl.volume = 1;
  applyMasterGain();
});
function applyMasterGain(){
  if (!masterGain) return;
  let g = volumeLevel;
  const t = currentTrack();
  if (state.replayGain && t && t.meta && t.meta.replayGain != null) g *= Math.pow(10, t.meta.replayGain/20);
  masterGain.gain.value = g;
}
$('seek').addEventListener('input', ()=>{
  const el = currentEl(); if (!el || !el.duration) return;
  el.currentTime = ($('seek').value/1000)*el.duration;
});
$('play').addEventListener('click', togglePlay);
$('prev').addEventListener('click', prevTrack);
$('next').addEventListener('click', nextTrack);
$('stop').addEventListener('click', ()=>{ const el=currentEl(); if(el){ el.pause(); el.currentTime=0; } });

// repeat/shuffle
$('repeatMode').addEventListener('change', ()=>{ state.repeat = $('repeatMode').value; saveState(); });
$('shuffleBtn').addEventListener('click', ()=>{ state.shuffle = !state.shuffle; $('shuffleBtn').style.opacity = state.shuffle?'1':'0.5'; saveState(); });
$('repeatBtn').addEventListener('click', ()=>{
  const order = ['none','one','all']; const i = order.indexOf(state.repeat); state.repeat = order[(i+1)%order.length];
  $('repeatMode').value = state.repeat; saveState();
});

// speed
$('speed').addEventListener('change', ()=>{
  const v = parseFloat($('speed').value);
  audioEl.playbackRate = v; videoEl.playbackRate = v;
  try { audioEl.preservesPitch = true; videoEl.preservesPitch = true; } catch(e){}
});
$('pitch').addEventListener('input', ()=>{
  const st = parseInt($('pitch').value,10);
  const speed = parseFloat($('speed').value);
  if (st === 0){ audioEl.playbackRate = speed; videoEl.playbackRate = speed; try{audioEl.preservesPitch=true;videoEl.preservesPitch=true;}catch(e){} }
  else {
    try{audioEl.preservesPitch=false;videoEl.preservesPitch=false;}catch(e){}
    const r = speed * Math.pow(2, st/12);
    audioEl.playbackRate = r; videoEl.playbackRate = r;
  }
});

// A-B
$('abBtn').addEventListener('click', ()=>{
  const el = currentEl(); if(!el) return;
  if (state.ab.a == null){ state.ab.a = el.currentTime; $('abInfo').textContent = 'A = '+formatTime(state.ab.a); }
  else if (state.ab.b == null){ state.ab.b = el.currentTime; state.ab.active = true; $('abInfo').textContent = 'A-B: '+formatTime(state.ab.a)+' - '+formatTime(state.ab.b); }
  else { state.ab = {a:null,b:null,active:false}; $('abInfo').textContent = ''; }
});
$('crossfade').addEventListener('change', ()=>{ state.crossfade = $('crossfade').checked; saveState(); });
$('gapless').addEventListener('change', ()=>{ state.gapless = $('gapless').checked; saveState(); });
$('replayGain').addEventListener('change', ()=>{ state.replayGain = $('replayGain').checked; saveState(); });

// ---------- Metadata parsing ----------
async function parseMetadata(track){
  const meta = {};
  try {
    let buf = null;
    if (track.file) {
      buf = await track.file.arrayBuffer();
    } else if (track.path) {
      const b64 = await window.mp.readFileBase64(track.path);
      if (b64){ const bin = atob(b64); const arr = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i); buf = arr.buffer; }
    }
    if (!buf) return meta;
    const name = track.name;
    const e = extOf(name);
    if (e === 'mp3') parseID3(buf, meta);
    else if (e === 'flac') parseFLAC(buf, meta);
    else if (e === 'ogg' || e === 'opus') parseOGG(buf, meta);
    else if (e === 'm4a' || e === 'mp4' || e === 'aac') parseMP4(buf, meta);
  } catch(err){}
  // duration/bitrate from media element (async)
  return meta;
}

function readStr(dv, off, len){ let s=''; for(let i=0;i<len;i++){ const c=dv.getUint8(off+i); if(c===0) break; s+=String.fromCharCode(c);} return s; }
function parseID3(buf, meta){
  const dv = new DataView(buf);
  if (dv.getUint8(0)!==0x49 || dv.getUint8(1)!==0x44 || dv.getUint8(2)!==0x33) return;
  // size synchsafe
  const size = (dv.getUint8(6)<<21)|(dv.getUint8(7)<<14)|(dv.getUint8(8)<<7)|dv.getUint8(9);
  let off = 10;
  const end = 10 + size;
  while (off + 10 <= end) {
    const id = readStr(dv, off, 4);
    if (!id || id[0]===0) break;
    const fsz = dv.getUint32(off+4);
    if (fsz === 0) break;
    const flags = dv.getUint16(off+8);
    off += 10;
    const frameEnd = off + fsz;
    if (id === 'TIT2') meta.title = readID3Text(dv, off, fsz);
    else if (id === 'TPE1') meta.artist = readID3Text(dv, off, fsz);
    else if (id === 'TALB') meta.album = readID3Text(dv, off, fsz);
    else if (id === 'TCON') meta.genre = readID3Text(dv, off, fsz);
    else if (id === 'TYER' || id === 'TDRC') meta.year = readID3Text(dv, off, fsz);
    else if (id === 'TRCK') meta.track = readID3Text(dv, off, fsz);
    else if (id === 'APIC') {
      // parse picture
      let p = off;
      const enc = dv.getUint8(p); p++;
      // mime until null
      let mime = '';
      while (dv.getUint8(p) !== 0){ mime += String.fromCharCode(dv.getUint8(p)); p++; }
      p++; // null
      const picType = dv.getUint8(p); p++;
      // description
      while (dv.getUint8(p) !== 0) p++;
      if (enc === 0) p++; else p += 2;
      const imgData = new Uint8Array(buf, p, frameEnd - p);
      const blob = new Blob([imgData], { type: mime || 'image/jpeg' });
      meta.coverUrl = URL.createObjectURL(blob);
    } else if (id === 'RVA2' || id === 'RGAD') {}
    // replaygain via TXXX
    else if (id === 'TXXX') {
      const txt = readID3Text(dv, off, fsz);
      if (/replaygain/i.test(txt)) {
        const m = txt.match(/replaygain.*?([+-]?\d+\.?\d*)/i);
        if (m) meta.replayGain = parseFloat(m[1]);
      }
    }
    off = frameEnd;
    if (flags & 0x8000) off += 4; // crc? skip rough
  }
}
function readID3Text(dv, off, sz){
  const enc = dv.getUint8(off);
  const data = new Uint8Array(dv.buffer, off+1, sz-1);
  if (enc === 0) { // latin1
    let s=''; for(let i=0;i<data.length && data[i];i++) s+=String.fromCharCode(data[i]); return s;
  }
  if (enc === 1 || enc === 2) {
    // utf16
    let s=''; const le = (enc===1); 
    for (let i=0;i+1<data.length;i+=2){
      const code = le ? data[i] | (data[i+1]<<8) : (data[i]<<8)|data[i+1];
      if (code===0) break; s += String.fromCharCode(code);
    }
    return s;
  }
  if (enc === 3) {
    // utf8
    try { return new TextDecoder('utf-8').decode(data).replace(/\0/g,''); } catch(e){ return ''; }
  }
  return '';
}

function parseFLAC(buf, meta){
  const dv = new DataView(buf);
  // 'fLaC'
  if (dv.getUint8(0)!==0x66) return;
  let off = 4;
  let last = false;
  while (!last && off < buf.byteLength) {
    const header = dv.getUint8(off);
    last = (header & 0x80) !== 0;
    const type = header & 0x7f;
    const size = (dv.getUint8(off+1)<<16)|(dv.getUint8(off+2)<<8)|dv.getUint8(off+3);
    off += 4;
    if (type === 4) { // Vorbis comment
      parseVorbisComment(new DataView(buf, off, size), meta);
    } else if (type === 6) { // picture
      const pdv = new DataView(buf, off, size);
      // skip type(4) + mime len(4)
      let p = 4;
      const mimeLen = pdv.getUint32(p); p+=4;
      const mime = new TextDecoder().decode(new Uint8Array(buf, off+p, mimeLen)); p += mimeLen;
      p += 4; // skip description? actually: pic type 4, mime len 4, mime, desc len 4
      // format: picture type (4), mime length (4), mime, description length (4), desc, width(4),height(4),depth(4),colors(4), data len(4), data
      // redo properly:
      p = 4;
      const mtLen = pdv.getUint32(p); p+=4;
      const mt = new TextDecoder().decode(new Uint8Array(buf, off+p, mtLen)); p+=mtLen;
      const descLen = pdv.getUint32(p); p+=4;
      p += descLen;
      p += 16; // w,h,depth,colors
      const dataLen = pdv.getUint32(p); p+=4;
      const imgData = new Uint8Array(buf, off+p, dataLen);
      const blob = new Blob([imgData], { type: mt || 'image/jpeg' });
      meta.coverUrl = URL.createObjectURL(blob);
    }
    off += size;
  }
}
function parseVorbisComment(dv, meta){
  // little endian
  const view = new DataView(dv.buffer, dv.byteOffset, dv.byteLength);
  let p = 0;
  const vendorLen = view.getUint32(p, true); p += 4 + vendorLen;
  const count = view.getUint32(p, true); p += 4;
  const td = new TextDecoder('utf-8');
  for (let i=0;i<count;i++){
    const len = view.getUint32(p, true); p += 4;
    const str = td.decode(new Uint8Array(view.buffer, view.byteOffset+p, len));
    p += len;
    const eq = str.indexOf('=');
    if (eq < 0) continue;
    const key = str.slice(0,eq).toUpperCase();
    const val = str.slice(eq+1);
    if (key === 'TITLE') meta.title = val;
    else if (key === 'ARTIST') meta.artist = val;
    else if (key === 'ALBUM') meta.album = val;
    else if (key === 'GENRE') meta.genre = val;
    else if (key === 'DATE' || key === 'YEAR') meta.year = val;
    else if (key === 'TRACKNUMBER') meta.track = val;
    else if (key === 'REPLAYGAIN_TRACK_GAIN' || key === 'REPLAYGAIN_ALBUM_GAIN') {
      const m = val.match(/([+-]?\d+\.?\d*)/);
      if (m) meta.replayGain = parseFloat(m[1]);
    }
  }
}
function parseOGG(buf, meta){
  // find Vorbis comment page: search for 'vorbis' \x03? Simpler: search for '\x03vorbis' then parse comment at offset+7
  const bytes = new Uint8Array(buf);
  let idx = -1;
  for (let i=0;i<bytes.length-7;i++){
    if (bytes[i]===3 && bytes[i+1]===0x76 && bytes[i+2]===0x6f && bytes[i+3]===0x72 && bytes[i+4]===0x62 && bytes[i+5]===0x69 && bytes[i+6]===0x73) { idx = i+7; break; }
  }
  if (idx < 0) return;
  parseVorbisComment(new DataView(buf, idx), meta);
}
function parseMP4(buf, meta){
  // minimal: search atoms
  // We'll walk top-level boxes
  const dv = new DataView(buf);
  let off = 0;
  const boxes = [];
  while (off + 8 <= buf.byteLength) {
    let size = dv.getUint32(off);
    const type = String.fromCharCode(dv.getUint8(off+4),dv.getUint8(off+5),dv.getUint8(off+6),dv.getUint8(off+7));
    if (size === 0) { size = buf.byteLength - off; }
    if (size === 1) { // extended size
      size = Number((BigInt(dv.getUint32(off+8))<<32n) | BigInt(dv.getUint32(off+12))); }
    if (size < 8) break;
    boxes.push({type, off, size});
    off += size;
  }
  // find moov
  const moov = boxes.find(b=>b.type==='moov');
  if (!moov) return;
  // find udta/meta/ilst inside moov (deep). We'll recursive search for 'ilst'
  function findBox(parentOff, parentSize, type){
    let o = parentOff; const end = parentOff+parentSize;
    while (o + 8 <= end) {
      let sz = dv.getUint32(o);
      const ty = String.fromCharCode(dv.getUint8(o+4),dv.getUint8(o+5),dv.getUint8(o+6),dv.getUint8(o+7));
      if (sz === 0) sz = end - o;
      if (sz < 8) break;
      if (ty === type) return {off:o, size:sz};
      o += sz;
    }
    return null;
  }
  // traverse moov -> trak? Actually metadata in moov/udta/meta/ilst
  let cur = moov;
  // moov contains udta
  const udta = findBox(cur.off+8, cur.size-8, 'udta');
  if (udta) {
    const metaBox = findBox(udta.off+8, udta.size-8, 'meta');
    if (metaBox) {
      // meta has 4 bytes version/flags then boxes
      const ilst = findBox(metaBox.off+12, metaBox.size-12, 'ilst');
      if (ilst) parseIlst(ilst, meta, buf);
    }
  }
  // cover from covr
}
function parseIlst(box, meta, buf){
  const dv = new DataView(buf);
  let o = box.off + 8; const end = box.off + box.size;
  while (o + 8 <= end) {
    let sz = dv.getUint32(o);
    const ty = String.fromCharCode(dv.getUint8(o+4),dv.getUint8(o+5),dv.getUint8(o+6),dv.getUint8(o+7));
    if (sz < 8) break;
    // inside: data box
    // name mapping
    const key = ty;
    // find data box
    let doff = o + 8; const dend = o + sz;
    while (doff + 8 <= dend) {
      let dsz = dv.getUint32(doff);
      const dty = String.fromCharCode(dv.getUint8(doff+4),dv.getUint8(doff+5),dv.getUint8(doff+6),dv.getUint8(doff+7));
      if (dsz < 8) break;
      if (dty === 'data') {
        // format: 4 bytes type indicator, 4 bytes locale, then value
        const typeInd = dv.getUint32(doff+8);
        const valueOff = doff + 16;
        const valueLen = dsz - 16;
        if (key === '©nam') meta.title = readMP4Str(buf, valueOff, valueLen, typeInd);
        else if (key === '©ART' || key === 'aART') meta.artist = readMP4Str(buf, valueOff, valueLen, typeInd);
        else if (key === '©alb') meta.album = readMP4Str(buf, valueOff, valueLen, typeInd);
        else if (key === '©gen' || key === 'gnre') meta.genre = readMP4Str(buf, valueOff, valueLen, typeInd);
        else if (key === '©day') meta.year = readMP4Str(buf, valueOff, valueLen, typeInd);
        else if (key === 'covr') {
          const imgData = new Uint8Array(buf, valueOff, valueLen);
          const mime = (typeInd === 13) ? 'image/png' : 'image/jpeg';
          const blob = new Blob([imgData], { type: mime });
          meta.coverUrl = URL.createObjectURL(blob);
        }
      }
      doff += dsz;
    }
    o += sz;
  }
}
function readMP4Str(buf, off, len, typeInd){
  try {
    if (typeInd === 1) return new TextDecoder('utf-8').decode(new Uint8Array(buf,off,len)).replace(/\0/g,'');
    // type 0 or others: try utf8
    return new TextDecoder('utf-8').decode(new Uint8Array(buf,off,len)).replace(/\0/g,'');
  } catch(e){ return ''; }
}

// ---------- UI render ----------
function renderTrackList(){
  const q = $('q').value.trim().toLowerCase();
  const filterFn = (t) => {
    if (!q) return true;
    const hay = (t.name+' '+(t.meta.title||'')+' '+(t.meta.artist||'')+' '+(t.meta.album||'')+' '+(t.meta.tags||'')).toLowerCase();
    return hay.includes(q);
  };
  const renderInto = (el, arr) => {
    el.innerHTML = '';
    arr.forEach((t)=>{
      if (!filterFn(t)) return;
      const idx = state.tracks.indexOf(t);
      const row = document.createElement('div');
      row.className = 'row' + (idx === state.currentIndex ? ' active' : '');
      row.draggable = true;
      row.dataset.id = t.id;
      const icon = isVideo(t.name) ? '🎬' : '🎵';
      row.innerHTML = `<span>${icon}</span><span class="t">${escapeHtml(t.meta.title || t.name)}</span><span class="sub">${escapeHtml(t.meta.artist||'')}</span>`;
      row.addEventListener('click', ()=> playTrackObj(t));
      row.addEventListener('dblclick', ()=> playTrackObj(t));
      row.addEventListener('contextmenu', (e)=>{ e.preventDefault(); trackContextMenu(e, idx); });
      row.addEventListener('dragstart', (e)=>{ e.dataTransfer.setData('text/plain', String(idx)); });
      el.appendChild(row);
    });
  };
  renderInto($('trackList'), state.tracks);
  renderInto($('libraryList'), state.library.length ? state.library : state.tracks);
  renderInto($('queueList'), state.queue.map(id=>state.tracks.find(t=>t.id===id)).filter(Boolean));
  renderInto($('favList'), state.tracks.filter(t=>state.favorites.has(t.id)));
}
$('q').addEventListener('input', renderTrackList);

function trackContextMenu(e, idx){
  // simple: remove or favorite
  const menu = document.createElement('div');
  menu.style.cssText = 'position:fixed;left:'+e.clientX+'px;top:'+e.clientY+'px;background:var(--surf2);border:1px solid var(--border);border-radius:8px;padding:4px;z-index:9999';
  const mk = (label, fn) => { const b=document.createElement('button'); b.className='btn small'; b.textContent=label; b.style.display='block'; b.style.width='100%'; b.onclick=()=>{ fn(); menu.remove(); }; menu.appendChild(b); };
  const t = state.tracks[idx];
  mk('В избранное', ()=>{ state.favorites.add(t.id); saveState(); renderTrackList(); });
  mk('Добавить в очередь', ()=>{ state.queue.push(t.id); saveState(); renderTrackList(); });
  mk('Удалить', ()=>{ removeTrack(idx); });
  mk('Показать в папке', ()=>{ if (t.path) window.mp.showItem(t.path); });
  document.body.appendChild(menu);
  setTimeout(()=> document.addEventListener('click', ()=>menu.remove(), {once:true}), 0);
}

// tabs
document.querySelectorAll('.tab').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    const tab = btn.dataset.tab || btn.dataset.rtab;
    if (btn.dataset.tab) {
      document.querySelectorAll('#left .tab').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('#left .panel').forEach(p=>p.classList.add('hidden'));
      const p = document.getElementById('panel-'+btn.dataset.tab); if(p) p.classList.remove('hidden');
    } else {
      document.querySelectorAll('#right .tab').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('#right .rpanel').forEach(p=>p.classList.add('hidden'));
      const p = document.getElementById('rpanel-'+btn.dataset.rtab); if(p) p.classList.remove('hidden');
    }
  });
});

// ---------- Metadata panel ----------
function updateMetaPanel(){
  const t = currentTrack();
  if (!t){ return; }
  const m = t.meta || {};
  $('mTitle').textContent = m.title || t.name;
  $('mArtist').textContent = m.artist || '—';
  $('mAlbum').textContent = m.album || '—';
  $('mGenre').textContent = m.genre || '—';
  $('mYear').textContent = m.year || '—';
  const el = currentEl();
  $('mDur').textContent = (el && el.duration) ? formatTime(el.duration) : '—';
  $('mBitrate').textContent = m.bitrate || '—';
  $('mSample').textContent = m.sampleRate || '—';
  if (m.coverUrl) { $('cover').src = m.coverUrl; }
  else { $('cover').src = ''; }
  // rating
  const r = m.rating || 0;
  document.querySelectorAll('.star').forEach(s=>{ s.classList.toggle('active', parseInt(s.dataset.r,10) <= r); });
  $('mTags').value = (m.tags||[]).join(', ');
  // compute bitrate if not present
  if (!m.bitrate && t.path) {
    window.mp.stat(t.path).then(st=>{
      if (st && el && el.duration) {
        const br = Math.round(st.size*8 / el.duration / 1000);
        m.bitrate = br + ' kbps';
        $('mBitrate').textContent = m.bitrate;
      }
    });
  }
}
document.querySelectorAll('.star').forEach(s=>{
  s.addEventListener('click', ()=>{ const t=currentTrack(); if(!t) return; t.meta=t.meta||{}; t.meta.rating=parseInt(s.dataset.r,10); saveState(); updateMetaPanel(); });
});
$('saveMeta').addEventListener('click', ()=>{
  const t=currentTrack(); if(!t) return;
  t.meta=t.meta||{};
  t.meta.tags = $('mTags').value.split(',').map(x=>x.trim()).filter(Boolean);
  saveState(); renderTrackList();
});
// ---------- Visualizer ----------
let vizMode = 'spectrum';
$('vizMode').addEventListener('change', ()=>{ vizMode = $('vizMode').value; });
$('vizColor').addEventListener('change', ()=>{});
function resizeCanvas(){ visualizer.width = visualizer.clientWidth; visualizer.height = visualizer.clientHeight; }
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
function drawVisualizer(){
  requestAnimationFrame(drawVisualizer);
  resizeCanvas();
  const w = visualizer.width, h = visualizer.height;
  vctx.clearRect(0,0,w,h);
  if (vizMode === 'off') return;
  if (!analyser) { try { ensureAudioCtx(); } catch(e){} if(!analyser) return; }
  if (vizMode === 'spectrum') {
    const buf = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(buf);
    const bars = 64;
    const step = Math.floor(buf.length/bars);
    const bw = w/bars;
    for (let i=0;i<bars;i++){
      let v = 0; for(let j=0;j<step;j++) v += buf[i*step+j]; v/=step;
      const bh = (v/255)*h*0.9;
      const hue = $('vizColor').value==='rainbow' ? (i/bars*360) : 220;
      vctx.fillStyle = $('vizColor').value==='rainbow' ? `hsl(${hue},80%,55%)` : 'rgba(79,140,255,0.85)';
      vctx.fillRect(i*bw, h-bh, bw-2, bh);
    }
  } else if (vizMode === 'waveform') {
    const buf = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(buf);
    vctx.strokeStyle = 'rgba(79,140,255,0.9)';
    vctx.lineWidth = 2;
    vctx.beginPath();
    const slice = w/buf.length;
    for (let i=0;i<buf.length;i++){
      const y = (buf[i]/128.0)*h/2;
      if (i===0) vctx.moveTo(0,y); else vctx.lineTo(i*slice,y);
    }
    vctx.stroke();
  } else if (vizMode === 'circular') {
    const buf = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(buf);
    const cx = w/2, cy = h/2, r = Math.min(w,h)/3;
    const bars = 90;
    const step = Math.floor(buf.length/bars);
    for (let i=0;i<bars;i++){
      let v=0; for(let j=0;j<step;j++) v+=buf[i*step+j]; v/=step;
      const len = (v/255)*r*1.2;
      const ang = (i/bars)*Math.PI*2;
      vctx.strokeStyle = `hsl(${i/bars*360},80%,55%)`;
      vctx.lineWidth = 3;
      vctx.beginPath();
      vctx.moveTo(cx+Math.cos(ang)*r, cy+Math.sin(ang)*r);
      vctx.lineTo(cx+Math.cos(ang)*(r+len), cy+Math.sin(ang)*(r+len));
      vctx.stroke();
    }
  }
}
drawVisualizer();

// ---------- EQ ----------
const EQ_FREQS = [31,62,125,250,500,1000,2000,4000,8000,16000];
function buildEqUI(){
  const c = $('eqBands'); c.innerHTML = '';
  EQ_FREQS.forEach((f,i)=>{
    const div = document.createElement('div');
    div.className = 'eq-band';
    div.innerHTML = `<input type="range" min="-12" max="12" step="1" value="0" orient="vertical" id="eq${i}" /><span class="freq">${f>=1000?f/1000+'k':f}</span>`;
    c.appendChild(div);
    const sl = div.querySelector('input');
    sl.addEventListener('input', ()=>{
      const g = parseFloat(sl.value);
      if (eqNodes[i]) eqNodes[i].gain.value = $('eqEnabled').checked ? g : 0;
      eqNodes[i].dataset = eqNodes[i].dataset || {};
      eqNodes[i].dataset.val = g;
    });
  });
}
buildEqUI();
$('eqEnabled').addEventListener('change', ()=>{
  EQ_FREQS.forEach((f,i)=>{
    const sl = $('eq'+i);
    if (eqNodes[i]) eqNodes[i].gain.value = $('eqEnabled').checked ? parseFloat(sl.value) : 0;
  });
});
document.querySelectorAll('[data-preset]').forEach(b=>{
  b.addEventListener('click', ()=>{
    const presets = {
      flat: [0,0,0,0,0,0,0,0,0,0],
      rock: [4,3,2,-1, -1,0,2,3,4,4],
      pop: [-1,0,2,4,4,2,0,-1,-1,-1],
      jazz: [3,2,1,1,-1,-1,0,1,2,3],
      classical: [4,3,2,1,-1,-1,0,2,3,4],
      bass: [8,6,4,2,0,0,0,0,0,0],
      treble: [0,0,0,0,0,2,4,6,8,8],
    };
    const p = presets[b.dataset.preset];
    p.forEach((g,i)=>{ const sl=$('eq'+i); if(sl){ sl.value=g; if(eqNodes[i]) eqNodes[i].gain.value = $('eqEnabled').checked?g:0; if(eqNodes[i]) eqNodes[i].dataset={val:g}; } });
  });
});

// effects
$('bass').addEventListener('input', ()=>{ if(bassNode) bassNode.gain.value = parseFloat($('bass').value); });
$('reverb').addEventListener('input', ()=>{ const v=parseFloat($('reverb').value); if(wetGain) wetGain.gain.value=v; if(dryGain) dryGain.gain.value=1-v*0.5; });
$('surround').addEventListener('input', ()=>{ if(surroundNode) surroundNode.pan.value = (parseFloat($('surround').value)-0.5)*2; });
$('comp').addEventListener('change', ()=>{ if(!compNode) return; if($('comp').checked){ compNode.threshold.value=-24; } else { compNode.threshold.value=0; compNode.ratio.value=1; } });

// ---------- Subtitles ----------
function parseSRT(text){
  const cues = [];
  const blocks = text.trim().split(/\n\s*\n/);
  for (const b of blocks) {
    const lines = b.trim().split('\n');
    if (lines.length < 2) continue;
    const m = lines[1].match(/(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if (!m) continue;
    const start = toSec(m[1]); const end = toSec(m[2]);
    const txt = lines.slice(2).join('\n');
    cues.push({start,end,text:txt});
  }
  return cues;
}
function parseASS(text){
  const cues = [];
  const lines = text.split('\n');
  let inEvents = false;
  for (const l of lines) {
    if (l.startsWith('[Events]')) { inEvents = true; continue; }
    if (inEvents && l.startsWith('Dialogue:')) {
      const parts = l.split(',');
      // Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
      if (parts.length < 10) continue;
      const start = assToSec(parts[1].trim());
      const end = assToSec(parts[2].trim());
      const txt = parts.slice(9).join(',').replace(/\\N/g,'\n').replace(/\{[^}]*\}/g,'');
      cues.push({start,end,text:txt});
    }
  }
  return cues;
}
function toSec(s){ s=s.replace(',','.'); const [h,m,sec]=s.split(':'); return parseInt(h)*3600+parseInt(m)*60+parseFloat(sec); }
function assToSec(s){ const [h,m,sec]=s.split(':'); return parseInt(h)*3600+parseInt(m)*60+parseFloat(sec); }

function updateSubtitle(){
  const el = currentEl(); if(!el) return;
  const overlay = $('subtitleOverlay');
  if (!state.subsOn || !state.subtitles.length) { overlay.textContent=''; return; }
  const ct = el.currentTime + state.subOffset;
  const cue = state.subtitles.find(c => ct >= c.start && ct <= c.end);
  overlay.textContent = cue ? cue.text : '';
  overlay.style.display = cue ? 'block' : 'none';
}
setInterval(updateSubtitle, 100);

$('loadSub').addEventListener('click', async ()=>{
  const paths = await window.mp.openFiles();
  if (!paths || !paths.length) return;
  const p = paths[0];
  const txt = await window.mp.readFileText(p);
  if (!txt) return;
  if (/\.ass$/i.test(p)) state.subtitles = parseASS(txt);
  else state.subtitles = parseSRT(txt);
  $('subList').textContent = 'Загружено субтитров: '+state.subtitles.length;
});
$('subsOn').addEventListener('change', ()=>{ state.subsOn = $('subsOn').checked; });
$('subOffset').addEventListener('input', ()=>{ state.subOffset = parseFloat($('subOffset').value); $('subOffsetVal').textContent = state.subOffset.toFixed(1); });
$('searchSubs').addEventListener('click', ()=>{
  alert('Локальный плеер работает без интернета. Загрузите файл субтитров вручную.');
});

// ---------- Library ----------
$('openFiles').addEventListener('click', async ()=>{
  const paths = await window.mp.openFiles();
  if (paths && paths.length) await loadFilesInput(paths);
});
$('openFolder').addEventListener('click', async ()=>{
  const dir = await window.mp.openFolder();
  if (!dir) return;
  const files = await window.mp.readDirRecursive(dir);
  await loadFilesInput(files);
});
$('scanFolder').addEventListener('click', async ()=>{
  const dir = await window.mp.openFolder();
  if (!dir) return;
  const files = await window.mp.readDirRecursive(dir);
  const media = files.filter(f=>MEDIA_EXT.test(f));
  state.library = [];
  for (const f of media) {
    const tr = await pathToTrack(f);
    await parseMetadata(tr).then(m=>{ tr.meta = Object.assign(tr.meta||{}, m); });
    state.library.push(tr);
  }
  // also add to tracks? keep separate
  renderTrackList();
  alert('Просканировано: '+state.library.length);
});
$('smartPl').addEventListener('click', ()=>{
  // build playlist by genre/year
  const g = prompt('Жанр (пусто = все):');
  const filtered = state.tracks.filter(t => !g || (t.meta.genre||'').toLowerCase().includes(g.toLowerCase()));
  // replace current playlist? Instead create new array of tracks already in state; just filter view via search
  $('q').value = g || '';
  renderTrackList();
});

// drag and drop
let dragCounter = 0;
document.addEventListener('dragenter', (e)=>{ e.preventDefault(); dragCounter++; document.body.classList.add('dragging'); });
document.addEventListener('dragleave', (e)=>{ dragCounter--; if(dragCounter<=0){ document.body.classList.remove('dragging'); dragCounter=0;} });
document.addEventListener('dragover', (e)=>{ e.preventDefault(); });
document.addEventListener('drop', async (e)=>{
  e.preventDefault(); document.body.classList.remove('dragging'); dragCounter=0;
  const files = [];
  if (e.dataTransfer.items) {
    for (const it of e.dataTransfer.items) {
      if (it.kind === 'file') {
        const f = it.getAsFile();
        if (f) files.push(f);
      }
    }
  } else if (e.dataTransfer.files) {
    files.push(...e.dataTransfer.files);
  }
  if (files.length) await loadFilesInput(files);
});

// playlists
$('savePlaylist').addEventListener('click', async ()=>{
  const content = toM3U(state.tracks);
  const p = await window.mp.saveFile('playlist.m3u', [{name:'M3U',extensions:['m3u']},{name:'PLS',extensions:['pls']}]);
  if (!p) return;
  let out = content;
  if (/\.pls$/i.test(p)) out = toPLS(state.tracks);
  await window.mp.writeFile(p, out, 'utf8');
  alert('Сохранено: '+p);
});
$('loadPlaylist').addEventListener('click', async ()=>{
  const paths = await window.mp.openFiles();
  if (!paths || !paths.length) return;
  await importPlaylistPath(paths[0]);
});

async function importPlaylistFile(file){
  const text = await file.text();
  await importPlaylistText(text, file.name);
}
async function importPlaylistPath(p){
  const text = await window.mp.readFileText(p);
  if (text) await importPlaylistText(text, p);
}
async function importPlaylistText(text, name){
  let paths = [];
  if (/\.pls$/i.test(name)) paths = parsePLS(text);
  else if (/\.cue$/i.test(name)) { await importCUE(text); return; }
  else paths = parseM3U(text);
  // resolve relative paths? If paths are absolute, load; else ask base? We'll try as-is
  const toLoad = [];
  for (const p of paths) {
    if (/^https?:/i.test(p)) toLoad.push(p);
    else toLoad.push(p);
  }
  await loadFilesInput(toLoad);
}
function parseM3U(text){
  return text.split('\n').map(l=>l.trim()).filter(l=>l && !l.startsWith('#'));
}
function parsePLS(text){
  const out = [];
  const lines = text.split('\n');
  for (const l of lines) {
    const m = l.match(/^File\d+=(.+)$/i);
    if (m) out.push(m[1].trim());
  }
  return out;
}
function toM3U(tracks){
  let s = '#EXTM3U\n';
  for (const t of tracks) {
    const dur = 0;
    s += `#EXTINF:${dur},${t.meta && t.meta.title ? t.meta.title : t.name}\n`;
    s += (t.path || t.url) + '\n';
  }
  return s;
}
function toPLS(tracks){
  let s = '[playlist]\n';
  tracks.forEach((t,i)=>{
    s += `File${i+1}=${t.path || t.url}\n`;
    s += `Title${i+1}=${t.meta && t.meta.title ? t.meta.title : t.name}\n`;
    s += `Length${i+1}=0\n`;
  });
  s += `NumberOfEntries=${tracks.length}\nVersion=2\n`;
  return s;
}
async function importCUE(text){
  // parse CUE sheet: FILE "x.flac" WAVE, TRACK 01 AUDIO, INDEX 01 00:00:00
  const lines = text.split('\n');
  let currentFile = null;
  const tracks = [];
  for (const l of lines) {
    const fm = l.match(/FILE\s+"?([^"]+)"?/i);
    if (fm) { currentFile = fm[1].trim(); continue; }
    const tm = l.match(/TRACK\s+(\d+)\s+AUDIO/i);
    if (tm && currentFile) {
      tracks.push({ file: currentFile, track: tm[1] });
    }
  }
  // load the referenced file(s)
  const unique = [...new Set(tracks.map(t=>t.file))];
  for (const f of unique) await loadFilesInput([f]);
}

// ---------- Media Session ----------
function updateMediaSession(t){
  if (!('mediaSession' in navigator)) return;
  const m = t.meta || {};
  navigator.mediaSession.metadata = new MediaMetadata({
    title: m.title || t.name,
    artist: m.artist || '',
    album: m.album || '',
    artwork: m.coverUrl ? [{ src: m.coverUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
  });
  navigator.mediaSession.setActionHandler('play', ()=>togglePlay());
  navigator.mediaSession.setActionHandler('pause', ()=>togglePlay());
  navigator.mediaSession.setActionHandler('previoustrack', ()=>prevTrack());
  navigator.mediaSession.setActionHandler('nexttrack', ()=>nextTrack());
  navigator.mediaSession.setActionHandler('seekto', (d)=>{ const el=currentEl(); if(el && d.seekTime!=null) el.currentTime=d.seekTime; });
}

// ---------- Screenshots / recording ----------
$('screenshotBtn').addEventListener('click', async ()=>{
  const v = videoEl;
  if (v.videoWidth) {
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v,0,0);
    const url = c.toDataURL('image/png');
    await window.mp.screenshotSave(url);
  } else {
    // audio visualizer screenshot
    const url = visualizer.toDataURL('image/png');
    await window.mp.screenshotSave(url);
  }
});
$('recordBtn').addEventListener('click', async ()=>{
  if (state.recording) {
    if (mediaRecorder) mediaRecorder.stop();
    state.recording = false; $('recordBtn').textContent = '⏺';
    return;
  }
  ensureAudioCtx();
  if (!streamDest) return;
  recordedChunks = [];
  mediaRecorder = new MediaRecorder(streamDest.stream);
  mediaRecorder.ondataavailable = (e)=>{ if(e.data.size) recordedChunks.push(e.data); };
  mediaRecorder.onstop = async ()=>{
    const blob = new Blob(recordedChunks, { type: recordedChunks[0]?.type || 'audio/webm' });
    const reader = new FileReader();
    reader.onloadend = async ()=>{ const b64 = reader.result.split(',')[1]; await window.mp.recordSave(b64, 'webm'); };
    reader.readAsDataURL(blob);
  };
  mediaRecorder.start();
  state.recording = true; $('recordBtn').textContent = '⏹';
});
$('recordVideo').addEventListener('click', ()=>{
  alert('Запись видео требует MediaRecorder по canvas+audio; базовая версия сохраняет скриншоты. Используйте ⏺ для аудио.');
});
$('pipBtn').addEventListener('click', async ()=>{
  if (document.pictureInPictureElement) { await document.exitPictureInPicture(); }
  else if (videoEl.readyState >= 1) { try { await videoEl.requestPictureInPicture(); } catch(e){ alert(e.message);} }
});
$('pipToggle').addEventListener('click', ()=> $('pipBtn').click());

// video adjustments
function applyVideoFilters(){
  const b=$('vBright').value, c=$('vContrast').value, s=$('vSat').value, g=$('vGamma').value;
  videoEl.style.filter = `brightness(${b}) contrast(${c}) saturate(${s})`;
  // gamma via css not native; approximate by brightness
}
['vBright','vContrast','vSat','vGamma'].forEach(id=> $(id).addEventListener('input', applyVideoFilters));
$('resetVideo').addEventListener('click', ()=>{
  ['vBright','vContrast','vSat','vGamma'].forEach(id=>{$(id).value = id==='vBright'||id==='vContrast'||id==='vGamma'?'1':'1';});
  applyVideoFilters();
});

// fullscreen / mini / always on top
$('fsBtn').addEventListener('click', async ()=>{
  const fs = !videoEl.ownerDocument.fullscreenElement;
  if (fs) document.documentElement.requestFullscreen().catch(()=>{}); else document.exitFullscreen().catch(()=>{});
  await window.mp.fullscreen(fs);
});
$('aotBtn').addEventListener('click', async ()=>{
  const cur = await window.mp.storeGet('aot'); const v = !cur;
  await window.mp.alwaysOnTop(v); await window.mp.storeSet('aot', v);
  $('aotBtn').style.opacity = v ? '1' : '0.6';
});
$('miniBtn').addEventListener('click', ()=>{
  state.mini = !state.mini;
  document.body.classList.toggle('mini', state.mini);
  if (state.mini) { window.mp.setBounds({width:420,height:220,x:100,y:100}); }
  else { window.mp.setBounds({width:1280,height:800}); }
});

// ---------- Settings / store ----------
async function saveState(){
  const data = {
    tracksMeta: state.tracks.map(t=>({ id:t.id, name:t.name, path:t.path, meta:t.meta, fav: state.favorites.has(t.id) })),
    favorites: [...state.favorites],
    queue: state.queue,
    history: state.history,
    settings: state.settings,
    themePreset: state.themePreset,
    accentPreset: state.accentPreset,
    lang: state.lang,
    shuffle: state.shuffle,
    repeat: state.repeat,
    crossfade: state.crossfade,
    gapless: state.gapless,
    replayGain: state.replayGain,
    hotkeys: state.hotkeys,
  };
  await window.mp.storeSet('state', data);
}
async function loadState(){
  const data = await window.mp.storeGet('state');
  if (!data) return;
  state.favorites = new Set(data.favorites||[]);
  state.queue = data.queue||[];
  state.history = data.history||[];
  state.settings = data.settings||{};
  state.themePreset = data.themePreset || data.theme || 'dark';
  state.accentPreset = data.accentPreset || 'indigo';
  state.lang = data.lang||'ru';
  state.shuffle = !!data.shuffle;
  state.repeat = data.repeat||'none';
  state.crossfade = !!data.crossfade;
  state.gapless = !!data.gapless;
  state.replayGain = !!data.replayGain;
  state.hotkeys = data.hotkeys||{};
  // restore tracks
  if (data.tracksMeta) {
    for (const tm of data.tracksMeta) {
      if (tm.path) {
        const tr = await pathToTrack(tm.path);
        tr.id = tm.id; tr.meta = tm.meta || {};
        if (tm.fav) state.favorites.add(tr.id);
        state.tracks.push(tr);
        parseMetadata(tr).then(m=>{ tr.meta = Object.assign(tr.meta, m); renderTrackList(); });
      }
    }
  }
  // apply settings UI
  applyAppearance();
  $('themeBtn').textContent = state.themePreset==='dark'?'🌙':'☀';
  $('repeatMode').value = state.repeat;
  $('crossfade').checked = state.crossfade;
  $('gapless').checked = state.gapless;
  $('replayGain').checked = state.replayGain;
  $('shuffleBtn').style.opacity = state.shuffle?'1':'0.5';
  $('minimizeToTray').checked = !!state.settings.minimizeToTray;
  $('autostart').checked = !!state.settings.autostart;
  $('resumePos').checked = !!state.settings.resumePos;
  $('lang').value = state.lang;
  document.documentElement.lang = state.lang;
  $('themePreset').value = state.themePreset;
  $('accentPreset').value = state.accentPreset;
  $('hotkeys').value = JSON.stringify(state.hotkeys, null, 2);
  renderTrackList();
}
window.addEventListener('error', (e) => { try { alert('Ошибка: ' + (e.message||e) + '\n' + (e.filename||'') + ':' + (e.lineno||'')); } catch(_){} });
window.addEventListener('unhandledrejection', (e) => { try { alert('Promise error: ' + (e.reason && (e.reason.message||e.reason))); } catch(_){} });
try { loadState(); applyAppearance(); } catch (e) { alert('Ошибка запуска: ' + (e && e.message ? e.message : e)); }

// settings panel
$('themeBtn').addEventListener('click', ()=>{
  state.themePreset = state.themePreset==='dark'?'light':'dark';
  applyAppearance();
  $('themeBtn').textContent = state.themePreset==='dark'?'🌙':'☀';
  saveState();
});
$('settingsBtn').addEventListener('click', ()=>{
  // switch to settings tab
  document.querySelector('[data-rtab="settings"]').click();
});
$('saveSettings').addEventListener('click', async ()=>{
  state.settings.minimizeToTray = $('minimizeToTray').checked;
  state.settings.autostart = $('autostart').checked;
  state.settings.resumePos = $('resumePos').checked;
  state.lang = $('lang').value;
  document.documentElement.lang = state.lang;
  state.themePreset = $('themePreset').value;
  state.accentPreset = $('accentPreset').value;
  applyAppearance();
  try { state.hotkeys = JSON.parse($('hotkeys').value||'{}'); } catch(e){ alert('Неверный JSON горячих клавиш'); return; }
  await window.mp.autostartSet(state.settings.autostart);
  await window.mp.storeSet('minimizeToTray', state.settings.minimizeToTray);
  saveState();
  $('settingsStatus').textContent = 'Сохранено';
});
$('themePreset').addEventListener('change', ()=>{ state.themePreset=$('themePreset').value; applyAppearance(); saveState(); });
$('accentPreset').addEventListener('change', ()=>{ state.accentPreset=$('accentPreset').value; applyAppearance(); saveState(); });
$('exportLib').addEventListener('click', async ()=>{
  const p = await window.mp.saveFile('library.json', [{name:'JSON',extensions:['json']}]);
  if (!p) return;
  await window.mp.writeFile(p, JSON.stringify(state.tracks.map(t=>({name:t.name,path:t.path,meta:t.meta})), null, 2), 'utf8');
  alert('Экспортировано');
});
$('importLib').addEventListener('click', async ()=>{
  const paths = await window.mp.openFiles();
  if (!paths || !paths.length) return;
  const txt = await window.mp.readFileText(paths[0]);
  if (!txt) return;
  try {
    const arr = JSON.parse(txt);
    for (const tm of arr) {
      if (tm.path) {
        const tr = await pathToTrack(tm.path);
        tr.meta = tm.meta || {};
        state.tracks.push(tr);
      }
    }
    renderTrackList(); saveState();
  } catch(e){ alert('Ошибка импорта: '+e.message); }
});
$('loadPlugins').addEventListener('click', async ()=>{
  const dir = await window.mp.openFolder();
  if (!dir) return;
  const files = await window.mp.readDirRecursive(dir);
  const js = files.filter(f=>/\.js$/i.test(f));
  for (const f of js) {
    const code = await window.mp.readFileText(f);
    if (!code) continue;
    try { const fn = new Function(code); fn(); } catch(e){ console.error('plugin error', e); }
  }
  alert('Загружено плагинов: '+js.length);
});

// ---------- Hotkeys ----------
document.addEventListener('keydown', (e)=>{
  // global hotkeys
  const key = e.key.toLowerCase();
  if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); togglePlay(); return; }
  if (key === 'arrowright') { const el=currentEl(); if(el) el.currentTime = Math.min(el.duration, el.currentTime+5); }
  if (key === 'arrowleft') { const el=currentEl(); if(el) el.currentTime = Math.max(0, el.currentTime-5); }
  if (key === 'n') nextTrack();
  if (key === 'p') prevTrack();
  if (key === 'm') { const el=currentEl(); if(el) el.muted = !el.muted; }
  if (key === 'f') document.documentElement.requestFullscreen().catch(()=>{});
  // custom
  const combo = (e.ctrlKey?'ctrl+':'')+(e.altKey?'alt+':'')+(e.shiftKey?'shift+':'')+key;
  const action = state.hotkeys[combo];
  if (action) {
    e.preventDefault();
    if (action === 'playpause') togglePlay();
    else if (action === 'next') nextTrack();
    else if (action === 'prev') prevTrack();
    else if (action === 'fullscreen') document.documentElement.requestFullscreen().catch(()=>{});
    else if (action === 'mini') $('miniBtn').click();
  }
});

// media keys from main
window.mp.onMediaKey((k)=>{
  if (k === 'playpause') togglePlay();
  else if (k === 'next') nextTrack();
  else if (k === 'prev') prevTrack();
  else if (k === 'stop') { const el=currentEl(); if(el){ el.pause(); el.currentTime=0; } }
});

// ---------- Mini player via PiP-ish: handled ----------

// ---------- History view ----------
function updateHistory(){
  const info = $('historyInfo');
  if (info) info.textContent = 'История: '+state.history.length+' воспроизведений';
}
setInterval(updateHistory, 5000);

// ---------- Autostart sync ----------
window.mp.autostartGet().then(v=>{ $('autostart').checked = !!v; });

// ---------- Helpers for bitrate/sample via media element ----------
function attachMediaMeta(el){
  el.addEventListener('loadedmetadata', ()=>{
    const t = currentTrack(); if (!t) return;
    t.meta = t.meta || {};
    if (!t.meta.duration) t.meta.duration = el.duration;
    // sample rate not available from element; leave
    updateMetaPanel();
  });
}
attachMediaMeta(audioEl);
attachMediaMeta(videoEl);

// ---------- Init ----------
renderTrackList();
// keyboard focus
document.body.tabIndex = -1;
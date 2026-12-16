import fs from 'fs/promises';
import path from 'path';
import { pathToFileURL } from 'url';
import { BrowserWindow } from 'electron';
import { listModels, loadConfig } from './ollamaClient';
import { ocrImage } from '../ocr';
import { generateSmartName } from '../renameEngine';
import { translateFileName } from './nameTranslator';

// ==================== FILE TYPES ====================

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.tif', '.tiff', '.avif']);
const VIDEO_EXTS = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.wmv', '.3gp', '.mpg', '.mpeg']);

export function isImageFile(filePath: string): boolean {
  return IMAGE_EXTS.has(path.extname(filePath).toLowerCase());
}

export function isVideoFile(filePath: string): boolean {
  return VIDEO_EXTS.has(path.extname(filePath).toLowerCase());
}

export function isMediaFile(filePath: string): boolean {
  return isImageFile(filePath) || isVideoFile(filePath);
}

// ==================== VISION MODEL ====================

// Model families that can look at a picture.
const VISION_HINTS = [
  'llava', 'bakllava', 'moondream', 'qwen2.5vl', 'qwen2.5-vl', 'qwen2-vl', 'qwen2vl',
  'minicpm-v', 'gemma3', 'llama3.2-vision', 'llava-llama3', 'llava-phi3',
  'granite3.2-vision', 'internvl', 'mistral-small3.1', 'mistral-small3.2', 'phi4-multimodal',
];

export interface VisionStatus {
  available: boolean;
  model: string | null;
  ollama: boolean;
  installCommand: string;
}

/** Find a local vision model. A model set in the config wins. */
export async function detectVisionModel(): Promise<string | null> {
  const config = loadConfig() as { url: string; model: string; visionModel?: string };
  if (config.visionModel) return config.visionModel;
  const models = await listModels(config.url);
  const hit = models.find((m) => {
    const name = m.name.toLowerCase();
    return VISION_HINTS.some((hint) => name.includes(hint));
  });
  return hit ? hit.name : null;
}

export async function getVisionStatus(): Promise<VisionStatus> {
  const model = await detectVisionModel();
  const models = await listModels();
  return {
    available: Boolean(model),
    model,
    ollama: models.length > 0,
    installCommand: 'ollama pull moondream',
  };
}

// ==================== IMAGE INPUT ====================

async function readImageBase64(filePath: string): Promise<string | null> {
  try {
    const stat = await fs.stat(filePath);
    // Very large pictures are slow to send and add nothing to the answer.
    if (stat.size > 25 * 1024 * 1024) return null;
    const buf = await fs.readFile(filePath);
    return buf.toString('base64');
  } catch {
    return null;
  }
}

/**
 * Take one frame from a video. Chromium decodes the video, so no ffmpeg is needed.
 * Formats Chromium cannot decode (mkv, avi, wmv) return null.
 */
async function grabVideoFrame(filePath: string): Promise<string | null> {
  let win: BrowserWindow | null = null;
  try {
    win = new BrowserWindow({
      show: false,
      width: 640,
      height: 480,
      webPreferences: { offscreen: true, webSecurity: false, backgroundThrottling: false },
    });
    const fileUrl = pathToFileURL(filePath).href;
    const html = `<!doctype html><html><body style="margin:0;background:#000">` +
      `<video id="v" src="${fileUrl}" muted playsinline preload="auto"></video></body></html>`;
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));

    const dataUrl = await win.webContents.executeJavaScript(`new Promise((resolve) => {
      const v = document.getElementById('v');
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        try {
          if (!ok || !v.videoWidth) return resolve(null);
          const w = Math.min(v.videoWidth, 768);
          const h = Math.round(v.videoHeight * (w / v.videoWidth));
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(v, 0, 0, w, h);
          resolve(c.toDataURL('image/jpeg', 0.82));
        } catch (e) { resolve(null); }
      };
      v.addEventListener('loadeddata', () => {
        try { v.currentTime = Math.min(1.5, (v.duration || 3) / 3); } catch (e) { finish(true); }
      });
      v.addEventListener('seeked', () => finish(true));
      v.addEventListener('error', () => finish(false));
      setTimeout(() => finish(v.readyState >= 2), 12000);
    })`, true);

    if (!dataUrl || typeof dataUrl !== 'string') return null;
    const comma = dataUrl.indexOf(',');
    return comma >= 0 ? dataUrl.slice(comma + 1) : null;
  } catch {
    return null;
  } finally {
    try { win?.destroy(); } catch {}
  }
}

// ==================== ASK THE MODEL ====================

// Vision models are trained on English, so the question is always in English.
// A short caption is taken first, then the key words become the name and are
// translated into the user's language.
const CAPTION_PROMPT = 'Describe this image.';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'into', 'onto', 'over', 'under', 'near',
  'image', 'photo', 'picture', 'photograph', 'frame', 'video', 'features', 'feature', 'shows',
  'show', 'showing', 'contains', 'contain', 'including', 'includes', 'include', 'various',
  'several', 'some', 'there', 'are', 'was', 'were', 'has', 'have', 'had', 'its', 'their',
  'such', 'like', 'appears', 'appear', 'seen', 'view', 'background', 'foreground', 'left',
  'right', 'front', 'top', 'bottom', 'side', 'also', 'which', 'while', 'being', 'very',
  'filled', 'arranged', 'way', 'suggests', 'suggest', 'others', 'other', 'background', 'outline',
]);

/** Pick a few key words from an English caption and turn them into a file name. */
export function captionToName(caption: string): string {
  if (!caption) return '';
  const words = caption.toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(Boolean);
  const picked: string[] = [];
  for (const word of words) {
    if (word.length < 3 || STOP_WORDS.has(word)) continue;
    if (!picked.includes(word)) picked.push(word);
    if (picked.length >= 3) break;
  }
  if (picked.length === 0) return '';
  return cleanModelName(picked.join('_'));
}

async function describeImage(base64: string, model: string, isVideo: boolean): Promise<string> {
  const config = loadConfig();
  const res = await fetch(`${config.url}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: isVideo ? 'Describe this image, which is a frame from a video.' : CAPTION_PROMPT,
      images: [base64],
      stream: false,
      options: { temperature: 0.2, num_predict: 60, top_p: 0.9 },
    }),
    signal: AbortSignal.timeout(180000),
  });
  if (!res.ok) throw new Error(`Ollama error: ${res.status}`);
  const data = await res.json() as { response?: string };
  return data.response || '';
}

/** Turn the model answer into a safe file name. */
export function cleanModelName(raw: string): string {
  if (!raw) return '';
  let text = raw.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) || '';
  text = text.replace(/^(название|имя|файл|name|filename|title)\s*[:\-—]\s*/i, '');
  text = text.replace(/^["'«»`*#\s]+|["'«»`*.\s]+$/g, '');
  text = text.replace(/\.[a-z0-9]{2,5}$/i, '');
  text = text.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ');
  text = text.replace(/[.,;:!?]+/g, '');
  text = text.replace(/\s+/g, '_').replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '');
  if (text.length > 60) text = text.slice(0, 60).replace(/_+$/, '');
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ==================== FALLBACK NAME ====================

function buildDateName(isVideo: boolean, ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
  return `${isVideo ? 'Видео' : 'Фото'}_${stamp}`;
}

// ==================== MAIN ====================

export interface MediaNameResult {
  name: string;
  /** Where the name came from: a vision model, text on the picture, or the file date. */
  source: 'vision' | 'ocr' | 'date';
}

/**
 * Build a name for a photo or a video from its content.
 * Uses a local vision model when one is installed, then text on the picture, then the date.
 */
export async function suggestMediaName(filePath: string, lang = 'ru'): Promise<MediaNameResult> {
  const ext = path.extname(filePath);
  const isVideo = isVideoFile(filePath);

  let modifiedMs = Date.now();
  try { modifiedMs = (await fs.stat(filePath)).mtimeMs; } catch {}

  const model = await detectVisionModel();
  if (model) {
    const base64 = isVideo ? await grabVideoFrame(filePath) : await readImageBase64(filePath);
    if (base64) {
      try {
        const rawName = captionToName(await describeImage(base64, model, isVideo));
        if (rawName.length >= 3) {
          let name = rawName;
          if (lang !== 'en') {
            try {
              const translated = await translateFileName(`${rawName}.png`, lang);
              if (translated.changed) name = translated.name.replace(/\.png$/i, '');
            } catch {}
          }
          return { name, source: 'vision' };
        }
      } catch (err) {
        console.error('[Vision] Model failed:', err);
      }
    }
  }

  // No vision model, or it could not read the file: use text on the picture.
  if (!isVideo) {
    try {
      const text = await ocrImage(filePath);
      if (text && text.trim().length >= 5) {
        const smart = generateSmartName(text, ext, path.basename(filePath), { addType: false });
        if (smart && smart.length >= 3) return { name: smart, source: 'ocr' };
      }
    } catch {}
  }

  return { name: buildDateName(isVideo, modifiedMs), source: 'date' };
}

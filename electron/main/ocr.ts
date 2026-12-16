import Tesseract from 'tesseract.js';
import fs from 'fs/promises';
import path from 'path';

// OCR languages supported by tesseract.js
const SUPPORTED_LANGS = ['rus', 'eng', 'deu', 'fra', 'spa'];

// Cache for worker instances
let worker: Tesseract.Worker | null = null;
let workerReady = false;

async function getWorker(langs: string[] = ['rus', 'eng']): Promise<Tesseract.Worker> {
  if (worker && workerReady) return worker;

  try {
    worker = await Tesseract.createWorker(langs.join('+'));
    workerReady = true;
    return worker;
  } catch (err) {
    console.error('[OCR] Failed to create worker:', err);
    throw err;
  }
}

// Terminate worker (call on app quit)
export async function terminateOcrWorker(): Promise<void> {
  if (worker) {
    try {
      await worker.terminate();
    } catch {}
    worker = null;
    workerReady = false;
  }
}

// Perform OCR on an image file
export async function ocrImage(
  filePath: string,
  langs: string[] = ['rus', 'eng']
): Promise<string> {
  try {
    // Verify file exists and is readable
    await fs.access(filePath);

    const w = await getWorker(langs);
    const { data } = await w.recognize(filePath);
    return data.text || '';
  } catch (err) {
    console.error('[OCR] Failed to process:', filePath, err);
    return '';
  }
}

// Perform OCR on a buffer (e.g., from PDF pages)
export async function ocrBuffer(
  buffer: Buffer,
  langs: string[] = ['rus', 'eng']
): Promise<string> {
  try {
    const w = await getWorker(langs);
    const { data } = await w.recognize(buffer);
    return data.text || '';
  } catch (err) {
    console.error('[OCR] Failed to process buffer:', err);
    return '';
  }
}

// Check if a file is an image that can be OCR'd
export function isOcrCandidate(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif', '.webp'].includes(ext);
}

// Check if tesseract.js is available
export function isOcrAvailable(): boolean {
  try {
    require.resolve('tesseract.js');
    return true;
  } catch {
    return false;
  }
}

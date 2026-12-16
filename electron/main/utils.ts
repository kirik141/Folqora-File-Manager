import path from 'path';

/**
 * Validate file path to prevent path traversal attacks
 */
export function validatePath(filePath: string): boolean {
  if (!filePath || typeof filePath !== 'string') return false;
  const normalized = path.normalize(filePath);
  // Block path traversal attempts
  if (normalized.includes('..') || normalized.includes('\0')) return false;
  // Block access to critical system directories on Windows
  if (process.platform === 'win32') {
    const lower = normalized.toLowerCase();
    // Block direct writes to Windows system directories
    const blockedDirs = [
      'c:\\windows\\system32\\config',
      'c:\\windows\\system32\\drivers\\etc',
      'c:\\windows\\system32\\catroot2',
      'c:\\windows\\system32\\sru',
      'c:\\windows\\system32\\wbem',
      'c:\\windows\\system32\\spool',
    ];
    for (const dir of blockedDirs) {
      if (lower.startsWith(dir)) return false;
    }
  }
  return true;
}

/**
 * Sanitize user input for file names
 */
export function sanitizeInput(input: string): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[<>:"/\\|?*\x00-\x1f`$&;|]/g, '').trim();
}

/**
 * Send message to all renderer windows
 */
export function sendToRenderer(channel: string, data: unknown): void {
  const { BrowserWindow } = require('electron');
  BrowserWindow.getAllWindows().forEach((win: any) => {
    try { win.webContents.send(channel, data); } catch {}
  });
}

/**
 * Check if path is a directory
 */
export async function isDirectory(dirPath: string): Promise<boolean> {
  const fs = require('fs/promises');
  try {
    const stat = await fs.stat(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}
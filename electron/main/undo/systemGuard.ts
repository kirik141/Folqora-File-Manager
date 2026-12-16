import path from 'path';

const PROTECTED_DIRS_WIN = [
  'C:\\Windows',
  'C:\\Program Files',
  'C:\\Program Files (x86)',
  'C:\\$Recycle.Bin',
  'C:\\System Volume Information',
  'C:\\Recovery',
  'C:\\Boot',
  'C:\\PerfLogs',
];

const PROTECTED_DIRS_UNIX = [
  '/etc',
  '/bin',
  '/sbin',
  '/usr',
  '/boot',
  '/dev',
  '/proc',
  '/sys',
  '/var/log',
  '/root',
];

const PROTECTED_DIRS = process.platform === 'win32' ? PROTECTED_DIRS_WIN : PROTECTED_DIRS_UNIX;

export function isProtectedPath(filePath: string): boolean {
  const normalized = path.resolve(filePath);
  const lower = normalized.toLowerCase();
  return PROTECTED_DIRS.some((dir) => lower.startsWith(dir.toLowerCase()));
}

export function validatePath(filePath: string): boolean {
  const normalized = path.normalize(filePath);
  if (normalized.includes('..') || normalized.includes('\0')) return false;
  if (isProtectedPath(normalized)) return false;
  return true;
}

export function getProtectedDirs(): string[] {
  return [...PROTECTED_DIRS];
}

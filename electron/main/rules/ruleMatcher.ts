// Condition check for a file rule. Pure code, so it can be tested alone.

export interface Rule {
  id: string;
  name: string;
  enabled: boolean;
  sourceFolder: string;
  destFolder: string;
  action: 'move' | 'copy';
  /** Lower-case extensions without the dot. Empty means any file. */
  extensions: string[];
  /** Part of the file name. Empty means any name. */
  nameContains: string;
  /** Minimum age in days. 0 means any age. */
  olderThanDays: number;
  /** Minimum size in megabytes. 0 means any size. */
  minSizeMB: number;
  createdAt: number;
}

export interface FileInfo {
  name: string;
  /** Extension with the dot, lower case. */
  ext: string;
  size: number;
  modified: number;
}

// Files that are still being written by another program.
const PARTIAL_SUFFIXES = ['.tmp', '.part', '.crdownload', '.download', '.~tmp'];

export function isPartialFile(name: string): boolean {
  const lower = name.toLowerCase();
  return PARTIAL_SUFFIXES.some((suffix) => lower.endsWith(suffix)) || lower.startsWith('~$');
}

/**
 * True when the file fits every condition of the rule.
 * Empty conditions are ignored, so a rule with no conditions matches any file.
 */
export function matchesRule(rule: Rule, file: FileInfo, now = Date.now()): boolean {
  if (!rule.enabled) return false;
  if (isPartialFile(file.name)) return false;

  if (rule.extensions.length > 0) {
    const ext = file.ext.replace(/^\./, '').toLowerCase();
    if (!rule.extensions.includes(ext)) return false;
  }

  const needle = rule.nameContains.trim().toLowerCase();
  if (needle && !file.name.toLowerCase().includes(needle)) return false;

  if (rule.olderThanDays > 0) {
    const ageMs = now - file.modified;
    if (ageMs < rule.olderThanDays * 24 * 60 * 60 * 1000) return false;
  }

  if (rule.minSizeMB > 0) {
    if (file.size < rule.minSizeMB * 1024 * 1024) return false;
  }

  return true;
}

/** Suggests the destination name and adds "(2)", "(3)" when it is taken. */
export function uniqueName(name: string, taken: Set<string>): string {
  if (!taken.has(name.toLowerCase())) return name;

  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let counter = 2;
  while (taken.has(`${base} (${counter})${ext}`.toLowerCase())) counter++;
  return `${base} (${counter})${ext}`;
}

/** Parses "pdf, jpg , .png" into ['pdf','jpg','png']. */
export function parseExtensions(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/[,\s;]+/)) {
    const clean = part.trim().replace(/^\./, '').toLowerCase();
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out;
}

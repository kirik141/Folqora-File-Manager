// Pure comparison logic for the folder-compare feature.
// No Electron imports here, so this module can be unit-tested directly.

export type CompareReason = 'size' | 'date' | 'hash';
export type CompareStatus = 'same' | 'different' | 'leftOnly' | 'rightOnly';

export interface CompareFileMeta {
  size: number;
  modified: number;
  hash?: string;
}

export interface CompareOptions {
  bySize: boolean;
  byDate: boolean;
  byHash: boolean;
}

export interface CompareRow {
  relativePath: string;
  status: CompareStatus;
  reasons: CompareReason[];
  left?: CompareFileMeta;
  right?: CompareFileMeta;
}

export interface CompareSummary {
  total: number;
  same: number;
  different: number;
  leftOnly: number;
  rightOnly: number;
  leftSize: number;
  rightSize: number;
}

// File systems store timestamps with different precision (FAT: 2 s, exFAT: 10 ms).
// A small tolerance stops identical copies from showing as "changed by date".
export const DATE_TOLERANCE_MS = 2000;

const STATUS_ORDER: Record<CompareStatus, number> = {
  different: 0,
  leftOnly: 1,
  rightOnly: 2,
  same: 3,
};

/**
 * Compare two folder snapshots. Keys are relative paths with '/' separators.
 */
export function buildDiff(
  left: Record<string, CompareFileMeta>,
  right: Record<string, CompareFileMeta>,
  options: CompareOptions,
): CompareRow[] {
  const paths = new Set<string>([...Object.keys(left), ...Object.keys(right)]);
  const rows: CompareRow[] = [];

  for (const relativePath of paths) {
    const l = left[relativePath];
    const r = right[relativePath];

    if (l && !r) {
      rows.push({ relativePath, status: 'leftOnly', reasons: [], left: l });
      continue;
    }
    if (!l && r) {
      rows.push({ relativePath, status: 'rightOnly', reasons: [], right: r });
      continue;
    }
    if (!l || !r) continue;

    const reasons: CompareReason[] = [];

    if (l.size !== r.size) {
      // Different sizes always mean different content. Report it when the user
      // asked for size or hash comparison, so the checkbox stays meaningful.
      if (options.bySize || options.byHash) reasons.push('size');
    } else if (options.byHash && l.hash && r.hash && l.hash !== r.hash) {
      reasons.push('hash');
    }

    if (options.byDate && Math.abs(l.modified - r.modified) > DATE_TOLERANCE_MS) {
      reasons.push('date');
    }

    rows.push({
      relativePath,
      status: reasons.length > 0 ? 'different' : 'same',
      reasons,
      left: l,
      right: r,
    });
  }

  rows.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.relativePath.localeCompare(b.relativePath));
  return rows;
}

export function summarize(rows: CompareRow[]): CompareSummary {
  const summary: CompareSummary = {
    total: rows.length,
    same: 0,
    different: 0,
    leftOnly: 0,
    rightOnly: 0,
    leftSize: 0,
    rightSize: 0,
  };

  for (const row of rows) {
    summary[row.status] += 1;
    summary.leftSize += row.left?.size ?? 0;
    summary.rightSize += row.right?.size ?? 0;
  }

  return summary;
}

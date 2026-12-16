export interface SearchFilters {
  fileTypes?: string[];
  dateFrom?: string;
  dateTo?: string;
  sizeMin?: number;
  sizeMax?: number;
  location?: string;
}

export function applyFilters<T extends { extension: string; modified: number; size: number; path: string }>(
  results: T[],
  filters: SearchFilters
): T[] {
  let filtered = results;

  if (filters.fileTypes && filters.fileTypes.length > 0) {
    const types = new Set(filters.fileTypes.map((t) => t.toLowerCase()));
    filtered = filtered.filter((r) => types.has(r.extension.toLowerCase()));
  }

  if (filters.dateFrom) {
    const from = new Date(filters.dateFrom).getTime();
    filtered = filtered.filter((r) => r.modified >= from);
  }

  if (filters.dateTo) {
    const to = new Date(filters.dateTo).getTime();
    filtered = filtered.filter((r) => r.modified <= to);
  }

  if (filters.sizeMin !== undefined) {
    filtered = filtered.filter((r) => r.size >= filters.sizeMin!);
  }

  if (filters.sizeMax !== undefined) {
    filtered = filtered.filter((r) => r.size <= filters.sizeMax!);
  }

  if (filters.location) {
    const loc = filters.location.toLowerCase();
    filtered = filtered.filter((r) => r.path.toLowerCase().includes(loc));
  }

  return filtered;
}

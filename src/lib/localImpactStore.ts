export interface LocalImpactStats {
  filesProcessed: number;
  totalBytesProcessed: number;
  lastToolId: string | null;
  updatedAt: number;
}

const STORAGE_KEY = 'image_solutions_impact_v1';
export const IMPACT_EVENT = 'image-solutions:impact-updated';

const EMPTY_STATS: LocalImpactStats = {
  filesProcessed: 0,
  totalBytesProcessed: 0,
  lastToolId: null,
  updatedAt: 0,
};

export function readLocalImpact(): LocalImpactStats {
  if (typeof window === 'undefined') return EMPTY_STATS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATS;
    const parsed = JSON.parse(raw) as Partial<LocalImpactStats>;
    return {
      filesProcessed:
        typeof parsed.filesProcessed === 'number' && Number.isFinite(parsed.filesProcessed)
          ? Math.max(0, Math.floor(parsed.filesProcessed))
          : 0,
      totalBytesProcessed:
        typeof parsed.totalBytesProcessed === 'number' && Number.isFinite(parsed.totalBytesProcessed)
          ? Math.max(0, parsed.totalBytesProcessed)
          : 0,
      lastToolId: typeof parsed.lastToolId === 'string' ? parsed.lastToolId : null,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return EMPTY_STATS;
  }
}

export function incrementLocalImpact(bytes: number, toolId: string): LocalImpactStats {
  const current = readLocalImpact();
  const next: LocalImpactStats = {
    filesProcessed: current.filesProcessed + 1,
    totalBytesProcessed: current.totalBytesProcessed + Math.max(0, bytes),
    lastToolId: toolId,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
    window.dispatchEvent(new CustomEvent<LocalImpactStats>(IMPACT_EVENT, { detail: next }));
  }
  return next;
}

export function resetLocalImpact(): LocalImpactStats {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<LocalImpactStats>(IMPACT_EVENT, { detail: EMPTY_STATS }));
  }
  return EMPTY_STATS;
}

export function formatImpactBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

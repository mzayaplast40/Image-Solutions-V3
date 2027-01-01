import { LAMA_MODEL_SPEC, type LamaModelSpec } from './types';

export type LamaModelProbe =
  | { state: 'cached'; sizeBytes: number; spec: LamaModelSpec }
  | { state: 'available'; sizeBytes: number | null; spec: LamaModelSpec }
  | { state: 'missing'; spec: LamaModelSpec }
  | { state: 'error'; message: string; spec: LamaModelSpec };

export interface DownloadLamaProgress {
  loadedBytes: number;
  totalBytes: number | null;
  percent: number;
}

function hasCacheApi(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

/**
 * Probes Cache API and same-origin HEAD for LaMa fp32 weights. Zero external CDN calls.
 */
export async function probeLamaModel(): Promise<LamaModelProbe> {
  const spec = LAMA_MODEL_SPEC;

  if (hasCacheApi()) {
    try {
      const cache = await caches.open(spec.cacheName);
      const cached = await cache.match(spec.modelUrl);
      if (cached) {
        const cl = cached.headers.get('content-length');
        const sizeBytes = cl ? parseInt(cl, 10) : (await cached.clone().arrayBuffer()).byteLength;
        return { state: 'cached', sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0, spec };
      }
    } catch {
      // Cache unavailable — fall through to HEAD probe
    }
  }

  try {
    const res = await fetch(spec.modelUrl, { method: 'HEAD', cache: 'no-store' });
    const ct = res.headers.get('content-type') ?? '';
    if (!res.ok || ct.includes('text/html')) {
      return { state: 'missing', spec };
    }
    const cl = res.headers.get('content-length');
    const sizeBytes = cl ? parseInt(cl, 10) : null;
    return {
      state: 'available',
      sizeBytes: sizeBytes !== null && Number.isFinite(sizeBytes) && sizeBytes > 0 ? sizeBytes : null,
      spec,
    };
  } catch (err) {
    return {
      state: 'error',
      message: err instanceof Error ? err.message : 'Unable to probe local LaMa model.',
      spec,
    };
  }
}

/**
 * Downloads LaMa fp32 weights from app origin ONLY after user consent and caches offline.
 */
export async function loadAndCacheLamaModel(
  onProgress: (p: DownloadLamaProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const spec = LAMA_MODEL_SPEC;

  if (hasCacheApi()) {
    try {
      const cache = await caches.open(spec.cacheName);
      const cached = await cache.match(spec.modelUrl);
      if (cached) {
        const buf = await cached.arrayBuffer();
        onProgress({ loadedBytes: buf.byteLength, totalBytes: buf.byteLength, percent: 100 });
        return buf;
      }
    } catch {
      // Continue to fetch
    }
  }

  const res = await fetch(spec.modelUrl, { signal, cache: 'no-store' });
  const ct = res.headers.get('content-type') ?? '';
  if (!res.ok || ct.includes('text/html')) {
    throw new Error(`MODEL_MISSING:${spec.requiredFiles.join(', ')}`);
  }

  const cl = res.headers.get('content-length');
  const totalBytes = cl ? parseInt(cl, 10) : null;

  if (!res.body) {
    const buf = await res.arrayBuffer();
    await cacheBuffer(spec.cacheName, spec.modelUrl, buf);
    onProgress({ loadedBytes: buf.byteLength, totalBytes: buf.byteLength, percent: 100 });
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loadedBytes += value.byteLength;
      const percent =
        totalBytes && totalBytes > 0
          ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100))
          : 50;
      onProgress({ loadedBytes, totalBytes, percent });
    }
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  await cacheBuffer(spec.cacheName, spec.modelUrl, merged.buffer);
  onProgress({ loadedBytes, totalBytes: loadedBytes, percent: 100 });
  return merged.buffer;
}

async function cacheBuffer(cacheName: string, url: string, buffer: ArrayBuffer): Promise<void> {
  if (!hasCacheApi()) return;
  try {
    const cache = await caches.open(cacheName);
    const resp = new Response(buffer.slice(0), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buffer.byteLength),
      },
    });
    await cache.put(url, resp);
  } catch {
    // Ignore quota / private browsing restrictions
  }
}

export async function clearLamaModelCache(): Promise<void> {
  if (!hasCacheApi()) return;
  try {
    const cache = await caches.open(LAMA_MODEL_SPEC.cacheName);
    await cache.delete(LAMA_MODEL_SPEC.modelUrl);
  } catch {
    // Ignore
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

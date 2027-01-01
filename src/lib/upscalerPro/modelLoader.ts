import { REALESRGAN_MODEL_SPECS, type ModelSpec } from './types';

export type UpscaleModelProbe =
  | { state: 'cached'; sizeBytes: number; spec: ModelSpec }
  | { state: 'available'; sizeBytes: number | null; spec: ModelSpec }
  | { state: 'missing'; spec: ModelSpec }
  | { state: 'error'; message: string; spec: ModelSpec };

export interface DownloadModelProgress {
  loadedBytes: number;
  totalBytes: number | null;
  percent: number;
}

function hasCacheApi(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

/**
 * Probes same-origin Cache API and HEAD availability for Real-ESRGAN weights.
 * Zero external requests / zero CDN.
 */
export async function probeUpscaleModel(
  modelKey: 'photo' | 'anime' = 'photo'
): Promise<UpscaleModelProbe> {
  const spec = REALESRGAN_MODEL_SPECS[modelKey];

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
      // Cache blocked — fall back to HEAD check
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
      message: err instanceof Error ? err.message : 'Unable to probe local model.',
      spec,
    };
  }
}

/**
 * Loads Real-ESRGAN weights from Cache API or downloads from the app's own origin
 * with progress callback and caches them for offline use. Call ONLY after consent.
 */
export async function loadAndCacheUpscaleModel(
  modelKey: 'photo' | 'anime',
  onProgress: (p: DownloadModelProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const spec = REALESRGAN_MODEL_SPECS[modelKey];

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
      // Continue to same-origin fetch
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
    await cacheModelBuffer(spec.cacheName, spec.modelUrl, buf);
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

  await cacheModelBuffer(spec.cacheName, spec.modelUrl, merged.buffer);
  onProgress({ loadedBytes, totalBytes: loadedBytes, percent: 100 });
  return merged.buffer;
}

async function cacheModelBuffer(
  cacheName: string,
  url: string,
  buffer: ArrayBuffer
): Promise<void> {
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
    // Quota or private mode — continue in memory
  }
}

export async function clearUpscaleModelCache(modelKey: 'photo' | 'anime' = 'photo'): Promise<void> {
  if (!hasCacheApi()) return;
  try {
    const spec = REALESRGAN_MODEL_SPECS[modelKey];
    const cache = await caches.open(spec.cacheName);
    await cache.delete(spec.modelUrl);
  } catch {
    // Ignore storage errors
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

import { BIREFNET_MODEL_CONFIG } from './types';

export type ModelProbeStatus =
  | { state: 'cached'; sizeBytes: number }
  | { state: 'available'; sizeBytes: number | null }
  | { state: 'missing'; requiredFiles: readonly string[]; url: string }
  | { state: 'error'; message: string };

function supportsCacheApi(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

/**
 * Checks whether the MIT-licensed BiRefNet_lite ONNX model is already cached offline
 * or hosted locally under the app's own origin (`public/models/birefnet-lite/model.onnx`).
 * Zero external requests / zero CDN.
 */
export async function probeBestEdgesModel(): Promise<ModelProbeStatus> {
  const url = BIREFNET_MODEL_CONFIG.modelUrl;

  if (supportsCacheApi()) {
    try {
      const cache = await caches.open(BIREFNET_MODEL_CONFIG.cacheName);
      const cached = await cache.match(url);
      if (cached) {
        const lenHeader = cached.headers.get('content-length');
        const sizeBytes = lenHeader ? parseInt(lenHeader, 10) : (await cached.clone().arrayBuffer()).byteLength;
        return { state: 'cached', sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0 };
      }
    } catch {
      // Cache read blocked — fall through to same-origin HEAD check
    }
  }

  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    const contentType = res.headers.get('content-type') ?? '';
    // Guard against SPA fallback returning index.html with 200 OK
    if (!res.ok || contentType.includes('text/html')) {
      return {
        state: 'missing',
        requiredFiles: BIREFNET_MODEL_CONFIG.requiredFiles,
        url,
      };
    }
    const cl = res.headers.get('content-length');
    const sizeBytes = cl ? parseInt(cl, 10) : null;
    return {
      state: 'available',
      sizeBytes: sizeBytes !== null && Number.isFinite(sizeBytes) && sizeBytes > 0 ? sizeBytes : null,
    };
  } catch (err) {
    return {
      state: 'error',
      message: err instanceof Error ? err.message : 'Network error checking local model.',
    };
  }
}

export interface DownloadModelProgress {
  loadedBytes: number;
  totalBytes: number | null;
  percent: number;
}

/**
 * Loads the local origin ONNX model from Cache API if present, otherwise streams it
 * with progress reporting and persists it into Cache API for offline use.
 * Call ONLY after explicit user consent.
 */
export async function loadAndCacheBestEdgesModel(
  onProgress: (p: DownloadModelProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const url = BIREFNET_MODEL_CONFIG.modelUrl;

  // Serve directly from offline cache if available
  if (supportsCacheApi()) {
    try {
      const cache = await caches.open(BIREFNET_MODEL_CONFIG.cacheName);
      const cached = await cache.match(url);
      if (cached) {
        const buf = await cached.arrayBuffer();
        onProgress({ loadedBytes: buf.byteLength, totalBytes: buf.byteLength, percent: 100 });
        return buf;
      }
    } catch {
      // Proceed to same-origin fetch
    }
  }

  const res = await fetch(url, { signal, cache: 'no-store' });
  const contentType = res.headers.get('content-type') ?? '';
  if (!res.ok || contentType.includes('text/html')) {
    throw new Error(
      `MODEL_MISSING:${BIREFNET_MODEL_CONFIG.requiredFiles.join(', ')}`
    );
  }

  const cl = res.headers.get('content-length');
  const totalBytes = cl ? parseInt(cl, 10) : null;

  if (!res.body) {
    const buf = await res.arrayBuffer();
    onProgress({ loadedBytes: buf.byteLength, totalBytes: buf.byteLength, percent: 100 });
    await storeModelInCache(url, buf);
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

  await storeModelInCache(url, merged.buffer);
  onProgress({ loadedBytes, totalBytes: loadedBytes, percent: 100 });
  return merged.buffer;
}

async function storeModelInCache(url: string, buffer: ArrayBuffer): Promise<void> {
  if (!supportsCacheApi()) return;
  try {
    const cache = await caches.open(BIREFNET_MODEL_CONFIG.cacheName);
    const response = new Response(buffer.slice(0), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buffer.byteLength),
      },
    });
    await cache.put(url, response);
  } catch {
    // Quota exceeded or private browsing — model still runs in memory
  }
}

export async function clearBestEdgesModelCache(): Promise<void> {
  if (!supportsCacheApi()) return;
  try {
    await caches.delete(BIREFNET_MODEL_CONFIG.cacheName);
  } catch {
    // Ignore storage errors
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

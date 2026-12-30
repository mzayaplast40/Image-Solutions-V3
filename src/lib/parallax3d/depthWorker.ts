/// <reference lib="webworker" />
import type { DepthWorkerRequest, DepthWorkerResponse } from './parallaxTypes.ts';
import { DEPTH_MODEL_REQUIRED_FILES } from './parallaxTypes.ts';

const CACHE_NAME = 'depth-anything-v2-cache-v1';

interface PipelineTensorLike {
  data: Float32Array | Uint8Array | Uint8ClampedArray;
  width?: number;
  height?: number;
  dims?: number[];
}

interface DepthOutputLike {
  depth?: PipelineTensorLike;
  predicted_depth?: PipelineTensorLike;
}

type DepthPipelineFn = (
  input: unknown,
  options?: Record<string, unknown>
) => Promise<DepthOutputLike>;

let cachedPipeline: DepthPipelineFn | null = null;
let cachedBackend: 'webgpu' | 'wasm' | null = null;

function post(msg: DepthWorkerResponse, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
  } else {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg);
  }
}

async function ensureLocalModelFiles(
  baseUrl: string,
  requestId: number
): Promise<{ ok: boolean; fromCache: boolean; missing: string[] }> {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const relativeFiles = ['config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx'];
  const missing: string[] = [];
  let fromCache = true;

  const hasCaches = typeof caches !== 'undefined';
  const cache = hasCaches ? await caches.open(CACHE_NAME) : null;

  for (let i = 0; i < relativeFiles.length; i++) {
    const rel = relativeFiles[i];
    const url = `${normalizedBase}${rel}`;

    if (cache) {
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        post({
          type: 'progress',
          requestId,
          stage: 'checking',
          percent: Math.round(((i + 1) / relativeFiles.length) * 35),
        });
        continue;
      }
    }

    fromCache = false;
    try {
      const res = await fetch(url, { method: 'GET', cache: 'no-cache' });
      const contentType = res.headers.get('content-type') ?? '';
      // Vite SPA fallback serves text/html for missing static files!
      if (!res.ok || contentType.includes('text/html')) {
        missing.push(DEPTH_MODEL_REQUIRED_FILES[i] ?? `${normalizedBase}${rel}`);
        continue;
      }

      if (cache) {
        const clone = res.clone();
        await cache.put(url, clone);
      }

      post({
        type: 'progress',
        requestId,
        stage: 'downloading',
        percent: Math.round(((i + 1) / relativeFiles.length) * 55),
      });
    } catch {
      missing.push(DEPTH_MODEL_REQUIRED_FILES[i] ?? `${normalizedBase}${rel}`);
    }
  }

  return { ok: missing.length === 0, fromCache, missing };
}

function normalizeTensorToFloat32(
  output: DepthOutputLike,
  targetW: number,
  targetH: number
): Float32Array {
  const tensor = output.depth ?? output.predicted_depth;
  if (!tensor || !tensor.data) {
    throw new Error('Model returned empty depth tensor.');
  }

  const raw = tensor.data;
  const srcH = tensor.height ?? (tensor.dims && tensor.dims.length >= 2 ? tensor.dims[tensor.dims.length - 2] : targetH);
  const srcW = tensor.width ?? (tensor.dims && tensor.dims.length >= 2 ? tensor.dims[tensor.dims.length - 1] : targetW);

  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const span = Math.max(1e-6, maxV - minV);

  const out = new Float32Array(targetW * targetH);
  const stride = Math.max(1, Math.floor(raw.length / Math.max(1, srcW * srcH)));

  for (let y = 0; y < targetH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / Math.max(1, targetH - 1)) * (srcH - 1)));
    for (let x = 0; x < targetW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / Math.max(1, targetW - 1)) * (srcW - 1)));
      const srcIdx = (sy * srcW + sx) * stride;
      const val = raw[Math.min(raw.length - 1, srcIdx)];
      out[y * targetW + x] = (val - minV) / span;
    }
  }
  return out;
}

async function loadTransformersPipeline(
  modelBaseUrl: string,
  preferWebGpu: boolean,
  requestId: number
): Promise<{ pipe: DepthPipelineFn; backend: 'webgpu' | 'wasm' }> {
  const canWebGpu =
    preferWebGpu &&
    typeof navigator !== 'undefined' &&
    'gpu' in navigator &&
    Boolean((navigator as unknown as { gpu?: unknown }).gpu);

  const desiredBackend: 'webgpu' | 'wasm' = canWebGpu ? 'webgpu' : 'wasm';
  if (cachedPipeline && cachedBackend === desiredBackend) {
    return { pipe: cachedPipeline, backend: desiredBackend };
  }

  post({
    type: 'progress',
    requestId,
    stage: 'initializing',
    percent: 62,
    backend: desiredBackend,
  });

  const tf = await import('@huggingface/transformers');
  // Strict same-origin / zero-CDN runtime configuration
  tf.env.allowRemoteModels = false;
  tf.env.allowLocalModels = true;
  tf.env.localModelPath = modelBaseUrl.endsWith('/') ? modelBaseUrl.replace(/[^/]+\/$/, '') : '/models/';

  const modelFolder = modelBaseUrl.split('/').filter(Boolean).pop() ?? 'depth-anything-v2-small';
  const createPipe = tf.pipeline as unknown as (
    task: string,
    model: string,
    options: Record<string, unknown>
  ) => Promise<DepthPipelineFn>;

  if (canWebGpu) {
    try {
      const pipe = await createPipe('depth-estimation', modelFolder, {
        device: 'webgpu',
        dtype: 'q8',
      });
      cachedPipeline = pipe;
      cachedBackend = 'webgpu';
      return { pipe, backend: 'webgpu' };
    } catch {
      // Gracefully fall back to WASM when WebGPU adapter/shader fails
    }
  }

  const pipe = await createPipe('depth-estimation', modelFolder, {
    device: 'wasm',
    dtype: 'q8',
  });
  cachedPipeline = pipe;
  cachedBackend = 'wasm';
  return { pipe, backend: 'wasm' };
}

self.onmessage = async (event: MessageEvent<DepthWorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'clear-cache') {
    cachedPipeline = null;
    cachedBackend = null;
    if (typeof caches !== 'undefined') {
      await caches.delete(CACHE_NAME);
    }
    post({ type: 'cache-cleared' });
    return;
  }

  const startMs = performance.now();
  try {
    post({ type: 'progress', requestId: msg.requestId, stage: 'checking', percent: 8 });
    const check = await ensureLocalModelFiles(msg.modelBaseUrl, msg.requestId);
    if (!check.ok) {
      post({
        type: 'missing-model',
        requestId: msg.requestId,
        missingFiles: check.missing,
        baseUrl: msg.modelBaseUrl,
      });
      return;
    }

    const { pipe, backend } = await loadTransformersPipeline(
      msg.modelBaseUrl,
      msg.preferWebGpu,
      msg.requestId
    );

    post({
      type: 'progress',
      requestId: msg.requestId,
      stage: 'inferring',
      percent: 84,
      backend,
    });

    const tf = await import('@huggingface/transformers');
    const rgba = new Uint8ClampedArray(msg.rgbaBuffer);
    const rawImg = new tf.RawImage(rgba, msg.width, msg.height, 4);
    const output = await pipe(rawImg);

    const depth = normalizeTensorToFloat32(output, msg.width, msg.height);
    const depthCopy = new Float32Array(depth);
    const depthBuffer: ArrayBuffer = depthCopy.buffer;
    const elapsedMs = Math.round(performance.now() - startMs);

    post(
      {
        type: 'result',
        requestId: msg.requestId,
        width: msg.width,
        height: msg.height,
        depthBuffer,
        backend,
        elapsedMs,
        fromCache: check.fromCache,
      },
      [depthBuffer]
    );
  } catch (err) {
    post({
      type: 'error',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : 'Depth inference failed',
    });
  }
};

/// <reference lib="webworker" />

import {
  EXTENDED_WHISPER_MODELS,
  WHISPER_REQUIRED_REL_FILES,
  type ExtendedWhisperModelId,
  type TranscriptWord,
  type WhisperLanguageCode,
} from './types.ts';

const WHISPER_CACHE_NAME = 'whisper-asr-models-v1';

export type ExtendedWorkerRequest =
  | {
      type: 'transcribe';
      requestId: number;
      modelId: ExtendedWhisperModelId;
      language: WhisperLanguageCode;
      task: 'transcribe' | 'translate';
      preferWebGpu: boolean;
      initialPrompt?: string;
      audioPcmBuffer: ArrayBuffer;
      sampleRate: number;
    }
  | { type: 'cancel'; requestId: number }
  | { type: 'dispose' };

export type ExtendedWorkerResponse =
  | {
      type: 'progress';
      requestId: number;
      stage: 'checking-cache' | 'downloading-model' | 'initializing' | 'transcribing';
      percent: number;
      backend?: 'webgpu' | 'wasm';
    }
  | {
      type: 'missing-model';
      requestId: number;
      modelId: ExtendedWhisperModelId;
      missingFiles: string[];
    }
  | {
      type: 'result';
      requestId: number;
      words: TranscriptWord[];
      backend: 'webgpu' | 'wasm';
      fromCache: boolean;
    }
  | { type: 'cancelled'; requestId: number }
  | { type: 'error'; requestId: number; message: string };

interface RawChunk {
  text?: string;
  timestamp?: [number | null, number | null];
}

interface RawOut {
  text?: string;
  chunks?: RawChunk[];
}

type AsrPipe = ((audio: Float32Array, opts?: Record<string, unknown>) => Promise<RawOut>) & {
  dispose?: () => Promise<void>;
};

let cachedPipe: AsrPipe | null = null;
let cachedKey = '';
let cancelReqId: number | null = null;

function postMsg(m: ExtendedWorkerResponse): void {
  self.postMessage(m);
}

async function ensureModelFiles(
  modelId: ExtendedWhisperModelId,
  requestId: number
): Promise<{ ok: boolean; fromCache: boolean; missing: string[] }> {
  const spec = EXTENDED_WHISPER_MODELS[modelId];
  const baseUrl = spec.baseUrl.endsWith('/') ? spec.baseUrl : `${spec.baseUrl}/`;
  const cache = typeof caches !== 'undefined' ? await caches.open(WHISPER_CACHE_NAME) : null;
  const missing: string[] = [];
  let fromCache = true;

  for (let i = 0; i < WHISPER_REQUIRED_REL_FILES.length; i++) {
    const rel = WHISPER_REQUIRED_REL_FILES[i];
    const url = `${baseUrl}${rel}`;

    if (cache) {
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        postMsg({
          type: 'progress',
          requestId,
          stage: 'checking-cache',
          percent: Math.round(((i + 1) / WHISPER_REQUIRED_REL_FILES.length) * 20),
        });
        continue;
      }
    }

    fromCache = false;
    try {
      const res = await fetch(url, { method: 'GET', cache: 'no-cache' });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || contentType.includes('text/html')) {
        missing.push(spec.requiredFiles[i] ?? `public/models/${spec.folder}/${rel}`);
        continue;
      }
      if (cache) {
        await cache.put(url, res.clone());
      }
      postMsg({
        type: 'progress',
        requestId,
        stage: 'downloading-model',
        percent: 20 + Math.round(((i + 1) / WHISPER_REQUIRED_REL_FILES.length) * 30),
      });
    } catch {
      missing.push(spec.requiredFiles[i] ?? `public/models/${spec.folder}/${rel}`);
    }
  }

  return { ok: missing.length === 0, fromCache, missing };
}

self.onmessage = async (ev: MessageEvent<ExtendedWorkerRequest>) => {
  const msg = ev.data;
  if (msg.type === 'cancel') {
    cancelReqId = msg.requestId;
    return;
  }
  if (msg.type === 'dispose') {
    await cachedPipe?.dispose?.().catch(() => {});
    cachedPipe = null;
    cachedKey = '';
    return;
  }

  const { requestId, modelId, language, task, preferWebGpu, audioPcmBuffer, sampleRate } = msg;
  cancelReqId = null;

  try {
    const cacheCheck = await ensureModelFiles(modelId, requestId);
    if (!cacheCheck.ok) {
      postMsg({
        type: 'missing-model',
        requestId,
        modelId,
        missingFiles: cacheCheck.missing,
      });
      return;
    }

    if (cancelReqId === requestId) {
      postMsg({ type: 'cancelled', requestId });
      return;
    }

    let hasWebGpu = false;
    if (preferWebGpu && typeof navigator !== 'undefined' && 'gpu' in navigator) {
      try {
        const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown | null> } }).gpu;
        hasWebGpu = Boolean(await gpu?.requestAdapter());
      } catch {
        hasWebGpu = false;
      }
    }

    const backend: 'webgpu' | 'wasm' = hasWebGpu ? 'webgpu' : 'wasm';
    const nextKey = `${modelId}:${backend}`;

    if (!cachedPipe || cachedKey !== nextKey) {
      await cachedPipe?.dispose?.().catch(() => {});
      postMsg({ type: 'progress', requestId, stage: 'initializing', percent: 55, backend });
      const tf = await import('@huggingface/transformers');
      tf.env.allowRemoteModels = false;
      tf.env.allowLocalModels = true;
      tf.env.localModelPath = '/models/';

      const createPipe = tf.pipeline as unknown as (
        t: string,
        m: string,
        o: Record<string, unknown>
      ) => Promise<AsrPipe>;

      const folder = EXTENDED_WHISPER_MODELS[modelId].folder;
      try {
        cachedPipe = await createPipe('automatic-speech-recognition', folder, {
          device: backend,
          dtype: 'q8',
        });
      } catch {
        cachedPipe = await createPipe('automatic-speech-recognition', folder, {
          device: 'wasm',
          dtype: 'q8',
        });
      }
      cachedKey = nextKey;
    }

    postMsg({ type: 'progress', requestId, stage: 'transcribing', percent: 70, backend });

    const pcm = new Float32Array(audioPcmBuffer);
    const pipeOpts: Record<string, unknown> = {
      return_timestamps: 'word',
      task,
    };
    if (language !== 'auto') {
      pipeOpts.language = language;
    }

    const out = await cachedPipe(pcm, pipeOpts);
    if (cancelReqId === requestId) {
      postMsg({ type: 'cancelled', requestId });
      return;
    }

    const words: TranscriptWord[] = [];
    const chunks = Array.isArray(out.chunks) ? out.chunks : [];
    if (chunks.length > 0) {
      chunks.forEach((ch, idx) => {
        const txt = (ch.text ?? '').trim();
        if (!txt) return;
        const s = Math.max(0, ch.timestamp?.[0] ?? 0);
        const e = Math.max(s + 0.12, ch.timestamp?.[1] ?? s + 0.35);
        words.push({
          id: `ext-w-${idx}-${Math.round(s * 1000)}`,
          text: txt,
          start: Number(s.toFixed(3)),
          end: Number(e.toFixed(3)),
          confidence: 0.9,
        });
      });
    } else if (out.text?.trim()) {
      const tokens = out.text.trim().split(/\s+/).filter(Boolean);
      const dur = pcm.length / Math.max(1, sampleRate);
      const step = Math.max(0.15, dur / Math.max(1, tokens.length));
      tokens.forEach((t, idx) => {
        const s = idx * step;
        words.push({
          id: `ext-w-${idx}`,
          text: t,
          start: Number(s.toFixed(3)),
          end: Number(Math.min(dur, s + step).toFixed(3)),
          confidence: 0.82,
        });
      });
    }

    postMsg({
      type: 'result',
      requestId,
      words,
      backend,
      fromCache: cacheCheck.fromCache,
    });
  } catch (err) {
    postMsg({
      type: 'error',
      requestId,
      message: err instanceof Error ? err.message : 'Extended Whisper transcription failed.',
    });
  }
};

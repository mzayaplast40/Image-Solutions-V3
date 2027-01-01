/// <reference lib="webworker" />

import {
  WHISPER_MODEL_SPECS,
  WHISPER_REQUIRED_REL_FILES,
  type ProSubtitleCue,
  type SubtitleWordToken,
  type WhisperModelId,
  type WhisperWorkerRequest,
  type WhisperWorkerResponse,
} from '../lib/subtitleProTypes.ts';

const WHISPER_CACHE_NAME = 'whisper-asr-models-v1';

interface RawWhisperChunk {
  text?: string;
  timestamp?: [number | null, number | null];
}

interface RawWhisperOutput {
  text?: string;
  chunks?: RawWhisperChunk[];
}

type AsrPipelineFn = ((
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<RawWhisperOutput>) & {
  dispose?: () => Promise<void>;
};

let activeModelId: WhisperModelId | null = null;
let activeBackend: 'webgpu' | 'wasm' | null = null;
let activePipe: AsrPipelineFn | null = null;
let activeCancelRequestId: number | null = null;

function post(msg: WhisperWorkerResponse): void {
  self.postMessage(msg);
}

function containsRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/.test(
    text
  );
}

async function ensureWhisperModelCached(
  modelId: WhisperModelId,
  requestId: number
): Promise<{ ok: boolean; fromCache: boolean; missing: string[] }> {
  const spec = WHISPER_MODEL_SPECS[modelId];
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
        post({
          type: 'progress',
          requestId,
          stage: 'checking-cache',
          percent: Math.round(((i + 1) / WHISPER_REQUIRED_REL_FILES.length) * 18),
        });
        continue;
      }
    }

    fromCache = false;
    try {
      const res = await fetch(url, { method: 'GET', cache: 'no-cache' });
      const contentType = res.headers.get('content-type') ?? '';
      // Reject Vite SPA fallback index.html when model weights do not exist locally
      if (!res.ok || contentType.includes('text/html')) {
        missing.push(spec.requiredFiles[i] ?? `public/models/${spec.folder}/${rel}`);
        continue;
      }

      if (cache) {
        await cache.put(url, res.clone());
      }
      post({
        type: 'progress',
        requestId,
        stage: 'downloading-model',
        percent: 18 + Math.round(((i + 1) / WHISPER_REQUIRED_REL_FILES.length) * 22),
      });
    } catch {
      missing.push(spec.requiredFiles[i] ?? `public/models/${spec.folder}/${rel}`);
    }
  }

  return { ok: missing.length === 0, fromCache, missing };
}

async function getWhisperPipeline(
  modelId: WhisperModelId,
  preferWebGpu: boolean,
  requestId: number
): Promise<{ pipe: AsrPipelineFn; backend: 'webgpu' | 'wasm' }> {
  let hasWebGpu = false;
  if (preferWebGpu && typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      const gpuObj = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown | null> } }).gpu;
      const adapter = await gpuObj?.requestAdapter();
      hasWebGpu = Boolean(adapter);
    } catch {
      hasWebGpu = false;
    }
  }

  const targetBackend: 'webgpu' | 'wasm' = hasWebGpu ? 'webgpu' : 'wasm';
  if (activePipe && activeModelId === modelId && activeBackend === targetBackend) {
    return { pipe: activePipe, backend: targetBackend };
  }

  if (activePipe?.dispose) {
    await activePipe.dispose().catch(() => {});
    activePipe = null;
    activeModelId = null;
    activeBackend = null;
  }

  post({
    type: 'progress',
    requestId,
    stage: 'initializing',
    percent: 42,
    backend: targetBackend,
  });

  const tf = await import('@huggingface/transformers');
  tf.env.allowRemoteModels = false;
  tf.env.allowLocalModels = true;
  tf.env.localModelPath = '/models/';

  const createPipe = tf.pipeline as unknown as (
    task: string,
    model: string,
    options: Record<string, unknown>
  ) => Promise<AsrPipelineFn>;

  const folder = WHISPER_MODEL_SPECS[modelId].folder;
  if (hasWebGpu) {
    try {
      const pipe = await createPipe('automatic-speech-recognition', folder, {
        device: 'webgpu',
        dtype: 'q8',
      });
      activePipe = pipe;
      activeModelId = modelId;
      activeBackend = 'webgpu';
      return { pipe, backend: 'webgpu' };
    } catch {
      // Fallback cleanly to WASM backend if WebGPU shader compilation fails
    }
  }

  const wasmPipe = await createPipe('automatic-speech-recognition', folder, {
    device: 'wasm',
    dtype: 'q8',
  });
  activePipe = wasmPipe;
  activeModelId = modelId;
  activeBackend = 'wasm';
  return { pipe: wasmPipe, backend: 'wasm' };
}

function buildCuesFromWords(
  words: SubtitleWordToken[],
  maxCharsPerLine: number,
  maxCueDurationMs: number
): ProSubtitleCue[] {
  if (words.length === 0) return [];
  const cues: ProSubtitleCue[] = [];
  let bucket: SubtitleWordToken[] = [];
  let currentLen = 0;
  const maxCharsTotal = Math.max(24, maxCharsPerLine * 2);

  const flush = () => {
    if (bucket.length === 0) return;
    const rawText = bucket.map((w) => w.text.trim()).join(' ').replace(/\s+/g, ' ').trim();
    if (!rawText) {
      bucket = [];
      currentLen = 0;
      return;
    }
    const startMs = bucket[0].startMs;
    const endMs = Math.max(startMs + 400, bucket[bucket.length - 1].endMs);
    const wrapped = wrapLineSimple(rawText, maxCharsPerLine);
    cues.push({
      id: `cue-${cues.length + 1}-${startMs}`,
      index: cues.length + 1,
      startMs,
      endMs,
      text: wrapped,
      isRtl: containsRtlScript(wrapped),
      words: bucket,
    });
    bucket = [];
    currentLen = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const clean = w.text.trim();
    if (!clean) continue;

    if (bucket.length > 0) {
      const gap = w.startMs - bucket[bucket.length - 1].endMs;
      const span = w.endMs - bucket[0].startMs;
      const prevEndChar = bucket[bucket.length - 1].text.trim().slice(-1);
      const sentenceStop = /[.!?؟。،]/.test(prevEndChar);

      if (
        gap > 650 ||
        span > maxCueDurationMs ||
        currentLen + clean.length + 1 > maxCharsTotal ||
        (sentenceStop && bucket.length >= 3)
      ) {
        flush();
      }
    }

    bucket.push({ text: clean, startMs: w.startMs, endMs: w.endMs });
    currentLen += clean.length + 1;
  }
  flush();

  return cues;
}

function wrapLineSimple(text: string, maxChars: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1 || text.length <= maxChars) return text;

  const line1: string[] = [];
  const line2: string[] = [];
  let len1 = 0;
  const targetHalf = Math.min(maxChars, Math.ceil(text.length / 2));

  for (const w of words) {
    if (len1 + w.length <= targetHalf || line1.length === 0) {
      line1.push(w);
      len1 += w.length + 1;
    } else {
      line2.push(w);
    }
  }
  return line2.length > 0 ? `${line1.join(' ')}\n${line2.join(' ')}` : line1.join(' ');
}

self.onmessage = async (ev: MessageEvent<WhisperWorkerRequest>) => {
  const msg = ev.data;

  if (msg.type === 'cancel') {
    activeCancelRequestId = msg.requestId;
    return;
  }

  if (msg.type === 'clear-cache') {
    if (activePipe?.dispose) {
      await activePipe.dispose().catch(() => {});
    }
    activePipe = null;
    activeModelId = null;
    activeBackend = null;
    if (typeof caches !== 'undefined') {
      await caches.delete(WHISPER_CACHE_NAME);
    }
    post({ type: 'cache-cleared' });
    return;
  }

  if (msg.type === 'dispose') {
    if (activePipe?.dispose) {
      await activePipe.dispose().catch(() => {});
    }
    activePipe = null;
    activeModelId = null;
    activeBackend = null;
    return;
  }

  const {
    requestId,
    modelId,
    language,
    preferWebGpu,
    maxCharsPerLine,
    maxCueDurationMs,
    audioPcmBuffer,
    sampleRate,
  } = msg;

  activeCancelRequestId = null;
  const startMsWall = performance.now();

  try {
    const cacheState = await ensureWhisperModelCached(modelId, requestId);
    if (!cacheState.ok) {
      post({
        type: 'missing-model',
        requestId,
        modelId,
        missingFiles: cacheState.missing,
      });
      return;
    }

    if (activeCancelRequestId === requestId) {
      post({ type: 'cancelled', requestId });
      return;
    }

    const { pipe, backend } = await getWhisperPipeline(modelId, preferWebGpu, requestId);

    const pcm = new Float32Array(audioPcmBuffer);
    const chunkSec = 28;
    const overlapSec = 4;
    const stepSec = chunkSec - overlapSec;
    const chunkSamples = chunkSec * sampleRate;
    const stepSamples = stepSec * sampleRate;
    const totalChunks = Math.max(1, Math.ceil(Math.max(0, pcm.length - overlapSec * sampleRate) / stepSamples));

    const collectedWords: SubtitleWordToken[] = [];
    let lastCommittedEndMs = -1;

    for (let idx = 0; idx < totalChunks; idx++) {
      if (activeCancelRequestId === requestId) {
        post({ type: 'cancelled', requestId });
        return;
      }

      const startSample = idx * stepSamples;
      const endSample = Math.min(pcm.length, startSample + chunkSamples);
      if (endSample - startSample < sampleRate * 0.25 && idx > 0) break;

      const slice = pcm.subarray(startSample, endSample);
      const offsetMs = Math.round((startSample / sampleRate) * 1000);

      post({
        type: 'progress',
        requestId,
        stage: 'transcribing',
        percent: 45 + Math.round(((idx + 0.15) / totalChunks) * 53),
        backend,
        chunkIndex: idx + 1,
        totalChunks,
      });

      const pipeOpts: Record<string, unknown> = {
        return_timestamps: 'word',
        task: 'transcribe',
      };
      if (language !== 'auto') {
        pipeOpts.language = language;
      }

      const out = await pipe(slice, pipeOpts);
      const rawChunks = Array.isArray(out.chunks) ? out.chunks : [];

      if (rawChunks.length > 0) {
        for (const ch of rawChunks) {
          const text = (ch.text ?? '').trim();
          if (!text) continue;
          const t0 = ch.timestamp?.[0] ?? 0;
          const t1 = ch.timestamp?.[1] ?? t0 + 0.35;
          const absStart = Math.max(0, offsetMs + Math.round(t0 * 1000));
          const absEnd = Math.max(absStart + 120, offsetMs + Math.round(t1 * 1000));

          // Deduplicate tokens inside chunk overlap boundary
          if (absStart < lastCommittedEndMs - 180) {
            continue;
          }
          collectedWords.push({ text, startMs: absStart, endMs: absEnd });
          lastCommittedEndMs = Math.max(lastCommittedEndMs, absEnd);
        }
      } else if ((out.text ?? '').trim()) {
        // Fallback when model returns text without word chunks
        const text = (out.text ?? '').trim();
        const words = text.split(/\s+/).filter(Boolean);
        const sliceDurMs = Math.round((slice.length / sampleRate) * 1000);
        const stepWordMs = Math.max(150, Math.floor(sliceDurMs / Math.max(1, words.length)));
        words.forEach((word, wIdx) => {
          const ws = offsetMs + wIdx * stepWordMs;
          const we = Math.min(offsetMs + sliceDurMs, ws + stepWordMs);
          if (ws >= lastCommittedEndMs - 150) {
            collectedWords.push({ text: word, startMs: ws, endMs: Math.max(ws + 120, we) });
            lastCommittedEndMs = Math.max(lastCommittedEndMs, we);
          }
        });
      }
    }

    const cues = buildCuesFromWords(collectedWords, maxCharsPerLine, maxCueDurationMs);
    post({
      type: 'result',
      requestId,
      cues,
      detectedLanguage: language === 'auto' ? 'auto-detected' : language,
      backend,
      fromCache: cacheState.fromCache,
      elapsedMs: Math.round(performance.now() - startMsWall),
    });
  } catch (err) {
    post({
      type: 'error',
      requestId,
      message: err instanceof Error ? err.message : 'Whisper caption generation failed.',
    });
  }
};

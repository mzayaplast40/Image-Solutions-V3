import {
  buildOverlappingChunks,
  detectSpeechRegionsVad,
  stitchTranscriptChunks,
} from './audioPipeline.ts';
import {
  clearPartialTranscriptionState,
  loadPartialTranscriptionState,
  savePartialTranscriptionState,
} from './captionDb.ts';
import {
  EXTENDED_WHISPER_MODELS,
  WHISPER_REQUIRED_REL_FILES,
  type ExtendedWhisperModelId,
  type TranscriptSegment,
  type TranscriptWord,
  type WhisperLanguageCode,
} from './types.ts';
import type {
  WhisperModelId,
  WhisperWorkerRequest,
  WhisperWorkerResponse,
} from '../../lib/subtitleProTypes.ts';
import {
  applyGlossaryTerms,
  assignSpeakersByPauses,
  groupWordsIntoSegments,
} from './transcriptEngine.ts';
import type { ExtendedWorkerRequest, ExtendedWorkerResponse } from './captionExtendedWorker.ts';

const WHISPER_CACHE_NAME = 'whisper-asr-models-v1';

export interface WhisperRunProgress {
  percent: number;
  stage: 'vad' | 'checking-cache' | 'downloading-model' | 'initializing' | 'transcribing';
  chunkIndex: number;
  totalChunks: number;
  etaSec: number | null;
  backend: 'webgpu' | 'wasm';
  partialSegments: TranscriptSegment[];
  realtimeFactor: number | null;
}

export interface WhisperRunParams {
  jobKey: string;
  fileName: string;
  pcm16k: Float32Array;
  modelId: ExtendedWhisperModelId;
  language: WhisperLanguageCode;
  task: 'transcribe' | 'translate';
  preferWebGpu: boolean;
  wordsPerCaption: number;
  glossaryTerms: ReadonlyArray<string>;
  resumeFromChunkIndex?: number;
  signal: AbortSignal;
  onProgress: (p: WhisperRunProgress) => void;
}

export interface WhisperRunOutcome {
  status: 'completed' | 'cancelled' | 'missing-model';
  segments: TranscriptSegment[];
  backend: 'webgpu' | 'wasm';
  fromCache: boolean;
  missingFiles?: string[];
  elapsedMs: number;
}

export async function inspectCachedWhisperModels(): Promise<
  Record<ExtendedWhisperModelId, { cached: boolean; cachedFileCount: number; totalFileCount: number }>
> {
  const result = {} as Record<
    ExtendedWhisperModelId,
    { cached: boolean; cachedFileCount: number; totalFileCount: number }
  >;
  const modelIds = Object.keys(EXTENDED_WHISPER_MODELS) as ExtendedWhisperModelId[];

  if (typeof caches === 'undefined') {
    for (const id of modelIds) {
      result[id] = { cached: false, cachedFileCount: 0, totalFileCount: WHISPER_REQUIRED_REL_FILES.length };
    }
    return result;
  }

  const cache = await caches.open(WHISPER_CACHE_NAME);
  for (const id of modelIds) {
    const spec = EXTENDED_WHISPER_MODELS[id];
    let hits = 0;
    for (const rel of WHISPER_REQUIRED_REL_FILES) {
      const m = await cache.match(`${spec.baseUrl}${rel}`);
      if (m && m.ok) hits++;
    }
    result[id] = {
      cached: hits === WHISPER_REQUIRED_REL_FILES.length,
      cachedFileCount: hits,
      totalFileCount: WHISPER_REQUIRED_REL_FILES.length,
    };
  }
  return result;
}

export async function clearAllCachedWhisperModels(): Promise<void> {
  if (typeof caches !== 'undefined') {
    await caches.delete(WHISPER_CACHE_NAME);
  }
}

export async function detectWebGpuSupport(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) return false;
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown | null> } }).gpu;
    const adapter = await gpu?.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

/**
 * Streams chunked transcription over VAD speech regions using the existing read-only
 * `whisperCaptionWorker.ts` for tiny/base/small transcribe, or `captionExtendedWorker.ts`
 * for whisper-medium / translate-to-English, updating partial transcript + ETA per chunk.
 */
export async function runChunkedLocalWhisper(
  params: WhisperRunParams
): Promise<WhisperRunOutcome> {
  const wallStart = performance.now();
  const hasGpu = params.preferWebGpu ? await detectWebGpuSupport() : false;
  let activeBackend: 'webgpu' | 'wasm' = hasGpu ? 'webgpu' : 'wasm';
  let anyFromCache = true;

  params.onProgress({
    percent: 3,
    stage: 'vad',
    chunkIndex: 0,
    totalChunks: 1,
    etaSec: null,
    backend: activeBackend,
    partialSegments: [],
    realtimeFactor: null,
  });

  const speechRegions = detectSpeechRegionsVad(params.pcm16k, 16000);
  const chunks = buildOverlappingChunks(params.pcm16k, 16000, speechRegions, 30, 3);
  if (chunks.length === 0) {
    return {
      status: 'completed',
      segments: [],
      backend: activeBackend,
      fromCache: true,
      elapsedMs: Math.round(performance.now() - wallStart),
    };
  }

  // Check IndexedDB for resumable progress if requested
  const savedPartial =
    params.resumeFromChunkIndex && params.resumeFromChunkIndex > 0
      ? await loadPartialTranscriptionState(params.jobKey)
      : null;

  const startChunkIdx =
    savedPartial && savedPartial.modelId === params.modelId
      ? Math.min(chunks.length, savedPartial.completedChunkIndex)
      : 0;

  const accumulatedWords: TranscriptWord[] = savedPartial?.words ? [...savedPartial.words] : [];
  const useReadOnlyBaseWorker =
    params.modelId !== 'whisper-medium' && params.task === 'transcribe';

  const worker = useReadOnlyBaseWorker
    ? new Worker(new URL('../../workers/whisperCaptionWorker.ts', import.meta.url), {
        type: 'module',
      })
    : new Worker(new URL('./captionExtendedWorker.ts', import.meta.url), {
        type: 'module',
      });

  const cleanupWorker = () => {
    try {
      worker.postMessage({ type: 'dispose' });
    } catch {
      // ignore
    }
    worker.terminate();
  };

  let currentRequestId = 0;
  const onAbort = () => {
    try {
      worker.postMessage({ type: 'cancel', requestId: currentRequestId });
    } catch {
      // ignore
    }
  };
  params.signal.addEventListener('abort', onAbort);

  const chunkDurationsMs: number[] = [];

  try {
    for (let i = startChunkIdx; i < chunks.length; i++) {
      if (params.signal.aborted) {
        return {
          status: 'cancelled',
          segments: buildFormattedSegments(accumulatedWords, params.wordsPerCaption, params.glossaryTerms),
          backend: activeBackend,
          fromCache: anyFromCache,
          elapsedMs: Math.round(performance.now() - wallStart),
        };
      }

      const chunk = chunks[i];
      const chunkWallStart = performance.now();
      currentRequestId = Date.now() + i;
      const pcmBuffer = chunk.pcm16k.buffer.slice(0) as ArrayBuffer;

      const chunkResult = await new Promise<
        | { kind: 'ok'; words: TranscriptWord[]; backend: 'webgpu' | 'wasm'; fromCache: boolean }
        | { kind: 'cancelled' }
        | { kind: 'missing-model'; missingFiles: string[] }
      >((resolve, reject) => {
        if (useReadOnlyBaseWorker) {
          worker.onmessage = (ev: MessageEvent<WhisperWorkerResponse>) => {
            const d = ev.data;
            if (d.type === 'progress') {
              activeBackend = d.backend ?? activeBackend;
              const basePct = (i / chunks.length) * 100;
              const withinPct = (d.percent / 100) * (100 / chunks.length);
              params.onProgress({
                percent: Math.min(99, Math.round(basePct + withinPct)),
                stage: d.stage,
                chunkIndex: i + 1,
                totalChunks: chunks.length,
                etaSec: computeEtaSec(chunkDurationsMs, chunks.length - i),
                backend: activeBackend,
                partialSegments: buildFormattedSegments(
                  accumulatedWords,
                  params.wordsPerCaption,
                  params.glossaryTerms
                ),
                realtimeFactor: computeRtf(chunkDurationsMs, 30),
              });
            } else if (d.type === 'missing-model') {
              resolve({ kind: 'missing-model', missingFiles: d.missingFiles });
            } else if (d.type === 'cancelled') {
              resolve({ kind: 'cancelled' });
            } else if (d.type === 'error') {
              reject(new Error(d.message));
            } else if (d.type === 'result') {
              const mapped: TranscriptWord[] = [];
              for (const cue of d.cues) {
                const cueWords = cue.words ?? [];
                for (const w of cueWords) {
                  mapped.push({
                    id: `w-${i}-${mapped.length}`,
                    text: w.text,
                    start: Number((chunk.startSec + w.startMs / 1000).toFixed(3)),
                    end: Number((chunk.startSec + w.endMs / 1000).toFixed(3)),
                    confidence: 0.92,
                  });
                }
              }
              resolve({
                kind: 'ok',
                words: mapped,
                backend: d.backend,
                fromCache: d.fromCache,
              });
            }
          };

          const req: WhisperWorkerRequest = {
            type: 'transcribe',
            requestId: currentRequestId,
            modelId: params.modelId as WhisperModelId,
            language: params.language,
            preferWebGpu: params.preferWebGpu,
            maxCharsPerLine: 42,
            maxCueDurationMs: 4200,
            audioPcmBuffer: pcmBuffer,
            sampleRate: 16000,
          };
          worker.postMessage(req, [pcmBuffer]);
        } else {
          worker.onmessage = (ev: MessageEvent<ExtendedWorkerResponse>) => {
            const d = ev.data;
            if (d.type === 'progress') {
              activeBackend = d.backend ?? activeBackend;
              const basePct = (i / chunks.length) * 100;
              const withinPct = (d.percent / 100) * (100 / chunks.length);
              params.onProgress({
                percent: Math.min(99, Math.round(basePct + withinPct)),
                stage: d.stage,
                chunkIndex: i + 1,
                totalChunks: chunks.length,
                etaSec: computeEtaSec(chunkDurationsMs, chunks.length - i),
                backend: activeBackend,
                partialSegments: buildFormattedSegments(
                  accumulatedWords,
                  params.wordsPerCaption,
                  params.glossaryTerms
                ),
                realtimeFactor: computeRtf(chunkDurationsMs, 30),
              });
            } else if (d.type === 'missing-model') {
              resolve({ kind: 'missing-model', missingFiles: d.missingFiles });
            } else if (d.type === 'cancelled') {
              resolve({ kind: 'cancelled' });
            } else if (d.type === 'error') {
              reject(new Error(d.message));
            } else if (d.type === 'result') {
              const offsetWords = d.words.map((w) => ({
                ...w,
                start: Number((chunk.startSec + w.start).toFixed(3)),
                end: Number((chunk.startSec + w.end).toFixed(3)),
              }));
              resolve({
                kind: 'ok',
                words: offsetWords,
                backend: d.backend,
                fromCache: d.fromCache,
              });
            }
          };

          const req: ExtendedWorkerRequest = {
            type: 'transcribe',
            requestId: currentRequestId,
            modelId: params.modelId,
            language: params.language,
            task: params.task,
            preferWebGpu: params.preferWebGpu,
            audioPcmBuffer: pcmBuffer,
            sampleRate: 16000,
          };
          worker.postMessage(req, [pcmBuffer]);
        }

        worker.onerror = () => reject(new Error('Whisper worker crashed while processing audio.'));
      });

      if (chunkResult.kind === 'missing-model') {
        return {
          status: 'missing-model',
          segments: [],
          backend: activeBackend,
          fromCache: false,
          missingFiles: chunkResult.missingFiles,
          elapsedMs: Math.round(performance.now() - wallStart),
        };
      }

      if (chunkResult.kind === 'cancelled') {
        return {
          status: 'cancelled',
          segments: buildFormattedSegments(accumulatedWords, params.wordsPerCaption, params.glossaryTerms),
          backend: activeBackend,
          fromCache: anyFromCache,
          elapsedMs: Math.round(performance.now() - wallStart),
        };
      }

      activeBackend = chunkResult.backend;
      if (!chunkResult.fromCache) anyFromCache = false;
      chunkDurationsMs.push(performance.now() - chunkWallStart);

      const merged = stitchTranscriptChunks([
        {
          keepStartSec: 0,
          keepEndSec: Number.POSITIVE_INFINITY,
          words: accumulatedWords,
        },
        {
          keepStartSec: chunk.keepStartSec,
          keepEndSec: chunk.keepEndSec,
          words: chunkResult.words,
        },
      ]);

      accumulatedWords.length = 0;
      accumulatedWords.push(...merged);

      await savePartialTranscriptionState({
        jobKey: params.jobKey,
        fileName: params.fileName,
        modelId: params.modelId,
        language: params.language,
        completedChunkIndex: i + 1,
        totalChunks: chunks.length,
        words: accumulatedWords,
        updatedAt: new Date().toISOString(),
      });

      params.onProgress({
        percent: Math.round(((i + 1) / chunks.length) * 100),
        stage: 'transcribing',
        chunkIndex: i + 1,
        totalChunks: chunks.length,
        etaSec: computeEtaSec(chunkDurationsMs, chunks.length - (i + 1)),
        backend: activeBackend,
        partialSegments: buildFormattedSegments(
          accumulatedWords,
          params.wordsPerCaption,
          params.glossaryTerms
        ),
        realtimeFactor: computeRtf(chunkDurationsMs, chunk.endSec - chunk.startSec),
      });
    }

    await clearPartialTranscriptionState(params.jobKey);
    return {
      status: 'completed',
      segments: buildFormattedSegments(accumulatedWords, params.wordsPerCaption, params.glossaryTerms),
      backend: activeBackend,
      fromCache: anyFromCache,
      elapsedMs: Math.round(performance.now() - wallStart),
    };
  } finally {
    params.signal.removeEventListener('abort', onAbort);
    cleanupWorker();
  }
}

function buildFormattedSegments(
  words: ReadonlyArray<TranscriptWord>,
  wordsPerCaption: number,
  glossaryTerms: ReadonlyArray<string>
): TranscriptSegment[] {
  const grouped = groupWordsIntoSegments(words, Math.max(3, wordsPerCaption * 2), 4.2);
  const withSpeakers = assignSpeakersByPauses(grouped);
  return applyGlossaryTerms(withSpeakers, glossaryTerms);
}

function computeEtaSec(chunkDurationsMs: ReadonlyArray<number>, remainingChunks: number): number | null {
  if (chunkDurationsMs.length === 0 || remainingChunks <= 0) return 0;
  const avgMs = chunkDurationsMs.reduce((a, b) => a + b, 0) / chunkDurationsMs.length;
  return Math.max(1, Math.round((avgMs * remainingChunks) / 1000));
}

function computeRtf(chunkDurationsMs: ReadonlyArray<number>, chunkAudioSec: number): number | null {
  if (chunkDurationsMs.length === 0 || chunkAudioSec <= 0) return null;
  const lastSec = chunkDurationsMs[chunkDurationsMs.length - 1] / 1000;
  return Number((chunkAudioSec / Math.max(0.05, lastSec)).toFixed(1));
}

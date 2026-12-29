/**
 * Video export pipeline for Before & After Reveal Studio.
 *
 * Preferred path: WebCodecs (VideoEncoder + AudioEncoder) + OffscreenCanvas Worker
 * + dynamically imported `mediabunny` muxer (MP4 H.264+AAC or WebM VP9+Opus).
 * Fallback path: canvas.captureStream(fps) + MediaRecorder (real-time export).
 */

import {
  getOutputDimensions,
  renderFrame,
  type RevealRenderState,
} from './beforeAfterRevealEngine.ts';
import {
  renderSoundtrackOffline,
  type AudioHookEvent,
} from './beforeAfterAudioEngine.ts';

export type ExportContainerFormat = 'mp4' | 'webm';

export interface ExportCapabilities {
  hasWebCodecsVideo: boolean;
  hasWebCodecsAudio: boolean;
  hasOffscreenCanvas2D: boolean;
  hasMediaRecorder: boolean;
  supportedMp4AvcCodec: string | null;
  supportedWebmVp9Codec: string | null;
  supportedMp4AacCodec: string | null;
  supportedWebmOpusCodec: string | null;
  preferredFallbackMime: string | null;
}

export interface VideoExportProgress {
  fraction: number; // 0..1
  currentFrame: number;
  totalFrames: number;
  etaSec: number;
  mode: 'webcodecs-worker' | 'webcodecs-main' | 'mediarecorder-realtime';
  container: ExportContainerFormat;
}

export interface VideoExportResult {
  blob: Blob;
  mimeType: string;
  extension: ExportContainerFormat;
  mode: 'webcodecs-worker' | 'webcodecs-main' | 'mediarecorder-realtime';
  width: number;
  height: number;
  durationSec: number;
  hasAudio: boolean;
}

const AVC_CANDIDATES = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'] as const;
const VP9_CANDIDATES = ['vp09.00.10.08', 'vp09.00.31.08'] as const;

function pickMediaRecorderMime(): { mime: string; container: ExportContainerFormat } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const isSafari =
    typeof navigator !== 'undefined' &&
    /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
  const candidates: Array<{ mime: string; container: ExportContainerFormat }> = isSafari
    ? [
        { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', container: 'mp4' },
        { mime: 'video/mp4', container: 'mp4' },
        { mime: 'video/webm;codecs=vp9,opus', container: 'webm' },
        { mime: 'video/webm', container: 'webm' },
      ]
    : [
        { mime: 'video/webm;codecs=vp9,opus', container: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', container: 'webm' },
        { mime: 'video/webm', container: 'webm' },
        { mime: 'video/mp4', container: 'mp4' },
      ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return null;
}

function testOffscreenCanvas2D(): boolean {
  if (typeof OffscreenCanvas === 'undefined') return false;
  try {
    const test = new OffscreenCanvas(4, 4);
    return Boolean(test.getContext('2d'));
  } catch {
    return false;
  }
}

export async function detectExportCapabilities(
  width = 1080,
  height = 1920,
  fps: 30 | 60 = 60
): Promise<ExportCapabilities> {
  const hasWebCodecsVideo =
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  const hasWebCodecsAudio =
    typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined';
  const hasOffscreenCanvas2D = testOffscreenCanvas2D();
  const fallback = pickMediaRecorderMime();
  const bitrate = width >= 1080 ? (fps === 60 ? 8_000_000 : 5_500_000) : 3_800_000;

  let supportedMp4AvcCodec: string | null = null;
  let supportedWebmVp9Codec: string | null = null;
  let supportedMp4AacCodec: string | null = null;
  let supportedWebmOpusCodec: string | null = null;

  if (hasWebCodecsVideo) {
    for (const codec of AVC_CANDIDATES) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (res.supported) {
          supportedMp4AvcCodec = codec;
          break;
        }
      } catch {
        // continue probing
      }
    }
    for (const codec of VP9_CANDIDATES) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate: Math.round(bitrate * 0.8),
          framerate: fps,
        });
        if (res.supported) {
          supportedWebmVp9Codec = codec;
          break;
        }
      } catch {
        // continue probing
      }
    }
  }

  if (hasWebCodecsAudio) {
    try {
      const aac = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 128_000,
      });
      if (aac.supported) supportedMp4AacCodec = 'mp4a.40.2';
    } catch {
      // AAC unavailable
    }
    try {
      const opus = await AudioEncoder.isConfigSupported({
        codec: 'opus',
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 128_000,
      });
      if (opus.supported) supportedWebmOpusCodec = 'opus';
    } catch {
      // Opus unavailable
    }
  }

  return {
    hasWebCodecsVideo,
    hasWebCodecsAudio,
    hasOffscreenCanvas2D,
    hasMediaRecorder: fallback !== null,
    supportedMp4AvcCodec,
    supportedWebmVp9Codec,
    supportedMp4AacCodec,
    supportedWebmOpusCodec,
    preferredFallbackMime: fallback?.mime ?? null,
  };
}

function yieldMacrotask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function waitForEncoderBackpressure(encoder: VideoEncoder): Promise<void> {
  let guard = 0;
  while (encoder.encodeQueueSize > 8 && guard < 120) {
    await new Promise((resolve) => setTimeout(resolve, 8));
    guard++;
  }
}

async function encodeAudioBufferToPackets(params: {
  audioBuffer: AudioBuffer;
  codec: 'mp4a.40.2' | 'opus';
  onPacket: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void;
}): Promise<boolean> {
  try {
    const sampleRate = params.audioBuffer.sampleRate;
    const channels = Math.min(2, params.audioBuffer.numberOfChannels);
    const totalFrames = params.audioBuffer.length;
    const encoder = new AudioEncoder({
      output: (chunk, meta) => {
        params.onPacket(chunk, meta);
      },
      error: () => {
        // Handled via flush/state check
      },
    });
    encoder.configure({
      codec: params.codec,
      sampleRate,
      numberOfChannels: channels,
      bitrate: 128_000,
    });

    const chunkFrames = 1024;
    for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
      const count = Math.min(chunkFrames, totalFrames - offset);
      const planar = new Float32Array(count * channels);
      for (let ch = 0; ch < channels; ch++) {
        const src = params.audioBuffer.getChannelData(ch);
        planar.set(src.subarray(offset, offset + count), ch * count);
      }
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: count,
        numberOfChannels: channels,
        timestamp: Math.round((offset / sampleRate) * 1e6),
        data: planar,
      });
      try {
        encoder.encode(audioData);
      } finally {
        audioData.close();
      }
    }

    await encoder.flush();
    encoder.close();
    return true;
  } catch {
    return false;
  }
}

async function exportWithMediaRecorderFallback(params: {
  imgBefore: HTMLImageElement;
  imgAfter: HTMLImageElement;
  state: RevealRenderState;
  width: number;
  height: number;
  signal: AbortSignal;
  onProgress: (p: VideoExportProgress) => void;
}): Promise<VideoExportResult> {
  const picked = pickMediaRecorderMime();
  if (!picked) {
    throw new Error('Video recording is not supported in this browser.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = params.width;
  canvas.height = params.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const exportState: RevealRenderState = {
    ...params.state,
    manualSplitOverride: null,
    showSafeZones: false,
    loop: false,
  };

  const stream = canvas.captureStream(exportState.fps);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: picked.mime,
    videoBitsPerSecond: params.width >= 1080 ? 7_500_000 : 3_800_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: picked.mime }));
    };
    recorder.onerror = () => reject(new Error('MediaRecorder failed during export.'));
  });

  const durationSec = Math.max(1, exportState.durationSec);
  const totalFrames = Math.ceil(durationSec * exportState.fps);
  const startWall = performance.now();

  recorder.start(150);
  try {
    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        if (params.signal.aborted) {
          reject(new DOMException('Export cancelled', 'AbortError'));
          return;
        }
        const elapsedSec = (performance.now() - startWall) / 1000;
        const clampedT = Math.min(durationSec, elapsedSec);
        renderFrame(ctx, params.width, params.height, params.imgBefore, params.imgAfter, clampedT, exportState);
        const fraction = Math.min(1, clampedT / durationSec);
        params.onProgress({
          fraction,
          currentFrame: Math.round(fraction * totalFrames),
          totalFrames,
          etaSec: Math.max(0, durationSec - elapsedSec),
          mode: 'mediarecorder-realtime',
          container: picked.container,
        });
        if (elapsedSec >= durationSec) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((tr) => tr.stop());
  }

  const blob = await donePromise;
  return {
    blob,
    mimeType: picked.mime,
    extension: picked.container,
    mode: 'mediarecorder-realtime',
    width: params.width,
    height: params.height,
    durationSec,
    hasAudio: false,
  };
}

export async function exportRevealVideo(params: {
  imgBefore: HTMLImageElement;
  imgAfter: HTMLImageElement;
  state: RevealRenderState;
  preferredContainer: ExportContainerFormat;
  audioHooks: AudioHookEvent[];
  uploadedAudioBuffer: AudioBuffer | null;
  uploadedAudioGain: number;
  uploadedAudioOffsetSec: number;
  includeAudio: boolean;
  signal: AbortSignal;
  onProgress: (p: VideoExportProgress) => void;
}): Promise<VideoExportResult> {
  const { width, height } = getOutputDimensions(params.state.aspect, params.state.resolution);
  const fps = params.state.fps;
  const durationSec = params.state.pingPong
    ? params.state.durationSec * 2
    : params.state.durationSec;
  const totalFrames = Math.max(1, Math.round(durationSec * fps));

  const exportState: RevealRenderState = {
    ...params.state,
    manualSplitOverride: null,
    showSafeZones: false,
    loop: false,
  };

  const caps = await detectExportCapabilities(width, height, fps);

  const chosenContainer: ExportContainerFormat | null =
    params.preferredContainer === 'mp4'
      ? caps.supportedMp4AvcCodec
        ? 'mp4'
        : caps.supportedWebmVp9Codec
        ? 'webm'
        : null
      : caps.supportedWebmVp9Codec
      ? 'webm'
      : caps.supportedMp4AvcCodec
      ? 'mp4'
      : null;

  if (!caps.hasWebCodecsVideo || !chosenContainer) {
    return exportWithMediaRecorderFallback({
      imgBefore: params.imgBefore,
      imgAfter: params.imgAfter,
      state: exportState,
      width,
      height,
      signal: params.signal,
      onProgress: params.onProgress,
    });
  }

  const isMp4 = chosenContainer === 'mp4';
  const videoCodecString = isMp4 ? caps.supportedMp4AvcCodec! : caps.supportedWebmVp9Codec!;
  const audioCodecString = isMp4 ? caps.supportedMp4AacCodec : caps.supportedWebmOpusCodec;
  const shouldIncludeAudio =
    params.includeAudio &&
    caps.hasWebCodecsAudio &&
    audioCodecString !== null &&
    (params.audioHooks.length > 0 || params.uploadedAudioBuffer !== null);

  // Dynamically import mediabunny ONLY when exporting
  const mediabunny = await import('mediabunny');
  const {
    Output,
    Mp4OutputFormat,
    WebMOutputFormat,
    BufferTarget,
    EncodedVideoPacketSource,
    EncodedAudioPacketSource,
    EncodedPacket,
  } = mediabunny;

  const target = new BufferTarget();
  const output = new Output({
    format: isMp4
      ? new Mp4OutputFormat({ fastStart: 'in-memory' })
      : new WebMOutputFormat(),
    target,
  });

  const videoSource = new EncodedVideoPacketSource(isMp4 ? 'avc' : 'vp9');
  output.addVideoTrack(videoSource, { frameRate: fps });

  const audioSource = shouldIncludeAudio
    ? new EncodedAudioPacketSource(isMp4 ? 'aac' : 'opus')
    : null;
  if (audioSource) {
    output.addAudioTrack(audioSource);
  }

  await output.start();

  const videoWritePromises: Promise<void>[] = [];
  const audioWritePromises: Promise<void>[] = [];
  let encoderError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      const packet = EncodedPacket.fromEncodedChunk(chunk);
      videoWritePromises.push(videoSource.add(packet, meta));
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const bitrate = width >= 1080 ? (fps === 60 ? 8_000_000 : 5_500_000) : 3_800_000;
  videoEncoder.configure({
    codec: videoCodecString,
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: 'quality',
  });

  // Render & optionally encode audio first via OfflineAudioContext (deterministic)
  let audioEncoded = false;
  if (shouldIncludeAudio && audioSource && audioCodecString) {
    const audioBuffer = await renderSoundtrackOffline({
      durationSec,
      hooks: params.audioHooks,
      uploadedBuffer: params.uploadedAudioBuffer,
      uploadedGain: params.uploadedAudioGain,
      uploadedOffsetSec: params.uploadedAudioOffsetSec,
      sampleRate: 48000,
    });
    audioEncoded = await encodeAudioBufferToPackets({
      audioBuffer,
      codec: audioCodecString as 'mp4a.40.2' | 'opus',
      onPacket: (chunk, meta) => {
        const packet = EncodedPacket.fromEncodedChunk(chunk);
        audioWritePromises.push(audioSource.add(packet, meta));
      },
    });
  }

  // Try Web Worker + OffscreenCanvas; gracefully fall back to main thread canvas
  let worker: Worker | null = null;
  let useWorker = caps.hasOffscreenCanvas2D && typeof createImageBitmap === 'function';
  let mainCanvas: HTMLCanvasElement | null = null;
  let mainCtx: CanvasRenderingContext2D | null = null;

  const cleanupWorker = () => {
    if (worker) {
      worker.postMessage({ type: 'dispose' });
      worker.terminate();
      worker = null;
    }
  };

  try {
    if (useWorker) {
      try {
        worker = new Worker(new URL('./beforeAfterExportWorker.ts', import.meta.url), {
          type: 'module',
        });
        const offscreen = new OffscreenCanvas(width, height);
        const [bmA, bmB] = await Promise.all([
          createImageBitmap(params.imgBefore),
          createImageBitmap(params.imgAfter),
        ]);
        await new Promise<void>((resolve, reject) => {
          if (!worker) {
            reject(new Error('Worker missing'));
            return;
          }
          worker.onmessage = (ev: MessageEvent<{ type: string; message?: string }>) => {
            if (ev.data.type === 'ready') resolve();
            else if (ev.data.type === 'error') reject(new Error(ev.data.message || 'Worker error'));
          };
          worker.onerror = () => reject(new Error('Worker failed to start'));
          worker.postMessage(
            {
              type: 'init',
              canvas: offscreen,
              imgBefore: bmA,
              imgAfter: bmB,
              width,
              height,
              state: exportState,
            },
            [offscreen, bmA, bmB]
          );
        });
      } catch {
        cleanupWorker();
        useWorker = false;
      }
    }

    if (!useWorker) {
      mainCanvas = document.createElement('canvas');
      mainCanvas.width = width;
      mainCanvas.height = height;
      mainCtx = mainCanvas.getContext('2d');
      if (!mainCtx) throw new Error('Canvas 2D context unavailable.');
    }

    const mode: 'webcodecs-worker' | 'webcodecs-main' = useWorker
      ? 'webcodecs-worker'
      : 'webcodecs-main';
    const frameDurationUs = Math.round(1e6 / fps);
    const keyframeEvery = Math.max(1, fps * 2);
    const startWall = performance.now();

    for (let i = 0; i < totalFrames; i++) {
      if (params.signal.aborted) {
        throw new DOMException('Export cancelled', 'AbortError');
      }
      if (encoderError) throw encoderError;

      const tSec = i / fps;
      const timestampUs = Math.round((i * 1e6) / fps);

      if (useWorker && worker) {
        const bitmap = await new Promise<ImageBitmap>((resolve, reject) => {
          if (!worker) {
            reject(new Error('Worker terminated'));
            return;
          }
          worker.onmessage = (
            ev: MessageEvent<{ type: string; bitmap?: ImageBitmap; message?: string }>
          ) => {
            if (ev.data.type === 'frame' && ev.data.bitmap) resolve(ev.data.bitmap);
            else if (ev.data.type === 'error') reject(new Error(ev.data.message || 'Render error'));
          };
          worker.postMessage({ type: 'render', frameIndex: i, timeSec: tSec });
        });

        const frame = new VideoFrame(bitmap, {
          timestamp: timestampUs,
          duration: frameDurationUs,
        });
        try {
          videoEncoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
        } finally {
          frame.close();
          bitmap.close();
        }
      } else if (mainCanvas && mainCtx) {
        renderFrame(mainCtx, width, height, params.imgBefore, params.imgAfter, tSec, exportState);
        const frame = new VideoFrame(mainCanvas, {
          timestamp: timestampUs,
          duration: frameDurationUs,
        });
        try {
          videoEncoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
        } finally {
          frame.close();
        }
        if (i % 4 === 0) {
          await yieldMacrotask();
        }
      }

      await waitForEncoderBackpressure(videoEncoder);

      const elapsed = (performance.now() - startWall) / 1000;
      const fraction = (i + 1) / totalFrames;
      const etaSec = fraction > 0.02 ? Math.max(0, (elapsed / fraction) * (1 - fraction)) : 0;
      params.onProgress({
        fraction,
        currentFrame: i + 1,
        totalFrames,
        etaSec,
        mode,
        container: chosenContainer,
      });
    }

    await videoEncoder.flush();
    await Promise.all(videoWritePromises);
    await Promise.all(audioWritePromises);
    await output.finalize();

    const buffer = target.buffer;
    if (!buffer) {
      throw new Error('Failed to finalize video buffer.');
    }

    const mimeType = isMp4 ? 'video/mp4' : 'video/webm';
    return {
      blob: new Blob([buffer], { type: mimeType }),
      mimeType,
      extension: chosenContainer,
      mode,
      width,
      height,
      durationSec,
      hasAudio: audioEncoded,
    };
  } catch (err) {
    try {
      await output.cancel();
    } catch {
      // ignore cancel errors
    }
    throw err;
  } finally {
    cleanupWorker();
    if (videoEncoder.state !== 'closed') {
      try {
        videoEncoder.close();
      } catch {
        // ignore close errors
      }
    }
  }
}

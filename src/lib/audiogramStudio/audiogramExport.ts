/**
 * Client-side video export pipeline for Audio Visualizer & Audiogram Studio.
 *
 * Preferred path:
 * - Deterministic OfflineAudioContext (48kHz stereo) for the trimmed clip
 * - OffscreenCanvas Web Worker rendering deterministic Radix-2 FFT frames
 * - WebCodecs (VideoEncoder + AudioEncoder) + dynamically imported `mediabunny` (MP4 H.264+AAC / WebM VP9+Opus)
 *
 * Fallback path:
 * - canvas.captureStream(fps) + MediaRecorder (real-time capture)
 */

import {
  computeDeterministicSpectrumFrame,
  parseCaptionsInput,
  resolveAudiogramDimensions,
} from './audiogramDspAndCaptions.ts';
import {
  renderAudiogramFrame,
  type DrawableImageSource,
} from './audiogramRenderer.ts';
import type {
  AudiogramExportProgress,
  AudiogramExportResult,
  AudiogramSettings,
  CaptionCue,
} from './audiogramTypes.ts';
import type { AudiogramExportWorkerResponse } from './audiogramExportWorker.ts';

const AVC_CANDIDATES = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'] as const;
const VP9_CANDIDATES = ['vp09.00.10.08', 'vp09.00.31.08'] as const;

export interface ExportAudiogramParams {
  monoPcm: Float32Array;
  sourceSampleRate: number;
  sourceBuffer: AudioBuffer | null;
  coverImage: DrawableImageSource | null;
  logoImage: DrawableImageSource | null;
  settings: AudiogramSettings;
  signal: AbortSignal;
  onProgress: (progress: AudiogramExportProgress) => void;
}

function mixAudioBufferToMonoSlice(
  pcm: Float32Array,
  sampleRate: number,
  startSec: number,
  endSec: number
): Float32Array {
  const startIdx = Math.max(0, Math.min(pcm.length, Math.floor(startSec * sampleRate)));
  const endIdx = Math.max(startIdx + 1, Math.min(pcm.length, Math.ceil(endSec * sampleRate)));
  return pcm.slice(startIdx, endIdx);
}

/**
 * Renders the exact trimmed audio segment deterministically using OfflineAudioContext (48kHz stereo).
 */
async function renderTrimmedAudioOffline(params: {
  monoPcm: Float32Array;
  sourceSampleRate: number;
  sourceBuffer: AudioBuffer | null;
  trimStartSec: number;
  trimEndSec: number;
}): Promise<AudioBuffer> {
  const targetSampleRate = 48000;
  const clipDur = Math.max(0.5, params.trimEndSec - params.trimStartSec);
  const frameCount = Math.max(1, Math.round(clipDur * targetSampleRate));

  const OfflineCtx =
    typeof OfflineAudioContext !== 'undefined'
      ? OfflineAudioContext
      : (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;

  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext is not supported in this browser.');
  }

  const offline = new OfflineCtx(2, frameCount, targetSampleRate);
  const srcNode = offline.createBufferSource();

  if (params.sourceBuffer) {
    srcNode.buffer = params.sourceBuffer;
  } else {
    const fallbackBuf = offline.createBuffer(
      1,
      Math.max(1, params.monoPcm.length),
      params.sourceSampleRate
    );
    fallbackBuf.getChannelData(0).set(params.monoPcm);
    srcNode.buffer = fallbackBuf;
  }

  // Gentle 20ms fade-in/out to prevent clicks at trim boundaries
  const gainNode = offline.createGain();
  const fadeDur = Math.min(0.025, clipDur * 0.15);
  gainNode.gain.setValueAtTime(0, 0);
  gainNode.gain.linearRampToValueAtTime(1, fadeDur);
  gainNode.gain.setValueAtTime(1, Math.max(fadeDur, clipDur - fadeDur));
  gainNode.gain.linearRampToValueAtTime(0, clipDur);

  srcNode.connect(gainNode);
  gainNode.connect(offline.destination);
  srcNode.start(0, Math.max(0, params.trimStartSec), clipDur);

  return offline.startRendering();
}

async function detectAudioVideoCodecs(
  width: number,
  height: number,
  fps: number
): Promise<{
  hasVideoEncoder: boolean;
  hasAudioEncoder: boolean;
  mp4Video: string | null;
  webmVideo: string | null;
  mp4Audio: string | null;
  webmAudio: string | null;
}> {
  const hasVideoEncoder =
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  const hasAudioEncoder =
    typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined';

  let mp4Video: string | null = null;
  let webmVideo: string | null = null;
  let mp4Audio: string | null = null;
  let webmAudio: string | null = null;

  const bitrate = width >= 1080 ? (fps === 60 ? 7_500_000 : 5_200_000) : 3_600_000;

  if (hasVideoEncoder) {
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
          mp4Video = codec;
          break;
        }
      } catch {
        // try next candidate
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
          webmVideo = codec;
          break;
        }
      } catch {
        // try next candidate
      }
    }
  }

  if (hasAudioEncoder) {
    try {
      const aac = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 128_000,
      });
      if (aac.supported) mp4Audio = 'mp4a.40.2';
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
      if (opus.supported) webmAudio = 'opus';
    } catch {
      // Opus unavailable
    }
  }

  return {
    hasVideoEncoder,
    hasAudioEncoder,
    mp4Video,
    webmVideo,
    mp4Audio,
    webmAudio,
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

async function encodeStereoAudioBuffer(params: {
  audioBuffer: AudioBuffer;
  codec: 'mp4a.40.2' | 'opus';
  onPacket: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void;
}): Promise<void> {
  const sampleRate = params.audioBuffer.sampleRate;
  const channels = Math.min(2, params.audioBuffer.numberOfChannels);
  const totalFrames = params.audioBuffer.length;

  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      params.onPacket(chunk, meta);
    },
    error: (err) => {
      throw err;
    },
  });

  try {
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
  } finally {
    if (encoder.state !== 'closed') {
      try {
        encoder.close();
      } catch {
        // ignore close error
      }
    }
  }
}

function pickMediaRecorderMime(): { mime: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
    { mime: 'video/mp4', ext: 'mp4' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return null;
}

async function exportWithMediaRecorderFallback(params: {
  width: number;
  height: number;
  fps: number;
  clipDurationSec: number;
  trimmedPcm: Float32Array;
  sampleRate: number;
  offlineAudio: AudioBuffer | null;
  coverImage: DrawableImageSource | null;
  logoImage: DrawableImageSource | null;
  cues: CaptionCue[];
  settings: AudiogramSettings;
  signal: AbortSignal;
  onProgress: (p: AudiogramExportProgress) => void;
}): Promise<AudiogramExportResult> {
  const picked = pickMediaRecorderMime();
  if (!picked) {
    throw new Error('Video recording is not supported in this browser.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = params.width;
  canvas.height = params.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const canvasStream = canvas.captureStream(params.fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;

  if (params.offlineAudio && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext({ sampleRate: params.offlineAudio.sampleRate });
      const dest = audioCtx.createMediaStreamDestination();
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = params.offlineAudio;
      audioSource.connect(dest);
      dest.stream.getAudioTracks().forEach((tr) => combinedTracks.push(tr));
    } catch {
      if (audioCtx) {
        await audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      audioSource = null;
    }
  }

  const mixedStream = new MediaStream(combinedTracks);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(mixedStream, {
    mimeType: picked.mime,
    videoBitsPerSecond: params.width >= 1080 ? 6_500_000 : 3_600_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const doneBlob = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mime }));
    recorder.onerror = () => reject(new Error('MediaRecorder failed during export.'));
  });

  const totalFrames = Math.max(1, Math.round(params.clipDurationSec * params.fps));
  let prevBins: Float32Array | null = null;
  const startWall = performance.now();

  recorder.start(150);
  if (audioSource) {
    audioSource.start(0);
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        if (params.signal.aborted) {
          reject(new DOMException('Export cancelled', 'AbortError'));
          return;
        }
        const elapsed = (performance.now() - startWall) / 1000;
        const clampedT = Math.min(params.clipDurationSec, elapsed);
        const fft = computeDeterministicSpectrumFrame(
          params.trimmedPcm,
          params.sampleRate,
          clampedT,
          prevBins,
          params.settings.smoothing
        );
        prevBins = fft.bins;

        renderAudiogramFrame(
          ctx,
          params.width,
          params.height,
          fft,
          params.settings,
          {
            coverImage: params.coverImage,
            logoImage: params.logoImage,
            cues: params.cues,
          },
          clampedT,
          params.clipDurationSec,
          true
        );

        const fraction = Math.min(1, clampedT / params.clipDurationSec);
        params.onProgress({
          fraction,
          currentFrame: Math.round(fraction * totalFrames),
          totalFrames,
          mode: 'mediarecorder',
          stage: 'frames',
        });

        if (elapsed >= params.clipDurationSec) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  } finally {
    if (audioSource) {
      try {
        audioSource.stop();
        audioSource.disconnect();
      } catch {
        // ignore stop error
      }
    }
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    mixedStream.getTracks().forEach((tr) => tr.stop());
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
  }

  const blob = await doneBlob;
  return {
    blob,
    mimeType: picked.mime,
    extension: picked.ext,
    width: params.width,
    height: params.height,
    durationSec: params.clipDurationSec,
    mode: 'mediarecorder',
  };
}

/**
 * Exports a deterministic MP4 or WebM audiogram video using WebCodecs + dynamically imported `mediabunny`
 * (or MediaRecorder fallback when WebCodecs is unavailable).
 */
export async function exportAudiogramVideo(
  params: ExportAudiogramParams
): Promise<AudiogramExportResult> {
  const { settings } = params;
  const { width, height } = resolveAudiogramDimensions(settings.aspect, settings.exportResolution);
  const fps = settings.exportFps;
  const clipDurationSec = Math.max(1, settings.trimEndSec - settings.trimStartSec);
  const totalFrames = Math.max(1, Math.round(clipDurationSec * fps));
  const cues = parseCaptionsInput(settings.captionsRaw, clipDurationSec);
  const trimmedPcm = mixAudioBufferToMonoSlice(
    params.monoPcm,
    params.sourceSampleRate,
    settings.trimStartSec,
    settings.trimEndSec
  );

  params.onProgress({
    fraction: 0.02,
    currentFrame: 0,
    totalFrames,
    stage: 'audio',
    mode: 'webcodecs-worker',
  });

  if (params.signal.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  // Deterministic OfflineAudioContext stereo mix for export audio track
  const offlineAudio = await renderTrimmedAudioOffline({
    monoPcm: params.monoPcm,
    sourceSampleRate: params.sourceSampleRate,
    sourceBuffer: params.sourceBuffer,
    trimStartSec: settings.trimStartSec,
    trimEndSec: settings.trimEndSec,
  });

  if (params.signal.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const codecs = await detectAudioVideoCodecs(width, height, fps);
  const chosenContainer: 'mp4' | 'webm' | null =
    settings.exportFormat === 'mp4'
      ? codecs.mp4Video
        ? 'mp4'
        : codecs.webmVideo
        ? 'webm'
        : null
      : codecs.webmVideo
      ? 'webm'
      : codecs.mp4Video
      ? 'mp4'
      : null;

  if (!codecs.hasVideoEncoder || !chosenContainer) {
    return exportWithMediaRecorderFallback({
      width,
      height,
      fps,
      clipDurationSec,
      trimmedPcm,
      sampleRate: params.sourceSampleRate,
      offlineAudio,
      coverImage: params.coverImage,
      logoImage: params.logoImage,
      cues,
      settings,
      signal: params.signal,
      onProgress: params.onProgress,
    });
  }

  const isMp4 = chosenContainer === 'mp4';
  const videoCodecString = isMp4 ? codecs.mp4Video! : codecs.webmVideo!;
  const audioCodecString = isMp4 ? codecs.mp4Audio : codecs.webmAudio;
  const includeAudio = codecs.hasAudioEncoder && audioCodecString !== null;

  // Dynamically import mediabunny ONLY during export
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
    format: isMp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target,
  });

  const videoSource = new EncodedVideoPacketSource(isMp4 ? 'avc' : 'vp9');
  output.addVideoTrack(videoSource, { frameRate: fps });

  const audioSource = includeAudio ? new EncodedAudioPacketSource(isMp4 ? 'aac' : 'opus') : null;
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

  const bitrate = width >= 1080 ? (fps === 60 ? 7_500_000 : 5_200_000) : 3_600_000;
  videoEncoder.configure({
    codec: videoCodecString,
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: 'quality',
  });

  let worker: Worker | null = null;
  const cleanupWorker = () => {
    if (worker) {
      try {
        worker.postMessage({ type: 'dispose' });
      } catch {
        // ignore
      }
      worker.terminate();
      worker = null;
    }
  };

  try {
    if (includeAudio && audioSource && audioCodecString) {
      await encodeStereoAudioBuffer({
        audioBuffer: offlineAudio,
        codec: audioCodecString as 'mp4a.40.2' | 'opus',
        onPacket: (chunk, meta) => {
          const packet = EncodedPacket.fromEncodedChunk(chunk);
          audioWritePromises.push(audioSource.add(packet, meta));
        },
      });
    }

    const canUseWorker =
      typeof Worker !== 'undefined' &&
      typeof OffscreenCanvas !== 'undefined' &&
      typeof createImageBitmap === 'function';

    let useWorker = canUseWorker;
    if (useWorker) {
      try {
        worker = new Worker(new URL('./audiogramExportWorker.ts', import.meta.url), {
          type: 'module',
        });
        const coverBitmap = params.coverImage ? await createImageBitmap(params.coverImage) : null;
        const logoBitmap = params.logoImage ? await createImageBitmap(params.logoImage) : null;
        const workerPcmCopy = new Float32Array(trimmedPcm);
        const transferables: Transferable[] = [workerPcmCopy.buffer];
        if (coverBitmap) transferables.push(coverBitmap);
        if (logoBitmap) transferables.push(logoBitmap);

        await new Promise<void>((resolve, reject) => {
          if (!worker) {
            reject(new Error('Worker missing'));
            return;
          }
          worker.onmessage = (ev: MessageEvent<AudiogramExportWorkerResponse>) => {
            if (ev.data.type === 'ready') resolve();
            else if (ev.data.type === 'error') reject(new Error(ev.data.message));
          };
          worker.onerror = () => reject(new Error('Audiogram export worker failed to start'));
          worker.postMessage(
            {
              type: 'init',
              width,
              height,
              clipDurationSec,
              fps,
              pcmBuffer: workerPcmCopy.buffer,
              sampleRate: params.sourceSampleRate,
              settings,
              cues,
              coverBitmap,
              logoBitmap,
            },
            transferables
          );
        });
      } catch {
        cleanupWorker();
        useWorker = false;
      }
    }

    let mainCanvas: HTMLCanvasElement | null = null;
    let mainCtx: CanvasRenderingContext2D | null = null;
    let prevMainBins: Float32Array | null = null;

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

    for (let i = 0; i < totalFrames; i++) {
      if (params.signal.aborted) {
        throw new DOMException('Export cancelled', 'AbortError');
      }
      if (encoderError) throw encoderError;

      const timestampUs = Math.round((i * 1e6) / fps);

      if (useWorker && worker) {
        const bitmap = await new Promise<ImageBitmap>((resolve, reject) => {
          if (!worker) {
            reject(new Error('Worker terminated'));
            return;
          }
          worker.onmessage = (ev: MessageEvent<AudiogramExportWorkerResponse>) => {
            if (ev.data.type === 'frame') resolve(ev.data.bitmap);
            else if (ev.data.type === 'error') reject(new Error(ev.data.message));
          };
          worker.postMessage({ type: 'render', frameIndex: i });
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
        const localTimeSec = i / fps;
        const fft = computeDeterministicSpectrumFrame(
          trimmedPcm,
          params.sourceSampleRate,
          localTimeSec,
          prevMainBins,
          settings.smoothing
        );
        prevMainBins = fft.bins;

        renderAudiogramFrame(
          mainCtx,
          width,
          height,
          fft,
          settings,
          {
            coverImage: params.coverImage,
            logoImage: params.logoImage,
            cues,
          },
          localTimeSec,
          clipDurationSec,
          true
        );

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

      params.onProgress({
        fraction: 0.05 + ((i + 1) / totalFrames) * 0.88,
        currentFrame: i + 1,
        totalFrames,
        stage: 'frames',
        mode,
      });
    }

    params.onProgress({
      fraction: 0.95,
      currentFrame: totalFrames,
      totalFrames,
      stage: 'mux',
      mode,
    });

    await videoEncoder.flush();
    await Promise.all(videoWritePromises);
    await Promise.all(audioWritePromises);
    await output.finalize();

    const buffer = target.buffer;
    if (!buffer) throw new Error('Failed to finalize audiogram video.');

    const mimeType = isMp4 ? 'video/mp4' : 'video/webm';
    return {
      blob: new Blob([buffer], { type: mimeType }),
      mimeType,
      extension: chosenContainer,
      width,
      height,
      durationSec: clipDurationSec,
      mode,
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

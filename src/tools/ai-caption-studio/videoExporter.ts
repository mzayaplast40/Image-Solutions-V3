import { renderAnimatedCaptionFrame } from './captionCanvasRenderer.ts';
import { computeKeptIntervals, type KeepInterval } from './transcriptEngine.ts';
import type {
  BrandKitConfig,
  CaptionStyleConfig,
  CutRange,
  TranscriptSegment,
  VideoAspectRatio,
  VideoExportFormat,
  VideoExportOptions,
  VideoResolutionPreset,
} from './types.ts';

export interface CaptionVideoExportProgress {
  percent: number;
  frameIndex: number;
  totalFrames: number;
  stage: 'preparing' | 'encoding' | 'muxing' | 'done';
  mode: 'webcodecs' | 'mediarecorder';
}

export interface CaptionVideoExportResult {
  blob: Blob;
  mimeType: string;
  extension: VideoExportFormat;
  width: number;
  height: number;
  durationSec: number;
  mode: 'webcodecs' | 'mediarecorder';
}

const AVC_CANDIDATES = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'] as const;
const VP9_CANDIDATES = ['vp09.00.10.08', 'vp09.00.31.08'] as const;

export function resolveExportDimensions(
  aspect: VideoAspectRatio,
  resolution: VideoResolutionPreset,
  sourceWidth = 1080,
  sourceHeight = 1920
): { width: number; height: number } {
  const shortSide = resolution === '720p' ? 720 : resolution === '1080p' ? 1080 : Math.min(sourceWidth, sourceHeight);
  const longSide = Math.round((shortSide * 16) / 9);
  const even = (n: number) => Math.max(2, n - (n % 2));

  switch (aspect) {
    case '9:16':
      return { width: even(shortSide), height: even(longSide) };
    case '16:9':
      return { width: even(longSide), height: even(shortSide) };
    case '1:1':
      return { width: even(shortSide), height: even(shortSide) };
    case '4:5':
      return { width: even(shortSide), height: even(Math.round((shortSide * 5) / 4)) };
    case 'original':
    default: {
      if (resolution === 'source') {
        return { width: even(sourceWidth), height: even(sourceHeight) };
      }
      const scale = shortSide / Math.max(1, Math.min(sourceWidth, sourceHeight));
      return {
        width: even(Math.round(sourceWidth * scale)),
        height: even(Math.round(sourceHeight * scale)),
      };
    }
  }
}

async function renderCutAudioOffline(params: {
  pcm16k: Float32Array;
  sampleRate: number;
  keptIntervals: ReadonlyArray<KeepInterval>;
}): Promise<AudioBuffer> {
  const targetRate = 48000;
  const totalOutSec = params.keptIntervals.reduce(
    (acc, k) => acc + (k.sourceEnd - k.sourceStart),
    0
  );
  const totalFrames = Math.max(4800, Math.round(totalOutSec * targetRate));

  const OfflineCtx =
    typeof OfflineAudioContext !== 'undefined'
      ? OfflineAudioContext
      : (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;

  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext unavailable in this browser.');
  }

  const offline = new OfflineCtx(2, totalFrames, targetRate);
  const sourceBuf = offline.createBuffer(1, Math.max(1, params.pcm16k.length), params.sampleRate);
  sourceBuf.getChannelData(0).set(params.pcm16k);

  for (const k of params.keptIntervals) {
    const dur = Math.max(0.03, k.sourceEnd - k.sourceStart);
    const src = offline.createBufferSource();
    src.buffer = sourceBuf;

    // 18ms smooth crossfade envelope at every cut splice to eliminate clicks
    const gain = offline.createGain();
    const fade = Math.min(0.018, dur * 0.25);
    gain.gain.setValueAtTime(0, k.editedStart);
    gain.gain.linearRampToValueAtTime(1, k.editedStart + fade);
    gain.gain.setValueAtTime(1, Math.max(k.editedStart + fade, k.editedStart + dur - fade));
    gain.gain.linearRampToValueAtTime(0, k.editedStart + dur);

    src.connect(gain);
    gain.connect(offline.destination);
    src.start(k.editedStart, k.sourceStart, dur);
  }

  return offline.startRendering();
}

function mapEditedTimeToSourceTime(editedSec: number, kept: ReadonlyArray<KeepInterval>): number {
  for (const k of kept) {
    if (editedSec <= k.editedEnd) {
      return k.sourceStart + Math.max(0, editedSec - k.editedStart);
    }
  }
  return kept[kept.length - 1]?.sourceEnd ?? editedSec;
}

async function seekVideoToTime(video: HTMLVideoElement, timeSec: number): Promise<void> {
  if (Math.abs(video.currentTime - timeSec) < 0.008) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done, { once: true });
    video.currentTime = Math.max(0, timeSec);
    setTimeout(done, 180);
  });
}

async function detectFaceCenterXRatio(video: HTMLVideoElement): Promise<number> {
  const globalAny = globalThis as unknown as {
    FaceDetector?: new (opts?: { maxDetectedFaces?: number; fastMode?: boolean }) => {
      detect: (img: CanvasImageSource) => Promise<Array<{ boundingBox: { x: number; width: number } }>>;
    };
  };
  if (!globalAny.FaceDetector || video.videoWidth === 0) return 0.5;
  try {
    const detector = new globalAny.FaceDetector({ maxDetectedFaces: 1, fastMode: true });
    const faces = await detector.detect(video);
    if (faces.length > 0) {
      const box = faces[0].boundingBox;
      return Math.max(0.15, Math.min(0.85, (box.x + box.width / 2) / video.videoWidth));
    }
  } catch {
    // Fallback cleanly to centered crop
  }
  return 0.5;
}

function drawCroppedFrame(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  canvasW: number,
  canvasH: number,
  faceCenterXRatio: number,
  fallbackColor: string
): void {
  ctx.fillStyle = fallbackColor;
  ctx.fillRect(0, 0, canvasW, canvasH);

  if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
    // Stylish ambient studio backdrop when exporting audio-only inputs
    const grad = ctx.createRadialGradient(
      canvasW * 0.5,
      canvasH * 0.35,
      40,
      canvasW * 0.5,
      canvasH * 0.5,
      Math.max(canvasW, canvasH) * 0.7
    );
    grad.addColorStop(0, '#1E1B4B');
    grad.addColorStop(1, '#09090B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, canvasH);
    return;
  }

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const targetRatio = canvasW / canvasH;
  const sourceRatio = vw / vh;

  if (Math.abs(sourceRatio - targetRatio) < 0.02) {
    ctx.drawImage(video, 0, 0, canvasW, canvasH);
    return;
  }

  if (sourceRatio > targetRatio) {
    // Landscape video cropped horizontally into 9:16 / 1:1 / 4:5 centered around faceCenterXRatio
    const cropW = Math.min(vw, vh * targetRatio);
    const maxOffset = vw - cropW;
    const sx = Math.max(0, Math.min(maxOffset, faceCenterXRatio * vw - cropW / 2));
    ctx.drawImage(video, sx, 0, cropW, vh, 0, 0, canvasW, canvasH);
  } else {
    const cropH = Math.min(vh, vw / targetRatio);
    const sy = Math.max(0, (vh - cropH) / 2);
    ctx.drawImage(video, 0, sy, vw, cropH, 0, 0, canvasW, canvasH);
  }
}

export async function exportCaptionedVideo(params: {
  videoElement: HTMLVideoElement | null;
  pcm16k: Float32Array;
  sourceDurationSec: number;
  segments: ReadonlyArray<TranscriptSegment>;
  cutRanges: ReadonlyArray<CutRange>;
  style: CaptionStyleConfig;
  brandKit: BrandKitConfig;
  logoImage: CanvasImageSource | null;
  options: VideoExportOptions;
  signal: AbortSignal;
  onProgress: (p: CaptionVideoExportProgress) => void;
}): Promise<CaptionVideoExportResult> {
  const { width, height } = resolveExportDimensions(
    params.options.aspectRatio,
    params.options.resolution,
    params.videoElement?.videoWidth || 1080,
    params.videoElement?.videoHeight || 1920
  );

  const fps = params.options.fps;
  const fullKept = computeKeptIntervals(params.sourceDurationSec, params.cutRanges);
  const clipRange = params.options.clipRangeSec;
  const kept = clipRange
    ? computeKeptIntervals(clipRange.end, [
        ...params.cutRanges,
        ...(clipRange.start > 0 ? [{ id: 'clip-head', start: 0, end: clipRange.start, reason: 'silence' as const }] : []),
      ])
    : fullKept;

  const totalDurationSec = Math.max(
    0.5,
    kept.reduce((acc, k) => acc + (k.sourceEnd - k.sourceStart), 0)
  );
  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));

  params.onProgress({
    percent: 3,
    frameIndex: 0,
    totalFrames,
    stage: 'preparing',
    mode: 'webcodecs',
  });

  if (params.signal.aborted) {
    throw new DOMException('Cancelled', 'AbortError');
  }

  const offlineAudio = await renderCutAudioOffline({
    pcm16k: params.pcm16k,
    sampleRate: 16000,
    keptIntervals: kept,
  });

  let faceCenterXRatio = 0.5;
  if (params.options.smartFaceCrop && params.videoElement) {
    faceCenterXRatio = await detectFaceCenterXRatio(params.videoElement);
  }

  const hasWebCodecs =
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof AudioData !== 'undefined';

  let pickedVideoCodec: string | null = null;
  let pickedContainer: VideoExportFormat = params.options.format;

  if (hasWebCodecs) {
    const bitrate = width >= 1080 ? (fps === 60 ? 7_500_000 : 5_200_000) : 3_200_000;
    const candidates = pickedContainer === 'mp4' ? AVC_CANDIDATES : VP9_CANDIDATES;
    for (const c of candidates) {
      try {
        const res = await VideoEncoder.isConfigSupported({ codec: c, width, height, bitrate, framerate: fps });
        if (res.supported) {
          pickedVideoCodec = c;
          break;
        }
      } catch {
        // continue
      }
    }
    if (!pickedVideoCodec) {
      const altContainer: VideoExportFormat = pickedContainer === 'mp4' ? 'webm' : 'mp4';
      const altCandidates = altContainer === 'mp4' ? AVC_CANDIDATES : VP9_CANDIDATES;
      for (const c of altCandidates) {
        try {
          const res = await VideoEncoder.isConfigSupported({ codec: c, width, height, bitrate, framerate: fps });
          if (res.supported) {
            pickedVideoCodec = c;
            pickedContainer = altContainer;
            break;
          }
        } catch {
          // continue
        }
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  if (!pickedVideoCodec) {
    return exportWithMediaRecorder({
      canvas,
      ctx,
      width,
      height,
      fps,
      totalFrames,
      totalDurationSec,
      kept,
      faceCenterXRatio,
      offlineAudio,
      videoElement: params.videoElement,
      segments: params.segments,
      style: params.style,
      brandKit: params.brandKit,
      logoImage: params.logoImage,
      options: params.options,
      signal: params.signal,
      onProgress: params.onProgress,
    });
  }

  const isMp4 = pickedContainer === 'mp4';
  const audioCodec = isMp4 ? 'mp4a.40.2' : 'opus';
  const aSupport = await AudioEncoder.isConfigSupported({
    codec: audioCodec,
    numberOfChannels: 2,
    sampleRate: 48000,
    bitrate: 128_000,
  }).catch(() => ({ supported: false }));

  const mb = await import('mediabunny');
  const target = new mb.BufferTarget();
  const output = new mb.Output({
    format: isMp4 ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(),
    target,
  });

  const videoSource = new mb.EncodedVideoPacketSource(isMp4 ? 'avc' : 'vp9');
  output.addVideoTrack(videoSource, { frameRate: fps });
  const audioSource = aSupport.supported
    ? new mb.EncodedAudioPacketSource(isMp4 ? 'aac' : 'opus')
    : null;
  if (audioSource) {
    output.addAudioTrack(audioSource);
  }

  await output.start();

  const videoWrites: Promise<void>[] = [];
  const audioWrites: Promise<void>[] = [];
  let encError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      videoWrites.push(videoSource.add(mb.EncodedPacket.fromEncodedChunk(chunk), meta));
    },
    error: (err) => {
      encError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const bitrate = width >= 1080 ? (fps === 60 ? 7_500_000 : 5_200_000) : 3_200_000;
  videoEncoder.configure({
    codec: pickedVideoCodec,
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: 'quality',
  });

  try {
    if (audioSource) {
      const aEnc = new AudioEncoder({
        output: (chunk, meta) => {
          audioWrites.push(audioSource.add(mb.EncodedPacket.fromEncodedChunk(chunk), meta));
        },
        error: (err) => {
          encError = err instanceof Error ? err : new Error(String(err));
        },
      });
      try {
        aEnc.configure({
          codec: audioCodec,
          sampleRate: 48000,
          numberOfChannels: 2,
          bitrate: 128_000,
        });
        const totalAudioFrames = offlineAudio.length;
        for (let offset = 0; offset < totalAudioFrames; offset += 1024) {
          const count = Math.min(1024, totalAudioFrames - offset);
          const planar = new Float32Array(count * 2);
          planar.set(offlineAudio.getChannelData(0).subarray(offset, offset + count), 0);
          planar.set(offlineAudio.getChannelData(1).subarray(offset, offset + count), count);
          const ad = new AudioData({
            format: 'f32-planar',
            sampleRate: 48000,
            numberOfFrames: count,
            numberOfChannels: 2,
            timestamp: Math.round((offset / 48000) * 1e6),
            data: planar,
          });
          try {
            aEnc.encode(ad);
          } finally {
            ad.close();
          }
        }
        await aEnc.flush();
      } finally {
        if (aEnc.state !== 'closed') aEnc.close();
      }
    }

    const frameDurUs = Math.round(1e6 / fps);
    const keyframeEvery = Math.max(1, fps * 2);

    for (let i = 0; i < totalFrames; i++) {
      if (params.signal.aborted) {
        throw new DOMException('Cancelled', 'AbortError');
      }
      if (encError) throw encError;

      const editedTimeSec = i / fps;
      const sourceTimeSec = mapEditedTimeToSourceTime(editedTimeSec, kept);

      if (params.videoElement) {
        await seekVideoToTime(params.videoElement, sourceTimeSec);
      }

      drawCroppedFrame(
        ctx,
        params.videoElement,
        width,
        height,
        faceCenterXRatio,
        params.brandKit.primaryColor || '#09090B'
      );

      if (params.options.burnCaptions) {
        renderAnimatedCaptionFrame(ctx, {
          width,
          height,
          currentTimeSec: sourceTimeSec,
          totalDurationSec: params.sourceDurationSec,
          segments: params.segments,
          style: params.style,
          brandKit: params.options.includeBrandOverlay ? params.brandKit : undefined,
          logoImage: params.options.includeBrandOverlay ? params.logoImage : null,
          showSafeZones: false,
        });
      }

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1e6) / fps),
        duration: frameDurUs,
      });
      try {
        videoEncoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
      } finally {
        frame.close();
      }

      let guard = 0;
      while (videoEncoder.encodeQueueSize > 8 && guard < 120) {
        await new Promise((r) => setTimeout(r, 8));
        guard++;
      }

      if (i % 4 === 0 || i === totalFrames - 1) {
        params.onProgress({
          percent: 8 + Math.round(((i + 1) / totalFrames) * 86),
          frameIndex: i + 1,
          totalFrames,
          stage: 'encoding',
          mode: 'webcodecs',
        });
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    params.onProgress({
      percent: 96,
      frameIndex: totalFrames,
      totalFrames,
      stage: 'muxing',
      mode: 'webcodecs',
    });

    await videoEncoder.flush();
    await Promise.all(videoWrites);
    await Promise.all(audioWrites);
    await output.finalize();

    const buffer = target.buffer;
    if (!buffer) throw new Error('Failed to finalize exported video.');
    const mimeType = isMp4 ? 'video/mp4' : 'video/webm';

    params.onProgress({
      percent: 100,
      frameIndex: totalFrames,
      totalFrames,
      stage: 'done',
      mode: 'webcodecs',
    });

    return {
      blob: new Blob([buffer], { type: mimeType }),
      mimeType,
      extension: pickedContainer,
      width,
      height,
      durationSec: totalDurationSec,
      mode: 'webcodecs',
    };
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  } finally {
    if (videoEncoder.state !== 'closed') {
      try {
        videoEncoder.close();
      } catch {
        // ignore
      }
    }
  }
}

async function exportWithMediaRecorder(params: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  totalDurationSec: number;
  kept: ReadonlyArray<KeepInterval>;
  faceCenterXRatio: number;
  offlineAudio: AudioBuffer;
  videoElement: HTMLVideoElement | null;
  segments: ReadonlyArray<TranscriptSegment>;
  style: CaptionStyleConfig;
  brandKit: BrandKitConfig;
  logoImage: CanvasImageSource | null;
  options: VideoExportOptions;
  signal: AbortSignal;
  onProgress: (p: CaptionVideoExportProgress) => void;
}): Promise<CaptionVideoExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';
  const stream = params.canvas.captureStream(params.fps);
  const tracks: MediaStreamTrack[] = [...stream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  let audioSrc: AudioBufferSourceNode | null = null;

  if (typeof AudioContext !== 'undefined') {
    audioCtx = new AudioContext({ sampleRate: 48000 });
    const dest = audioCtx.createMediaStreamDestination();
    audioSrc = audioCtx.createBufferSource();
    audioSrc.buffer = params.offlineAudio;
    audioSrc.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => tracks.push(t));
  }

  const combined = new MediaStream(tracks);
  const recorder = new MediaRecorder(combined, { mimeType: mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const blobPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
    recorder.onerror = () => reject(new Error('MediaRecorder export failed.'));
  });

  const startWall = performance.now();
  recorder.start(150);
  audioSrc?.start(0);

  try {
    await new Promise<void>((resolve, reject) => {
      const tick = async () => {
        if (params.signal.aborted) {
          reject(new DOMException('Cancelled', 'AbortError'));
          return;
        }
        const elapsed = (performance.now() - startWall) / 1000;
        const clamped = Math.min(params.totalDurationSec, elapsed);
        const sourceTime = mapEditedTimeToSourceTime(clamped, params.kept);

        if (params.videoElement) {
          await seekVideoToTime(params.videoElement, sourceTime);
        }

        drawCroppedFrame(
          params.ctx,
          params.videoElement,
          params.width,
          params.height,
          params.faceCenterXRatio,
          params.brandKit.primaryColor || '#09090B'
        );

        if (params.options.burnCaptions) {
          renderAnimatedCaptionFrame(params.ctx, {
            width: params.width,
            height: params.height,
            currentTimeSec: sourceTime,
            totalDurationSec: params.totalDurationSec,
            segments: params.segments,
            style: params.style,
            brandKit: params.options.includeBrandOverlay ? params.brandKit : undefined,
            logoImage: params.options.includeBrandOverlay ? params.logoImage : null,
            showSafeZones: false,
          });
        }

        const pct = Math.min(98, Math.round((clamped / params.totalDurationSec) * 98));
        params.onProgress({
          percent: pct,
          frameIndex: Math.round((pct / 100) * params.totalFrames),
          totalFrames: params.totalFrames,
          stage: 'encoding',
          mode: 'mediarecorder',
        });

        if (elapsed >= params.totalDurationSec) {
          resolve();
          return;
        }
        requestAnimationFrame(() => void tick());
      };
      requestAnimationFrame(() => void tick());
    });
  } finally {
    audioSrc?.stop();
    if (recorder.state !== 'inactive') recorder.stop();
    combined.getTracks().forEach((t) => t.stop());
    await audioCtx?.close().catch(() => {});
  }

  const blob = await blobPromise;
  return {
    blob,
    mimeType: mime,
    extension: 'webm',
    width: params.width,
    height: params.height,
    durationSec: params.totalDurationSec,
    mode: 'mediarecorder',
  };
}

export async function renderThumbnailPngBlob(params: {
  videoElement: HTMLVideoElement | null;
  aspectRatio: VideoAspectRatio;
  currentTimeSec: number;
  totalDurationSec: number;
  segments: ReadonlyArray<TranscriptSegment>;
  style: CaptionStyleConfig;
  brandKit: BrandKitConfig;
  logoImage: CanvasImageSource | null;
}): Promise<Blob> {
  const { width, height } = resolveExportDimensions(
    params.aspectRatio,
    '1080p',
    params.videoElement?.videoWidth || 1080,
    params.videoElement?.videoHeight || 1920
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  drawCroppedFrame(
    ctx,
    params.videoElement,
    width,
    height,
    0.5,
    params.brandKit.primaryColor || '#09090B'
  );
  renderAnimatedCaptionFrame(ctx, {
    width,
    height,
    currentTimeSec: params.currentTimeSec,
    totalDurationSec: params.totalDurationSec,
    segments: params.segments,
    style: params.style,
    brandKit: params.brandKit,
    logoImage: params.logoImage,
    showSafeZones: false,
  });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to render thumbnail PNG.'));
    }, 'image/png');
  });
}

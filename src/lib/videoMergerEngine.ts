import { pickSupportedMimeType, toEvenDimension } from './screenRecorderEngine.ts';

export type MergeAspectMode = 'first' | '16:9' | '9:16' | '1:1' | '4:5';
export type MergeBgMode = 'blur' | 'cover' | 'black';
export type MergeQuality = '720p' | '1080p';
export type MergeFps = 24 | 30 | 60;
export type MergeOutputFormat = 'webm' | 'mp4';
export type MergeTransitionType = 'cut' | 'crossfade' | 'fade-black' | 'wipe';
export type MergeClipKind = 'video' | 'image';

export interface MergeClipItem {
  id: string;
  kind: MergeClipKind;
  file: File;
  url: string;
  name: string;
  sizeBytes: number;
  width: number;
  height: number;
  durationSec: number;
  trimStart: number;
  trimEnd: number;
  muted: boolean;
  /** Per-clip volume from 0 to 1 (default 1) */
  volume: number;
  thumbnailUrl?: string;
}

export interface MergeBgAudioTrack {
  file: File;
  url: string;
  name: string;
  sizeBytes: number;
  durationSec: number;
  /** Background music volume from 0 to 1 (default 0.35) */
  volume: number;
}

export interface MergeExportOptions {
  aspect: MergeAspectMode;
  bgMode: MergeBgMode;
  transitionType: MergeTransitionType;
  transitionSec: number;
  quality: MergeQuality;
  fps: MergeFps;
  format: MergeOutputFormat;
  keepAudio: boolean;
  bgAudio?: MergeBgAudioTrack | null;
}

export interface MergeResult {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  extension: 'webm' | 'mp4';
  width: number;
  height: number;
  durationSec: number;
  sizeBytes: number;
  isFallback: boolean;
}

export interface DrawRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function computeMergeCanvasSize(
  aspect: MergeAspectMode,
  firstW: number,
  firstH: number,
  quality: MergeQuality
): { width: number; height: number } {
  const shortSide = quality === '1080p' ? 1080 : 720;
  const longSide = quality === '1080p' ? 1920 : 1280;

  switch (aspect) {
    case '16:9':
      return { width: toEvenDimension(longSide), height: toEvenDimension(shortSide) };
    case '9:16':
      return { width: toEvenDimension(shortSide), height: toEvenDimension(longSide) };
    case '1:1':
      return { width: toEvenDimension(shortSide), height: toEvenDimension(shortSide) };
    case '4:5': {
      const h = quality === '1080p' ? 1350 : 900;
      return { width: toEvenDimension(shortSide), height: toEvenDimension(h) };
    }
    case 'first':
    default: {
      const sw = firstW > 0 && Number.isFinite(firstW) ? firstW : 1280;
      const sh = firstH > 0 && Number.isFinite(firstH) ? firstH : 720;
      const maxEdge = longSide;
      const scale = Math.min(1, maxEdge / Math.max(sw, sh));
      return {
        width: toEvenDimension(sw * scale, 320),
        height: toEvenDimension(sh * scale, 180),
      };
    }
  }
}

export function computeClipFitRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  mode: 'contain' | 'cover'
): DrawRect {
  const sw = Math.max(1, srcW);
  const sh = Math.max(1, srcH);
  const dw = Math.max(1, dstW);
  const dh = Math.max(1, dstH);

  const scale = mode === 'cover' ? Math.max(dw / sw, dh / sh) : Math.min(dw / sw, dh / sh);
  const w = sw * scale;
  const h = sh * scale;
  return {
    x: (dw - w) / 2,
    y: (dh - h) / 2,
    w,
    h,
  };
}

export function computeFadeAlpha(
  elapsedInClip: number,
  clipDuration: number,
  fadeSec: number,
  isFirstClip: boolean,
  isLastClip: boolean
): number {
  const fade = Math.max(0, Math.min(fadeSec, clipDuration * 0.45));
  if (fade <= 0.001) return 1;

  let alpha = 1;
  if (!isFirstClip && elapsedInClip < fade) {
    alpha = Math.min(alpha, Math.max(0, elapsedInClip / fade));
  }
  const remaining = clipDuration - elapsedInClip;
  if (!isLastClip && remaining < fade) {
    alpha = Math.min(alpha, Math.max(0, remaining / fade));
  }
  return alpha;
}

export function computeTransitionProgress(
  elapsedInClip: number,
  clipDuration: number,
  transitionSec: number
): number {
  const effectiveDur = Math.max(0, Math.min(transitionSec, clipDuration * 0.8));
  if (effectiveDur <= 0.001) return 1;
  return Math.max(0, Math.min(1, elapsedInClip / effectiveDur));
}

export function reorderClips<T>(items: T[], fromIdx: number, toIdx: number): T[] {
  if (
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= items.length ||
    toIdx >= items.length ||
    fromIdx === toIdx
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

export function duplicateClipItem(clip: MergeClipItem): MergeClipItem {
  return {
    ...clip,
    id: `mclip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
}

export function clampClipTrim(
  trimStart: number,
  trimEnd: number,
  maxDuration: number
): { trimStart: number; trimEnd: number } {
  const maxD = Math.max(0.2, Number.isFinite(maxDuration) ? maxDuration : 0.2);
  const start = Math.max(0, Math.min(maxD - 0.1, Number.isFinite(trimStart) ? trimStart : 0));
  const end = Math.max(start + 0.1, Math.min(maxD, Number.isFinite(trimEnd) ? trimEnd : maxD));
  return {
    trimStart: Number(start.toFixed(2)),
    trimEnd: Number(end.toFixed(2)),
  };
}

export function clampSlideDuration(seconds: number): number {
  const safe = Number.isFinite(seconds) ? seconds : 3;
  return Number(Math.max(0.5, Math.min(30, safe)).toFixed(1));
}

export function clampVolume(volume: number): number {
  const safe = Number.isFinite(volume) ? volume : 1;
  return Number(Math.max(0, Math.min(1, safe)).toFixed(2));
}

export function totalMergedDuration(clips: Pick<MergeClipItem, 'trimStart' | 'trimEnd'>[]): number {
  let sum = 0;
  for (const c of clips) {
    sum += Math.max(0, c.trimEnd - c.trimStart);
  }
  return Number(sum.toFixed(2));
}

export function computeMergeBitrateBps(quality: MergeQuality, fps: MergeFps = 30): number {
  const base = quality === '1080p' ? 5_200_000 : 2_800_000;
  if (fps === 60) return Math.round(base * 1.35);
  if (fps === 24) return Math.round(base * 0.85);
  return base;
}

export function estimateMergedSizeBytes(
  totalSec: number,
  quality: MergeQuality,
  fps: MergeFps = 30
): number {
  const safeSec = Math.max(0, Number.isFinite(totalSec) ? totalSec : 0);
  const bps = computeMergeBitrateBps(quality, fps);
  return Math.round((safeSec * bps) / 8);
}

export function formatMergeClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function buildMergedFilename(
  extension: 'webm' | 'mp4',
  date: Date = new Date()
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
  const time = [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join('-');
  return `merged-video-${stamp}_${time}.${extension}`;
}

export function paintVideoFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  bgMode: MergeBgMode,
  alpha = 1
): void {
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, dstW, dstH);

  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  if (bgMode === 'cover') {
    const cover = computeClipFitRect(srcW, srcH, dstW, dstH, 'cover');
    ctx.drawImage(source, cover.x, cover.y, cover.w, cover.h);
    ctx.restore();
    return;
  }

  if (bgMode === 'blur') {
    const cover = computeClipFitRect(srcW, srcH, dstW, dstH, 'cover');
    ctx.save();
    ctx.filter = 'blur(26px) brightness(0.6)';
    ctx.drawImage(source, cover.x - 24, cover.y - 24, cover.w + 48, cover.h + 48);
    ctx.restore();
  }

  const contain = computeClipFitRect(srcW, srcH, dstW, dstH, 'contain');
  ctx.drawImage(source, contain.x, contain.y, contain.w, contain.h);
  ctx.restore();
}

/**
 * Composites transition frames between the previous clip snapshot and the incoming clip canvas.
 */
export function paintTransitionFrame(
  ctx: CanvasRenderingContext2D,
  prevFrame: HTMLCanvasElement | null,
  currentFrame: HTMLCanvasElement,
  dstW: number,
  dstH: number,
  transitionType: MergeTransitionType,
  progress: number,
  fadeBlackAlpha = 1
): void {
  const p = Math.max(0, Math.min(1, progress));

  if (transitionType === 'fade-black') {
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.globalAlpha = Math.max(0, Math.min(1, fadeBlackAlpha));
    ctx.drawImage(currentFrame, 0, 0, dstW, dstH);
    ctx.restore();
    return;
  }

  if (!prevFrame || transitionType === 'cut' || p >= 0.999) {
    ctx.drawImage(currentFrame, 0, 0, dstW, dstH);
    return;
  }

  if (transitionType === 'crossfade') {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.drawImage(prevFrame, 0, 0, dstW, dstH);
    ctx.globalAlpha = p;
    ctx.drawImage(currentFrame, 0, 0, dstW, dstH);
    ctx.restore();
    return;
  }

  // Horizontal wipe (smooth ease-in-out left → right reveal)
  const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const splitX = Math.round(dstW * eased);
  ctx.save();
  ctx.drawImage(prevFrame, 0, 0, dstW, dstH);
  if (splitX > 0) {
    ctx.beginPath();
    ctx.rect(0, 0, splitX, dstH);
    ctx.clip();
    ctx.drawImage(currentFrame, 0, 0, dstW, dstH);
  }
  ctx.restore();
}

export async function probeVideoClip(file: File): Promise<MergeClipItem> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  const meta = await new Promise<{ w: number; h: number; dur: number }>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('Video metadata timeout')), 10000);
    video.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      resolve({
        w: video.videoWidth || 1280,
        h: video.videoHeight || 720,
        dur: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1,
      });
    };
    video.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error('Unsupported video format'));
    };
  });

  // Capture lightweight thumbnail frame
  let thumbnailUrl: string | undefined;
  try {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      const targetTime = Math.min(0.4, meta.dur * 0.2);
      video.currentTime = targetTime;
      video.onseeked = done;
      window.setTimeout(done, 800);
    });
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 160;
    thumbCanvas.height = 90;
    const tCtx = thumbCanvas.getContext('2d');
    if (tCtx && video.videoWidth > 0) {
      paintVideoFrameToCanvas(tCtx, video, meta.w, meta.h, 160, 90, 'black', 1);
      thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
    }
  } catch {
    // Thumbnail optional
  }

  video.src = '';

  const roundedDur = Number(meta.dur.toFixed(2));
  return {
    id: `mclip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: 'video',
    file,
    url,
    name: file.name,
    sizeBytes: file.size,
    width: meta.w,
    height: meta.h,
    durationSec: roundedDur,
    trimStart: 0,
    trimEnd: roundedDur,
    muted: false,
    volume: 1,
    thumbnailUrl,
  };
}

export async function probeImageSlide(file: File, defaultDurationSec = 3): Promise<MergeClipItem> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;

  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Image load timeout')), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Unsupported image format'));
    };
  });

  const w = img.naturalWidth || 1280;
  const h = img.naturalHeight || 720;

  let thumbnailUrl: string | undefined;
  try {
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 160;
    thumbCanvas.height = 90;
    const tCtx = thumbCanvas.getContext('2d');
    if (tCtx) {
      paintVideoFrameToCanvas(tCtx, img, w, h, 160, 90, 'black', 1);
      thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);
    }
  } catch {
    thumbnailUrl = url;
  }

  const dur = clampSlideDuration(defaultDurationSec);
  return {
    id: `mslide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: 'image',
    file,
    url,
    name: file.name,
    sizeBytes: file.size,
    width: w,
    height: h,
    durationSec: dur,
    trimStart: 0,
    trimEnd: dur,
    muted: true,
    volume: 0,
    thumbnailUrl,
  };
}

export async function probeBackgroundAudio(file: File): Promise<MergeBgAudioTrack> {
  const url = URL.createObjectURL(file);
  const audio = document.createElement('audio');
  audio.preload = 'metadata';
  audio.src = url;

  const durationSec = await new Promise<number>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Audio metadata timeout')), 10000);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      resolve(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 1);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Unsupported audio format'));
    };
  });

  audio.src = '';
  return {
    file,
    url,
    name: file.name,
    sizeBytes: file.size,
    durationSec: Number(durationSec.toFixed(2)),
    volume: 0.35,
  };
}

export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = url;
  });
}

/**
 * Generates synthetic animated WebM clips locally so users can try merging with 1 click.
 */
export async function generateDemoMergeClip(variant: 'landscape' | 'portrait'): Promise<File> {
  const w = variant === 'landscape' ? 960 : 540;
  const h = variant === 'landscape' ? 540 : 960;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const mime = pickSupportedMimeType('webm');
  const stream = canvas.captureStream(24);
  const recorder = new MediaRecorder(stream, mime.mimeType ? { mimeType: mime.mimeType } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const durationMs = 2400;
  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
    recorder.start(100);

    const draw = () => {
      const elapsed = performance.now() - startMs;
      const t = elapsed / 1000;
      const grad = ctx.createLinearGradient(0, 0, w, h);
      if (variant === 'landscape') {
        grad.addColorStop(0, '#4c1d95');
        grad.addColorStop(1, '#0284c7');
      } else {
        grad.addColorStop(0, '#be185d');
        grad.addColorStop(1, '#ea580c');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(t * 2.4) * (w * 0.2), h / 2 + Math.sin(t * 2.1) * (h * 0.14), 52, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${variant === 'landscape' ? 42 : 34}px sans-serif`;
      ctx.fillText(variant === 'landscape' ? 'Clip 1 · 16:9' : 'Clip 2 · 9:16', w / 2, h / 2 - 18);
      ctx.font = '600 22px monospace';
      ctx.fillText(`${t.toFixed(1)}s`, w / 2, h / 2 + 28);

      if (elapsed >= durationMs) {
        recorder.stop();
        return;
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });

  const blob = new Blob(chunks, { type: mime.mimeType || 'video/webm' });
  const name = variant === 'landscape' ? 'demo-clip-1-landscape.webm' : 'demo-clip-2-portrait.webm';
  return new File([blob], name, { type: blob.type });
}

export async function mergeVideoClipsInBrowser(
  clips: MergeClipItem[],
  opts: MergeExportOptions,
  callbacks: {
    onProgress?: (percent: number, clipIndex: number) => void;
    shouldCancel?: () => boolean;
  } = {}
): Promise<MergeResult> {
  if (clips.length === 0) throw new Error('No clips to merge');

  const { width: dstW, height: dstH } = computeMergeCanvasSize(
    opts.aspect,
    clips[0].width,
    clips[0].height,
    opts.quality
  );
  const totalDur = Math.max(0.2, totalMergedDuration(clips));
  const mimeInfo = pickSupportedMimeType(opts.format);
  const fps: MergeFps = opts.fps ?? 30;
  const bitrateBps = computeMergeBitrateBps(opts.quality, fps);

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  // Offscreen buffers for smooth crossfade / horizontal wipe transitions
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = dstW;
  frameCanvas.height = dstH;
  const frameCtx = frameCanvas.getContext('2d');

  const prevCanvas = document.createElement('canvas');
  prevCanvas.width = dstW;
  prevCanvas.height = dstH;
  const prevCtx = prevCanvas.getContext('2d');
  let hasPrevFrame = false;

  const video = document.createElement('video');
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';

  const canvasStream = canvas.captureStream(fps);
  const outputTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  // Mix clip audio + optional looping background music via Web Audio API (silent locally)
  const hasBgAudio = Boolean(opts.bgAudio && opts.bgAudio.volume > 0);
  const needsAudioCtx = (opts.keepAudio || hasBgAudio) && typeof AudioContext !== 'undefined';

  let audioCtx: AudioContext | null = null;
  let clipGainNode: GainNode | null = null;
  let bgGainNode: GainNode | null = null;
  let bgSourceNode: AudioBufferSourceNode | null = null;

  if (needsAudioCtx) {
    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => undefined);
      }
      const dest = audioCtx.createMediaStreamDestination();

      if (opts.keepAudio) {
        const videoSource = audioCtx.createMediaElementSource(video);
        clipGainNode = audioCtx.createGain();
        videoSource.connect(clipGainNode);
        clipGainNode.connect(dest);
      }

      if (hasBgAudio && opts.bgAudio) {
        try {
          const arrBuf = await opts.bgAudio.file.arrayBuffer();
          const decoded = await audioCtx.decodeAudioData(arrBuf);
          bgSourceNode = audioCtx.createBufferSource();
          bgSourceNode.buffer = decoded;
          bgSourceNode.loop = true;
          bgGainNode = audioCtx.createGain();
          bgGainNode.gain.setValueAtTime(clampVolume(opts.bgAudio.volume), audioCtx.currentTime);
          bgSourceNode.connect(bgGainNode);
          bgGainNode.connect(dest);
        } catch {
          // Ignore unsupported background track decode errors gracefully
          bgSourceNode = null;
          bgGainNode = null;
        }
      }

      dest.stream.getAudioTracks().forEach((t) => outputTracks.push(t));
    } catch {
      audioCtx = null;
      clipGainNode = null;
      bgGainNode = null;
      bgSourceNode = null;
    }
  }

  const finalStream = new MediaStream(outputTracks);
  const recOpts: MediaRecorderOptions = { videoBitsPerSecond: bitrateBps };
  if (mimeInfo.mimeType) recOpts.mimeType = mimeInfo.mimeType;

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(finalStream, recOpts);
  } catch {
    recorder = new MediaRecorder(finalStream);
  }

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.start(200);
  if (bgSourceNode && audioCtx) {
    bgSourceNode.start(audioCtx.currentTime);
  }

  let elapsedAccum = 0;

  try {
    for (let i = 0; i < clips.length; i++) {
      if (callbacks.shouldCancel?.()) break;
      const clip = clips[i];
      const clipDur = Math.max(0.1, clip.trimEnd - clip.trimStart);
      const isFirst = i === 0;
      const isLast = i === clips.length - 1;
      const activeTransType = isFirst ? 'cut' : opts.transitionType;
      const effectiveTransSec = opts.transitionType === 'cut' ? 0 : Math.max(0, opts.transitionSec);

      if (clip.kind === 'image') {
        const img = await loadImageElement(clip.url);
        if (clipGainNode && audioCtx) {
          clipGainNode.gain.setValueAtTime(0, audioCtx.currentTime);
        }

        const startMs = performance.now();
        await new Promise<void>((resolve) => {
          let rafId = 0;
          const step = () => {
            if (callbacks.shouldCancel?.()) {
              cancelAnimationFrame(rafId);
              resolve();
              return;
            }
            const relTime = (performance.now() - startMs) / 1000;
            const targetCtx = frameCtx ?? ctx;
            paintVideoFrameToCanvas(
              targetCtx,
              img,
              clip.width,
              clip.height,
              dstW,
              dstH,
              opts.bgMode,
              1
            );

            if (frameCtx) {
              const transProgress = computeTransitionProgress(relTime, clipDur, effectiveTransSec);
              const fadeAlpha = computeFadeAlpha(relTime, clipDur, effectiveTransSec, isFirst, isLast);
              paintTransitionFrame(
                ctx,
                hasPrevFrame ? prevCanvas : null,
                frameCanvas,
                dstW,
                dstH,
                opts.transitionType === 'fade-black' ? 'fade-black' : activeTransType,
                transProgress,
                fadeAlpha
              );
            }

            const overallPct = Math.min(98, Math.round(((elapsedAccum + Math.min(relTime, clipDur)) / totalDur) * 100));
            callbacks.onProgress?.(overallPct, i);

            if (relTime >= clipDur) {
              cancelAnimationFrame(rafId);
              resolve();
              return;
            }
            rafId = requestAnimationFrame(step);
          };
          rafId = requestAnimationFrame(step);
        });
      } else {
        video.muted = clip.muted || !opts.keepAudio;
        video.src = clip.url;
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error('Clip load timeout')), 12000);
          video.onloadedmetadata = () => {
            window.clearTimeout(timer);
            resolve();
          };
          video.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error(`Failed to decode ${clip.name}`));
          };
        });

        video.currentTime = Math.max(0, clip.trimStart);
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          video.onseeked = done;
          window.setTimeout(done, 500);
        });

        await video.play();

        await new Promise<void>((resolve) => {
          let rafId = 0;
          const step = () => {
            if (callbacks.shouldCancel?.()) {
              video.pause();
              cancelAnimationFrame(rafId);
              resolve();
              return;
            }

            const relTime = Math.max(0, video.currentTime - clip.trimStart);
            const fadeAlpha = computeFadeAlpha(relTime, clipDur, effectiveTransSec, isFirst, isLast);
            const transProgress = computeTransitionProgress(relTime, clipDur, effectiveTransSec);

            if (clipGainNode && audioCtx) {
              const clipVol = clip.muted || !opts.keepAudio ? 0 : clampVolume(clip.volume);
              const env = opts.transitionType === 'cut' ? 1 : fadeAlpha;
              clipGainNode.gain.setValueAtTime(clipVol * env, audioCtx.currentTime);
            }

            const targetCtx = frameCtx ?? ctx;
            paintVideoFrameToCanvas(
              targetCtx,
              video,
              video.videoWidth || clip.width,
              video.videoHeight || clip.height,
              dstW,
              dstH,
              opts.bgMode,
              1
            );

            if (frameCtx) {
              paintTransitionFrame(
                ctx,
                hasPrevFrame ? prevCanvas : null,
                frameCanvas,
                dstW,
                dstH,
                opts.transitionType === 'fade-black' ? 'fade-black' : activeTransType,
                transProgress,
                fadeAlpha
              );
            }

            const overallPct = Math.min(98, Math.round(((elapsedAccum + relTime) / totalDur) * 100));
            callbacks.onProgress?.(overallPct, i);

            if (video.ended || video.currentTime >= clip.trimEnd - 0.04) {
              video.pause();
              cancelAnimationFrame(rafId);
              resolve();
              return;
            }
            rafId = requestAnimationFrame(step);
          };
          rafId = requestAnimationFrame(step);
        });
      }

      // Snapshot final frame for next clip's crossfade or wipe transition
      if (prevCtx) {
        prevCtx.drawImage(frameCanvas, 0, 0, dstW, dstH);
        hasPrevFrame = true;
      }
      elapsedAccum += clipDur;
    }
  } finally {
    if (bgSourceNode) {
      try {
        bgSourceNode.stop();
      } catch {
        // Ignore already-stopped source
      }
    }
    video.pause();
    video.src = '';
    if (recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
    }
    if (audioCtx) {
      await audioCtx.close().catch(() => undefined);
    }
    canvasStream.getTracks().forEach((t) => t.stop());
  }

  if (callbacks.shouldCancel?.()) {
    throw new Error('CANCELLED');
  }

  const outMime = chunks[0]?.type || mimeInfo.mimeType || 'video/webm';
  const actualExt: 'webm' | 'mp4' = outMime.includes('mp4') ? 'mp4' : 'webm';
  const blob = new Blob(chunks, { type: outMime });
  callbacks.onProgress?.(100, clips.length - 1);

  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: buildMergedFilename(actualExt),
    mimeType: outMime,
    extension: actualExt,
    width: dstW,
    height: dstH,
    durationSec: totalDur,
    sizeBytes: blob.size,
    isFallback: opts.format === 'mp4' && actualExt !== 'mp4',
  };
}

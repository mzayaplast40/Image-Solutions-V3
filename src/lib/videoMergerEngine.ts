import { pickSupportedMimeType, toEvenDimension } from './screenRecorderEngine.ts';

export type MergeAspectMode = 'first' | '16:9' | '9:16' | '1:1' | '4:5';
export type MergeBgMode = 'blur' | 'black';
export type MergeQuality = '720p' | '1080p';
export type MergeOutputFormat = 'webm' | 'mp4';

export interface MergeClipItem {
  id: string;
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
  thumbnailUrl?: string;
}

export interface MergeExportOptions {
  aspect: MergeAspectMode;
  bgMode: MergeBgMode;
  fadeSec: number;
  quality: MergeQuality;
  format: MergeOutputFormat;
  keepAudio: boolean;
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

export function totalMergedDuration(clips: Pick<MergeClipItem, 'trimStart' | 'trimEnd'>[]): number {
  let sum = 0;
  for (const c of clips) {
    sum += Math.max(0, c.trimEnd - c.trimStart);
  }
  return Number(sum.toFixed(2));
}

export function estimateMergedSizeBytes(totalSec: number, quality: MergeQuality): number {
  const safeSec = Math.max(0, Number.isFinite(totalSec) ? totalSec : 0);
  const bps = quality === '1080p' ? 5_200_000 : 2_800_000;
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
    thumbnailUrl,
  };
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
  const bitrateBps = opts.quality === '1080p' ? 5_200_000 : 2_800_000;

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  const video = document.createElement('video');
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';

  const canvasStream = canvas.captureStream(30);
  const outputTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  // Mix clip audio through Web Audio API so transitions & mutes stay glitch-free
  let audioCtx: AudioContext | null = null;
  let gainNode: GainNode | null = null;
  if (opts.keepAudio && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => undefined);
      }
      const source = audioCtx.createMediaElementSource(video);
      gainNode = audioCtx.createGain();
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(gainNode);
      gainNode.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => outputTracks.push(t));
    } catch {
      // Fallback to silent merge if Web Audio cannot attach element
      audioCtx = null;
      gainNode = null;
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
  let elapsedAccum = 0;

  try {
    for (let i = 0; i < clips.length; i++) {
      if (callbacks.shouldCancel?.()) break;
      const clip = clips[i];
      const clipDur = Math.max(0.1, clip.trimEnd - clip.trimStart);
      const isFirst = i === 0;
      const isLast = i === clips.length - 1;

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
          const alpha = computeFadeAlpha(relTime, clipDur, opts.fadeSec, isFirst, isLast);
          if (gainNode && audioCtx) {
            const targetGain = clip.muted || !opts.keepAudio ? 0 : alpha;
            gainNode.gain.setValueAtTime(targetGain, audioCtx.currentTime);
          }

          paintVideoFrameToCanvas(
            ctx,
            video,
            video.videoWidth || clip.width,
            video.videoHeight || clip.height,
            dstW,
            dstH,
            opts.bgMode,
            alpha
          );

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

      elapsedAccum += clipDur;
    }
  } finally {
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

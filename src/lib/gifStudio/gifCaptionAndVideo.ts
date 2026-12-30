// Video frame extraction (requestVideoFrameCallback + seeked fallback, ImageBitmap.close() cleanup),
// bounded 8-in-flight worker streaming, and RTL-safe auto-fit meme/caption Canvas renderer.

import {
  blendRgbaFrames,
  computeSpeedRampDelay,
  downsampleRgbaTo64,
} from './gifCodecCore.ts';
import type {
  CaptionLayer,
  GifFitMode,
  GifStudioSettings,
  GifWorkerInMessage,
  GifWorkerOutMessage,
} from './gifStudioTypes.ts';

export interface TimelineFrame {
  id: string;
  name: string;
  delayMs: number;
  width: number;
  height: number;
  thumbUrl: string;
  source: HTMLImageElement | HTMLCanvasElement;
  sig64: Uint8Array;
}

export function computeFitRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fitMode: GifFitMode
): { dx: number; dy: number; dw: number; dh: number } {
  const sw = Math.max(1, srcW);
  const sh = Math.max(1, srcH);
  const scale = fitMode === 'cover' ? Math.max(dstW / sw, dstH / sh) : Math.min(dstW / sw, dstH / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  return {
    dx: (dstW - dw) / 2,
    dy: (dstH - dh) / 2,
    dw,
    dh,
  };
}

function getSourceDims(src: HTMLImageElement | HTMLCanvasElement): { w: number; h: number } {
  if (src instanceof HTMLImageElement) {
    return { w: src.naturalWidth || src.width || 1, h: src.naturalHeight || src.height || 1 };
  }
  return { w: src.width || 1, h: src.height || 1 };
}

// ==========================================
// Auto-Fit RTL-Safe Caption & Meme Renderer
// ==========================================
function containsRtlChars(text: string): boolean {
  return /[\u0590-\u08FF]/.test(text);
}

function wrapTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export function drawCaptionLayerOnCtx(
  ctx: CanvasRenderingContext2D,
  layer: CaptionLayer,
  canvasW: number,
  canvasH: number,
  frameIdx: number
): void {
  if (!layer.text.trim()) return;
  if (frameIdx < layer.startFrame || frameIdx > layer.endFrame) return;

  const isRtl =
    layer.direction === 'rtl' ||
    (layer.direction === 'auto' && containsRtlChars(layer.text));

  const scale = Math.max(0.45, Math.min(2.5, Math.min(canvasW, canvasH) / 420));
  const boxMaxWidth = Math.max(80, canvasW * Math.max(0.25, Math.min(0.94, layer.widthRatio)));
  const maxBoxHeight = canvasH * 0.44;

  const baseFont =
    layer.style === 'impact' && !isRtl
      ? 'Impact, "Arial Black", "IBM Plex Sans Arabic", sans-serif'
      : '"IBM Plex Sans Arabic", "Cairo", "Tajawal", ui-sans-serif, system-ui, sans-serif';

  // Auto-fit: shrink font size until all wrapped lines fit cleanly inside box width & height
  let fontSize = Math.max(12, Math.round(layer.fontSize * scale));
  let lines: string[] = [];
  let lineHeight = fontSize * 1.24;

  while (fontSize >= 11) {
    ctx.font = `800 ${fontSize}px ${baseFont}`;
    lines = wrapTextToWidth(ctx, layer.text, boxMaxWidth - 16 * scale);
    lineHeight = fontSize * 1.25;
    const widest = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
    const totalH = lines.length * lineHeight;
    if (widest <= boxMaxWidth && totalH <= maxBoxHeight) {
      break;
    }
    fontSize -= 2;
  }

  const totalTextH = lines.length * lineHeight;
  const cx = Math.max(20, Math.min(canvasW - 20, layer.x * canvasW));
  const cy = Math.max(lineHeight / 2 + 8, Math.min(canvasH - totalTextH / 2 - 8, layer.y * canvasH));

  ctx.save();
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.font = `800 ${fontSize}px ${baseFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (layer.style === 'modern-bar') {
    const barPadY = Math.round(10 * scale);
    const barH = totalTextH + barPadY * 2;
    const barY = Math.max(0, Math.min(canvasH - barH, cy - barH / 2));
    ctx.fillStyle = layer.bgColor || 'rgba(15, 23, 42, 0.86)';
    ctx.fillRect(0, barY, canvasW, barH);

    ctx.fillStyle = layer.color || '#FFFFFF';
    lines.forEach((line, i) => {
      const ly = barY + barPadY + lineHeight * (i + 0.5);
      ctx.fillText(line, canvasW / 2, ly);
    });
    ctx.restore();
    return;
  }

  if (layer.style === 'floating') {
    const widest = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
    const padX = Math.round(14 * scale);
    const padY = Math.round(8 * scale);
    const bw = Math.min(canvasW - 16, widest + padX * 2);
    const bh = totalTextH + padY * 2;
    const bx = Math.max(8, Math.min(canvasW - bw - 8, cx - bw / 2));
    const by = Math.max(8, Math.min(canvasH - bh - 8, cy - bh / 2));

    ctx.fillStyle = layer.bgColor || 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, Math.round(10 * scale));
    ctx.fill();

    ctx.fillStyle = layer.color || '#FFFFFF';
    lines.forEach((line, i) => {
      const ly = by + padY + lineHeight * (i + 0.5);
      ctx.fillText(line, bx + bw / 2, ly);
    });
    ctx.restore();
    return;
  }

  // Classic outlined Impact / Meme text
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.16));
  ctx.strokeStyle = layer.strokeColor || '#000000';
  ctx.fillStyle = layer.color || '#FFFFFF';

  const startY = cy - totalTextH / 2 + lineHeight / 2;
  lines.forEach((line, i) => {
    const ly = startY + i * lineHeight;
    ctx.strokeText(line, cx, ly);
    ctx.fillText(line, cx, ly);
  });

  ctx.restore();
}

export function composeFrameToCanvas(
  targetCanvas: HTMLCanvasElement,
  frame: TimelineFrame,
  frameIdx: number,
  totalFrames: number,
  settings: GifStudioSettings,
  captions: readonly CaptionLayer[],
  watermarkLabel: string,
  isRtlUi: boolean
): void {
  const w = settings.transparentSquarePad ? Math.max(settings.width, settings.height) : settings.width;
  const h = settings.transparentSquarePad ? w : settings.height;
  targetCanvas.width = w;
  targetCanvas.height = h;

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const transparent = settings.transparentBg || settings.transparentSquarePad;
  if (!transparent) {
    ctx.fillStyle = settings.bgColor || '#0F172A';
    ctx.fillRect(0, 0, w, h);
  }

  const effectiveFit: GifFitMode = settings.transparentSquarePad ? 'contain' : settings.fitMode;
  const { w: sw, h: sh } = getSourceDims(frame.source);
  const rect = computeFitRect(sw, sh, w, h, effectiveFit);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frame.source, rect.dx, rect.dy, rect.dw, rect.dh);

  for (const cap of captions) {
    drawCaptionLayerOnCtx(ctx, cap, w, h, frameIdx);
  }

  if (settings.showProgressBar && totalFrames > 1) {
    const barH = Math.max(3, Math.round(h * 0.014));
    const ratio = (frameIdx + 1) / totalFrames;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, h - barH, w, barH);
    ctx.fillStyle = settings.progressBarColor || '#8B5CF6';
    if (isRtlUi) {
      ctx.fillRect(w * (1 - ratio), h - barH, w * ratio, barH);
    } else {
      ctx.fillRect(0, h - barH, w * ratio, barH);
    }
  }

  if (settings.watermarkEnabled && watermarkLabel) {
    const fs = Math.max(10, Math.round(Math.min(w, h) * 0.032));
    ctx.font = `600 ${fs}px "IBM Plex Sans Arabic", ui-sans-serif, sans-serif`;
    ctx.direction = isRtlUi ? 'rtl' : 'ltr';
    const tw = ctx.measureText(watermarkLabel).width;
    const padX = Math.round(fs * 0.65);
    const padY = Math.round(fs * 0.35);
    const margin = Math.round(fs * 0.7);
    const bx = isRtlUi ? margin : w - tw - padX * 2 - margin;
    const by = h - fs - padY * 2 - margin - (settings.showProgressBar ? Math.round(h * 0.02) : 0);
    ctx.fillStyle = 'rgba(15,23,42,0.48)';
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + padX * 2, fs + padY * 2, 999);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(watermarkLabel, bx + (tw + padX * 2) / 2, by + (fs + padY * 2) / 2 + 0.5);
  }

  ctx.restore();
}

// ==========================================
// Main-Thread Video Frame Extractor (rVFC + seeked fallback)
// ==========================================
type VideoWithRVFC = HTMLVideoElement;

function seekVideoAndWaitFrame(video: VideoWithRVFC, timeSec: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted'));
      return;
    }

    let settled = false;
    let rvfcId: number | null = null;
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
      if (rvfcId !== null && video.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(rvfcId);
      }
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Video seek failed'));
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Aborted'));
    };

    const onSeeked = () => {
      if (typeof video.requestVideoFrameCallback === 'function') {
        rvfcId = video.requestVideoFrameCallback(() => finish());
        // Safety timeout if rVFC doesn't fire on paused video in some browsers
        window.setTimeout(finish, 90);
      } else {
        finish();
      }
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });

    if (Math.abs(video.currentTime - timeSec) < 0.008 && video.readyState >= 2) {
      onSeeked();
    } else {
      video.currentTime = timeSec;
    }
  });
}

export async function extractVideoTimelineFrames(params: {
  video: HTMLVideoElement;
  startSec: number;
  endSec: number;
  fps: number;
  targetWidth: number;
  targetHeight: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<TimelineFrame[]> {
  const { video, fps, targetWidth, targetHeight, onProgress, signal } = params;
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 6;
  const safeStart = Math.max(0, Math.min(duration - 0.1, params.startSec));
  const maxSpan = Math.min(30, duration - safeStart);
  const safeEnd = Math.max(safeStart + 0.15, Math.min(safeStart + maxSpan, params.endSec));
  const stepSec = 1 / Math.max(2, Math.min(24, fps));

  const timestamps: number[] = [];
  for (let t = safeStart; t <= safeEnd + 1e-4; t += stepSec) {
    timestamps.push(Math.min(duration - 0.01, t));
    if (timestamps.length >= 180) break; // safety cap for memory responsiveness
  }
  if (timestamps.length === 0) timestamps.push(safeStart);

  const vw = video.videoWidth || targetWidth;
  const vh = video.videoHeight || targetHeight;
  const fitScale = Math.min(1, 720 / Math.max(vw, vh));
  const drawW = Math.max(64, Math.round(vw * fitScale));
  const drawH = Math.max(64, Math.round(vh * fitScale));

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 120;
  thumbCanvas.height = Math.max(60, Math.round((drawH / drawW) * 120));
  const thumbCtx = thumbCanvas.getContext('2d');

  const sigCanvas = document.createElement('canvas');
  sigCanvas.width = 64;
  sigCanvas.height = 64;
  const sigCtx = sigCanvas.getContext('2d');

  const delayMs = Math.max(20, Math.round(stepSec * 1000));
  const frames: TimelineFrame[] = [];

  for (let i = 0; i < timestamps.length; i++) {
    if (signal?.aborted) throw new Error('Aborted');

    await seekVideoAndWaitFrame(video as VideoWithRVFC, timestamps[i], signal);

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = drawW;
    frameCanvas.height = drawH;
    const fctx = frameCanvas.getContext('2d');
    if (fctx) {
      if (typeof createImageBitmap === 'function') {
        const bitmap = await createImageBitmap(video);
        try {
          fctx.drawImage(bitmap, 0, 0, drawW, drawH);
        } finally {
          bitmap.close();
        }
      } else {
        fctx.drawImage(video, 0, 0, drawW, drawH);
      }
    }

    let thumbUrl = '';
    if (thumbCtx) {
      thumbCtx.drawImage(frameCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      thumbUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
    }

    let sig64: Uint8Array = new Uint8Array(64 * 64 * 3);
    if (sigCtx) {
      sigCtx.drawImage(frameCanvas, 0, 0, 64, 64);
      const sd = sigCtx.getImageData(0, 0, 64, 64).data;
      sig64 = downsampleRgbaTo64(sd, 64, 64);
    }

    frames.push({
      id: `vframe-${Date.now()}-${i}`,
      name: `frame-${String(i + 1).padStart(3, '0')}.png`,
      delayMs,
      width: drawW,
      height: drawH,
      thumbUrl,
      source: frameCanvas,
      sig64,
    });

    onProgress?.(i + 1, timestamps.length);
  }

  return frames;
}

// ==========================================
// Bounded-Batch Web Worker Encoding Client
// ==========================================
export interface EncodeJobResult {
  format: 'gif' | 'webp' | 'apng';
  mime: string;
  bytes: Uint8Array;
  width: number;
  height: number;
  frameCount: number;
  paletteColors: string[];
  bandingWarning: boolean;
  fitsTarget: boolean;
  attemptsUsed: number;
}

export async function runGifStudioWorkerEncode(params: {
  worker: Worker;
  jobId: number;
  frames: readonly TimelineFrame[];
  settings: GifStudioSettings;
  captions: readonly CaptionLayer[];
  minFrameDelayMs: number;
  watermarkLabel: string;
  isRtlUi: boolean;
  signal: AbortSignal;
  onProgress: (msg: Extract<GifWorkerOutMessage, { type: 'progress' }>) => void;
}): Promise<EncodeJobResult> {
  const { worker, jobId, frames, settings, captions, minFrameDelayMs, watermarkLabel, isRtlUi, signal, onProgress } = params;

  // Build ordered timeline indices (Reverse / Boomerang / Seamless crossfade)
  let seq = frames.map((f, idx) => ({ frame: f, origIdx: idx }));
  if (settings.reverse) {
    seq = [...seq].reverse();
  }
  if (settings.boomerang && seq.length > 2) {
    const inner = seq.slice(1, seq.length - 1).reverse();
    seq = [...seq, ...inner];
  }

  const outW = settings.transparentSquarePad ? Math.max(settings.width, settings.height) : settings.width;
  const outH = settings.transparentSquarePad ? outW : settings.height;

  // Render composed RGBA per sequence step (applying captions, progress bar, speed ramps, seamless crossfade)
  const renderCanvas = document.createElement('canvas');
  const renderedList: { rgba: Uint8ClampedArray; delayMs: number }[] = [];

  for (let i = 0; i < seq.length; i++) {
    if (signal.aborted) throw new Error('Aborted');
    const item = seq[i];
    composeFrameToCanvas(
      renderCanvas,
      item.frame,
      item.origIdx,
      frames.length,
      settings,
      captions,
      watermarkLabel,
      isRtlUi
    );
    const ctx = renderCanvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');

    // Use createImageBitmap round-trip on frame transfer preparation and free bitmap cleanly
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(renderCanvas);
      bmp.close();
    }

    const rgba = ctx.getImageData(0, 0, outW, outH).data;
    const rampedDelay = computeSpeedRampDelay(i, seq.length, item.frame.delayMs, settings.speedRamp);
    renderedList.push({
      rgba,
      delayMs: Math.max(minFrameDelayMs, rampedDelay),
    });
  }

  // Optional "Make seamless" crossfade of last 3 frames toward frame 0
  if (settings.makeSeamless && renderedList.length >= 6) {
    const fadeCount = Math.min(3, Math.floor(renderedList.length / 3));
    const headRgba = renderedList[0].rgba;
    for (let k = 0; k < fadeCount; k++) {
      const targetIdx = renderedList.length - fadeCount + k;
      const alpha = (k + 1) / (fadeCount + 1);
      renderedList[targetIdx] = {
        ...renderedList[targetIdx],
        rgba: blendRgbaFrames(renderedList[targetIdx].rgba, headRgba, alpha),
      };
    }
  }

  return await new Promise<EncodeJobResult>((resolve, reject) => {
    let inFlight = 0;
    const maxInFlight = 8;
    let ackWaiters: Array<() => void> = [];
    let settled = false;

    const cleanup = () => {
      worker.removeEventListener('message', onMsg);
      signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      const cancelMsg: GifWorkerInMessage = { type: 'cancel-job', jobId };
      worker.postMessage(cancelMsg);
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error('Aborted'));
      }
    };

    const onMsg = (ev: MessageEvent<GifWorkerOutMessage>) => {
      const m = ev.data;
      if (m.jobId !== jobId) return;

      if (m.type === 'frame-ack') {
        inFlight = Math.max(0, inFlight - 1);
        const w = ackWaiters.shift();
        if (w) w();
      } else if (m.type === 'progress') {
        onProgress(m);
      } else if (m.type === 'done') {
        settled = true;
        cleanup();
        resolve({
          format: m.format,
          mime: m.mime,
          bytes: new Uint8Array(m.buffer),
          width: m.width,
          height: m.height,
          frameCount: m.frameCount,
          paletteColors: m.paletteColors,
          bandingWarning: m.bandingWarning,
          fitsTarget: m.fitsTarget,
          attemptsUsed: m.attemptsUsed,
        });
      } else if (m.type === 'error') {
        settled = true;
        cleanup();
        reject(new Error(m.aborted ? 'Aborted' : m.message));
      }
    };

    signal.addEventListener('abort', onAbort, { once: true });
    worker.addEventListener('message', onMsg);

    const beginMsg: GifWorkerInMessage = {
      type: 'begin-job',
      totalFrames: renderedList.length,
      config: {
        jobId,
        format: settings.format,
        width: outW,
        height: outH,
        loopCount: settings.loopCount,
        maxColors: settings.maxColors,
        localPalettes: settings.localPalettes,
        dither: settings.dither,
        ditherStrength: settings.ditherStrength,
        transparentBg: settings.transparentBg || settings.transparentSquarePad,
        frameDiffTransparency: settings.frameDiffTransparency,
        webpQuality: settings.webpQuality,
        targetMaxBytes: settings.targetMaxBytes,
        qualityVsSize: settings.qualityVsSize,
        minFrameDelayMs,
      },
    };
    worker.postMessage(beginMsg);

    // Stream frames lazily with max ~8 in-flight unacked frames
    void (async () => {
      for (let i = 0; i < renderedList.length; i++) {
        if (signal.aborted || settled) return;
        while (inFlight >= maxInFlight && !settled && !signal.aborted) {
          await new Promise<void>((res) => ackWaiters.push(res));
        }
        if (signal.aborted || settled) return;

        const rf = renderedList[i];
        const copy = new Uint8ClampedArray(rf.rgba);
        const ab = copy.buffer;
        inFlight++;
        const pushMsg: GifWorkerInMessage = {
          type: 'push-frame',
          jobId,
          index: i,
          width: outW,
          height: outH,
          delayMs: rf.delayMs,
          rgbaBuffer: ab,
        };
        worker.postMessage(pushMsg, [ab]);
      }

      if (!signal.aborted && !settled) {
        const commitMsg: GifWorkerInMessage = { type: 'commit-job', jobId };
        worker.postMessage(commitMsg);
      }
    })();
  });
}

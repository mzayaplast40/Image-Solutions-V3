/// <reference lib="webworker" />

import {
  buildMedianCutPaletteFromRgba,
  encodeGif89aWithFeatures,
  type CoreGifFrame,
} from './gifCodecCore.ts';
import { muxAnimatedWebp, muxApng } from './gifContainers.ts';
import type {
  GifWorkerInMessage,
  GifWorkerOutMessage,
  WorkerEncodeConfig,
} from './gifStudioTypes.ts';

interface StoredWorkerJob {
  config: WorkerEncodeConfig;
  totalFrames: number;
  frames: Map<number, CoreGifFrame>;
  aborted: boolean;
  startedAt: number;
}

const activeJobs = new Map<number, StoredWorkerJob>();

function postOut(msg: GifWorkerOutMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    self.postMessage(msg, transfer);
  } else {
    self.postMessage(msg);
  }
}

function resizeFramesNearestOrCanvas(
  frames: readonly CoreGifFrame[],
  targetW: number,
  targetH: number,
  frameStep: number
): CoreGifFrame[] {
  const out: CoreGifFrame[] = [];
  const canUseOffscreen = typeof OffscreenCanvas !== 'undefined';

  let srcCanvas: OffscreenCanvas | null = null;
  let dstCanvas: OffscreenCanvas | null = null;
  if (canUseOffscreen) {
    srcCanvas = new OffscreenCanvas(frames[0].width, frames[0].height);
    dstCanvas = new OffscreenCanvas(targetW, targetH);
  }

  for (let i = 0; i < frames.length; i += frameStep) {
    const f = frames[i];
    // Accumulate skipped frames' delays so animation timing stays accurate!
    let delaySum = 0;
    for (let k = i; k < Math.min(frames.length, i + frameStep); k++) {
      delaySum += frames[k].delayMs;
    }

    if (f.width === targetW && f.height === targetH) {
      out.push({ rgba: f.rgba, width: targetW, height: targetH, delayMs: delaySum });
      continue;
    }

    if (srcCanvas && dstCanvas) {
      srcCanvas.width = f.width;
      srcCanvas.height = f.height;
      const sctx = srcCanvas.getContext('2d');
      const dctx = dstCanvas.getContext('2d');
      if (sctx && dctx) {
        const imgData = new ImageData(new Uint8ClampedArray(f.rgba), f.width, f.height);
        sctx.putImageData(imgData, 0, 0);
        dctx.clearRect(0, 0, targetW, targetH);
        dctx.imageSmoothingEnabled = true;
        dctx.imageSmoothingQuality = 'high';
        dctx.drawImage(srcCanvas, 0, 0, targetW, targetH);
        const scaled = dctx.getImageData(0, 0, targetW, targetH).data;
        out.push({ rgba: scaled, width: targetW, height: targetH, delayMs: delaySum });
        continue;
      }
    }

    // Fallback nearest-neighbor resize if OffscreenCanvas unavailable
    const dst = new Uint8ClampedArray(targetW * targetH * 4);
    for (let y = 0; y < targetH; y++) {
      const sy = Math.min(f.height - 1, Math.floor((y / targetH) * f.height));
      for (let x = 0; x < targetW; x++) {
        const sx = Math.min(f.width - 1, Math.floor((x / targetW) * f.width));
        const si = (sy * f.width + sx) * 4;
        const di = (y * targetW + x) * 4;
        dst[di] = f.rgba[si];
        dst[di + 1] = f.rgba[si + 1];
        dst[di + 2] = f.rgba[si + 2];
        dst[di + 3] = f.rgba[si + 3];
      }
    }
    out.push({ rgba: dst, width: targetW, height: targetH, delayMs: delaySum });
  }

  return out;
}

async function encodeSingleAttempt(
  job: StoredWorkerJob,
  frames: readonly CoreGifFrame[],
  params: {
    width: number;
    height: number;
    maxColors: number;
    dither: boolean;
    ditherStrength: number;
    webpQuality: number;
  },
  progressOffset: number,
  progressSpan: number
): Promise<{
  bytes: Uint8Array;
  mime: string;
  paletteHex: string[];
  bandingWarning: boolean;
}> {
  const { config } = job;
  const report = (frac: number, phase: 'palette' | 'encoding' | 'optimizing') => {
    const overall = Math.min(0.99, progressOffset + frac * progressSpan);
    const elapsedSec = Math.max(0.05, (performance.now() - job.startedAt) / 1000);
    const etaSec = overall > 0.05 ? Math.max(0, Math.round((elapsedSec / overall) * (1 - overall))) : null;
    postOut({
      type: 'progress',
      jobId: config.jobId,
      phase,
      progress: overall,
      etaSec,
    });
  };

  if (config.format === 'gif') {
    const res = encodeGif89aWithFeatures(frames, {
      width: params.width,
      height: params.height,
      loopCount: config.loopCount,
      maxColors: params.maxColors,
      localPalettes: config.localPalettes,
      dither: params.dither,
      ditherStrength: params.ditherStrength,
      transparentBg: config.transparentBg,
      frameDiffTransparency: config.frameDiffTransparency,
      shouldAbort: () => job.aborted,
      onProgress: (f) => report(f, config.targetMaxBytes > 0 ? 'optimizing' : 'encoding'),
    });
    return {
      bytes: res.bytes,
      mime: 'image/gif',
      paletteHex: res.paletteHex,
      bandingWarning: res.bandingWarning,
    };
  }

  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas is unavailable in this worker context.');
  }

  const off = new OffscreenCanvas(params.width, params.height);
  const ctx = off.getContext('2d');
  if (!ctx) throw new Error('Could not initialize OffscreenCanvas 2D context');

  const palPreview = buildMedianCutPaletteFromRgba(
    [frames[0]],
    Math.min(64, config.maxColors),
    config.transparentBg
  );

  if (config.format === 'webp') {
    const webpFrames: { webpBytes: Uint8Array; delayMs: number }[] = [];
    for (let i = 0; i < frames.length; i++) {
      if (job.aborted) throw new Error('Aborted');
      const f = frames[i];
      ctx.putImageData(new ImageData(new Uint8ClampedArray(f.rgba), params.width, params.height), 0, 0);
      const blob = await off.convertToBlob({ type: 'image/webp', quality: params.webpQuality });
      const buf = new Uint8Array(await blob.arrayBuffer());
      webpFrames.push({
        webpBytes: buf,
        delayMs: Math.max(config.minFrameDelayMs, f.delayMs),
      });
      report((i + 1) / frames.length, config.targetMaxBytes > 0 ? 'optimizing' : 'encoding');
    }
    const muxed = muxAnimatedWebp(webpFrames, {
      width: params.width,
      height: params.height,
      loopCount: config.loopCount,
      hasAlpha: config.transparentBg,
    });
    return {
      bytes: muxed,
      mime: 'image/webp',
      paletteHex: palPreview.hexSwatches.slice(0, 32),
      bandingWarning: false,
    };
  }

  // APNG
  const pngFrames: { pngBytes: Uint8Array; delayMs: number }[] = [];
  for (let i = 0; i < frames.length; i++) {
    if (job.aborted) throw new Error('Aborted');
    const f = frames[i];
    ctx.putImageData(new ImageData(new Uint8ClampedArray(f.rgba), params.width, params.height), 0, 0);
    const blob = await off.convertToBlob({ type: 'image/png' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    pngFrames.push({ pngBytes: buf, delayMs: Math.max(10, f.delayMs) });
    report((i + 1) / frames.length, config.targetMaxBytes > 0 ? 'optimizing' : 'encoding');
  }
  const muxed = muxApng(pngFrames, {
    width: params.width,
    height: params.height,
    loopCount: config.loopCount,
  });
  return {
    bytes: muxed,
    mime: 'image/png',
    paletteHex: palPreview.hexSwatches.slice(0, 32),
    bandingWarning: false,
  };
}

async function runJobEncoding(job: StoredWorkerJob): Promise<void> {
  const { config } = job;
  const orderedFrames: CoreGifFrame[] = [];
  for (let i = 0; i < job.totalFrames; i++) {
    const f = job.frames.get(i);
    if (f) orderedFrames.push(f);
  }

  if (orderedFrames.length === 0) {
    throw new Error('No frames received');
  }

  const targetBytes = config.targetMaxBytes;
  if (targetBytes <= 0) {
    const res = await encodeSingleAttempt(
      job,
      orderedFrames,
      {
        width: config.width,
        height: config.height,
        maxColors: config.maxColors,
        dither: config.dither,
        ditherStrength: config.ditherStrength,
        webpQuality: config.webpQuality,
      },
      0.05,
      0.95
    );
    const ab = res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength) as ArrayBuffer;
    postOut(
      {
        type: 'done',
        jobId: config.jobId,
        format: config.format,
        mime: res.mime,
        buffer: ab,
        byteLength: res.bytes.byteLength,
        width: config.width,
        height: config.height,
        frameCount: orderedFrames.length,
        paletteColors: res.paletteHex,
        bandingWarning: res.bandingWarning,
        fitsTarget: true,
        attemptsUsed: 1,
      },
      [ab]
    );
    return;
  }

  // Binary-search Target-Size Engine (max 6 attempts, reusing collected frames)
  const maxAttempts = 6;
  let lo = 0;
  let hi = 1;
  // Bias initial guess using qualityVsSize slider (0..100)
  let t = Math.max(0.25, Math.min(1, config.qualityVsSize / 100));

  let bestFitting: {
    bytes: Uint8Array;
    mime: string;
    width: number;
    height: number;
    frameCount: number;
    paletteHex: string[];
    bandingWarning: boolean;
  } | null = null;

  let smallestFallback: {
    bytes: Uint8Array;
    mime: string;
    width: number;
    height: number;
    frameCount: number;
    paletteHex: string[];
    bandingWarning: boolean;
  } | null = null;

  let attemptsUsed = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (job.aborted) throw new Error('Aborted');
    attemptsUsed = attempt;

    // Preserve exact sticker dimensions if <= 512px target; only downscale dimensions when needed or large GIF
    const allowDownscale = config.width > 512 || config.height > 512 || t < 0.38;
    const dimScale = allowDownscale ? 0.55 + t * 0.45 : 1;
    const w = Math.max(64, Math.round(config.width * dimScale));
    const h = Math.max(64, Math.round(config.height * dimScale));

    const frameStep = t < 0.25 && orderedFrames.length >= 12 ? 3 : t < 0.55 && orderedFrames.length >= 6 ? 2 : 1;
    const candidateFrames = resizeFramesNearestOrCanvas(orderedFrames, w, h, frameStep);

    const colors = Math.max(24, Math.min(config.maxColors, Math.round(24 + t * (config.maxColors - 24))));
    const webpQ = Math.max(0.32, Math.min(0.95, 0.32 + t * 0.63));
    const ditherStrength = config.dither ? Math.max(0.25, config.ditherStrength * (0.4 + 0.6 * t)) : 0;

    const span = 0.9 / maxAttempts;
    const res = await encodeSingleAttempt(
      job,
      candidateFrames,
      {
        width: w,
        height: h,
        maxColors: colors,
        dither: config.dither && ditherStrength > 0.1,
        ditherStrength,
        webpQuality: webpQ,
      },
      0.05 + (attempt - 1) * span,
      span
    );

    if (!smallestFallback || res.bytes.byteLength < smallestFallback.bytes.byteLength) {
      smallestFallback = {
        bytes: res.bytes,
        mime: res.mime,
        width: w,
        height: h,
        frameCount: candidateFrames.length,
        paletteHex: res.paletteHex,
        bandingWarning: res.bandingWarning,
      };
    }

    if (res.bytes.byteLength <= targetBytes) {
      bestFitting = {
        bytes: res.bytes,
        mime: res.mime,
        width: w,
        height: h,
        frameCount: candidateFrames.length,
        paletteHex: res.paletteHex,
        bandingWarning: res.bandingWarning,
      };
      if (t >= 0.96 || res.bytes.byteLength >= targetBytes * 0.86) {
        break; // Sweet spot reached
      }
      lo = t;
      t = (lo + hi) / 2;
    } else {
      hi = t;
      t = attempt === 1 ? Math.max(0.05, t * 0.5) : (lo + hi) / 2;
    }
  }

  const chosen = bestFitting ?? smallestFallback;
  if (!chosen) throw new Error('Encoding produced no output');

  const fitsTarget = chosen.bytes.byteLength <= targetBytes;
  const ab = chosen.bytes.buffer.slice(chosen.bytes.byteOffset, chosen.bytes.byteOffset + chosen.bytes.byteLength) as ArrayBuffer;

  postOut(
    {
      type: 'done',
      jobId: config.jobId,
      format: config.format,
      mime: chosen.mime,
      buffer: ab,
      byteLength: chosen.bytes.byteLength,
      width: chosen.width,
      height: chosen.height,
      frameCount: chosen.frameCount,
      paletteColors: chosen.paletteHex,
      bandingWarning: chosen.bandingWarning,
      fitsTarget,
      attemptsUsed,
    },
    [ab]
  );
}

self.onmessage = async (ev: MessageEvent<GifWorkerInMessage>) => {
  const msg = ev.data;

  if (msg.type === 'cancel-job') {
    const job = activeJobs.get(msg.jobId);
    if (job) {
      job.aborted = true;
      activeJobs.delete(msg.jobId);
    }
    return;
  }

  if (msg.type === 'begin-job') {
    activeJobs.set(msg.config.jobId, {
      config: msg.config,
      totalFrames: msg.totalFrames,
      frames: new Map(),
      aborted: false,
      startedAt: performance.now(),
    });
    return;
  }

  if (msg.type === 'push-frame') {
    const job = activeJobs.get(msg.jobId);
    if (!job || job.aborted) return;
    job.frames.set(msg.index, {
      rgba: new Uint8ClampedArray(msg.rgbaBuffer),
      width: msg.width,
      height: msg.height,
      delayMs: msg.delayMs,
    });
    postOut({ type: 'frame-ack', jobId: msg.jobId, index: msg.index });
    return;
  }

  if (msg.type === 'commit-job') {
    const job = activeJobs.get(msg.jobId);
    if (!job) return;
    try {
      await runJobEncoding(job);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Worker encoding failed';
      postOut({
        type: 'error',
        jobId: msg.jobId,
        message,
        aborted: job.aborted || message === 'Aborted',
      });
    } finally {
      activeJobs.delete(msg.jobId);
    }
  }
};

/**
 * Seamless Exponential Infinite Zoom Animation Engine.
 * Uses complex-logarithm Droste mapping so loop phase t in [0, 1) completes
 * an exact integer number of recursive cycles — guaranteeing frame 0 and frame 1
 * match seamlessly with zero jump, fade hack, or stall.
 */

import { renderDrosteBuffer, type DrosteBlendMode } from './drosteSpiralEngine.ts';
import { buildGif89aBytes, msToCentiseconds, type GifFrameInput } from './gifEncoderEngine.ts';
import { pickSupportedMimeType, toEvenDimension } from './screenRecorderEngine.ts';

export type InfiniteZoomDirection = 'in' | 'out';
export type InfiniteZoomFormat = 'gif' | 'webm' | 'mp4';
export type InfiniteZoomSize = 400 | 720 | 1080;
export type InfiniteZoomFps = 24 | 30 | 50;
export type InfiniteZoomAA = 1 | 2;

export interface InfiniteZoomConfig {
  /** Nested copy scale relative to outer frame, percentage (15..80). */
  innerScalePct: number;
  /** Horizontal zoom anchor center X percentage (0..100). */
  centerX: number;
  /** Vertical zoom anchor center Y percentage (0..100). */
  centerY: number;
  /** Per-level twist rotation in degrees (-180..180). */
  twistDeg: number;
  /** Zoom direction: 'in' (zoom inward) or 'out' (zoom outward). */
  direction: InfiniteZoomDirection;
  /** Loop duration in seconds (1.5..12). */
  durationSec: number;
  /** Integer recursive cycles completed per loop (1..4) for seamless wrap. */
  cyclesPerLoop: number;
  /** Number of spiral strands/arms (-6..6; 0 = straight zoom). */
  strands: number;
  /** Static global frame rotation in degrees (-180..180). */
  globalRotationDeg: number;
  /** Blend mode: 'above' or 'behind' (shows inside PNG alpha cutouts). */
  blendMode: DrosteBlendMode;
  /** Export format: 'gif', 'webm', or 'mp4'. */
  exportFormat: InfiniteZoomFormat;
  /** Export max dimension in px (400, 720, 1080). */
  exportSize: InfiniteZoomSize;
  /** Export frames per second (24, 30, 50). */
  fps: InfiniteZoomFps;
  /** Supersampling anti-aliasing (1x, 2x). */
  antiAliasing: InfiniteZoomAA;
  /** Preserve transparency in GIF export. */
  preserveTransparency: boolean;
  /** Background fallback color when transparency is disabled or for video. */
  bgColor: string;
}

export const DEFAULT_INFINITE_ZOOM_CONFIG: InfiniteZoomConfig = {
  innerScalePct: 45,
  centerX: 50,
  centerY: 50,
  twistDeg: 0,
  direction: 'in',
  durationSec: 3,
  cyclesPerLoop: 1,
  strands: 0,
  globalRotationDeg: 0,
  blendMode: 'above',
  exportFormat: 'gif',
  exportSize: 720,
  fps: 24,
  antiAliasing: 1,
  preserveTransparency: false,
  bgColor: '#0F172A',
};

export interface InfiniteZoomExportResult {
  blob: Blob;
  actualFormat: InfiniteZoomFormat;
  mimeType: string;
  isFallback: boolean;
  filename: string;
  width: number;
  height: number;
  frameCount: number;
}

export function clampInfiniteZoomConfig(config: InfiniteZoomConfig): InfiniteZoomConfig {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const exportSize: InfiniteZoomSize =
    config.exportSize === 1080 ? 1080 : config.exportSize === 400 ? 400 : 720;
  const fps: InfiniteZoomFps = config.fps === 50 ? 50 : config.fps === 30 ? 30 : 24;
  const exportFormat: InfiniteZoomFormat =
    config.exportFormat === 'mp4' ? 'mp4' : config.exportFormat === 'webm' ? 'webm' : 'gif';
  return {
    innerScalePct: clamp(Math.round(config.innerScalePct), 15, 80),
    centerX: clamp(Math.round(config.centerX * 10) / 10, 0, 100),
    centerY: clamp(Math.round(config.centerY * 10) / 10, 0, 100),
    twistDeg: clamp(Math.round(config.twistDeg), -180, 180),
    direction: config.direction === 'out' ? 'out' : 'in',
    durationSec: clamp(Math.round(config.durationSec * 2) / 2, 1.5, 12),
    cyclesPerLoop: clamp(Math.round(config.cyclesPerLoop), 1, 4),
    strands: clamp(Math.round(config.strands), -6, 6),
    globalRotationDeg: clamp(Math.round(config.globalRotationDeg), -180, 180),
    blendMode: config.blendMode === 'behind' ? 'behind' : 'above',
    exportFormat,
    exportSize,
    fps,
    antiAliasing: config.antiAliasing === 2 ? 2 : 1,
    preserveTransparency: Boolean(config.preserveTransparency),
    bgColor: /^#[0-9a-fA-F]{6}$/.test(config.bgColor) ? config.bgColor : '#0F172A',
  };
}

/**
 * Compute output frame dimensions preserving aspect ratio and ensuring even width/height.
 */
export function computeInfiniteZoomDimensions(
  srcW: number,
  srcH: number,
  targetMax: number
): { width: number; height: number } {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const scale = targetMax / Math.max(safeW, safeH);
  return {
    width: toEvenDimension(Math.max(16, Math.round(safeW * scale))),
    height: toEvenDimension(Math.max(16, Math.round(safeH * scale))),
  };
}

/**
 * Pure seamless zoom phase helper mapping normalized loop phase t in [0, 1)
 * to exact periodic zoom percentage for renderDrosteBuffer.
 * Note: at t=0 and t=1, phase advances by exact integer cyclesPerLoop * 100%.
 */
export function computeZoomPctAtPhase(
  t: number,
  direction: InfiniteZoomDirection,
  cyclesPerLoop: number
): number {
  const wrappedT = ((t % 1) + 1) % 1;
  const sign = direction === 'out' ? 1 : -1;
  const cycles = Math.max(1, Math.min(4, Math.round(cyclesPerLoop)));
  // Keep zoomPct mapped modulo 100% (1 exact log-period) since Droste lattice is 100%-periodic
  const raw = sign * wrappedT * cycles * 100;
  return ((raw % 100) + 100) % 100;
}

/**
 * Total unique frame count for a seamless loop (t = 0 .. (N-1)/N, never repeating t=1).
 */
export function computeTotalLoopFrames(
  durationSec: number,
  fps: InfiniteZoomFps,
  cap = 360
): number {
  const raw = Math.max(2, Math.round(durationSec * fps));
  return Math.min(cap, raw);
}

/**
 * Pure helper building a readable export filename.
 */
export function buildInfiniteZoomFilename(
  baseName: string,
  format: InfiniteZoomFormat,
  size: InfiniteZoomSize
): string {
  const safeBase = (baseName || 'infinite-zoom').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 48);
  return `${safeBase || 'infinite-zoom'}-${size}px.${format}`;
}

/**
 * Renders one seamless animation frame RGBA buffer at normalized phase t in [0, 1).
 */
export function renderInfiniteZoomFrameBuffer(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  config: InfiniteZoomConfig,
  phaseT: number,
  aaOverride?: InfiniteZoomAA
): Uint8ClampedArray<ArrayBuffer> {
  const safe = clampInfiniteZoomConfig(config);
  const aa = aaOverride ?? safe.antiAliasing;
  const zoomPct = computeZoomPctAtPhase(phaseT, safe.direction, safe.cyclesPerLoop);

  const spiralPixels = renderDrosteBuffer(
    srcData,
    width,
    height,
    {
      enabled: true,
      innerScalePct: safe.innerScalePct,
      centerX: safe.centerX,
      centerY: safe.centerY,
      twistDeg: safe.twistDeg,
      strands: safe.strands,
      zoomPct,
      globalRotationDeg: safe.globalRotationDeg,
      blendMode: safe.blendMode,
      antiAliasing: aa,
    },
    aa
  );

  // If 'behind' mode, composite original srcData on top of spiralPixels so animation shines
  // exclusively through transparent PNG openings.
  if (safe.blendMode === 'behind') {
    const out = new Uint8ClampedArray(spiralPixels);
    const total = width * height;
    for (let p = 0; p < total; p++) {
      const i = p * 4;
      const sa = srcData[i + 3] / 255;
      if (sa <= 0.001) continue;
      const da = out[i + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA > 1e-5) {
        out[i] = Math.round((srcData[i] * sa + out[i] * da * (1 - sa)) / outA);
        out[i + 1] = Math.round((srcData[i + 1] * sa + out[i + 1] * da * (1 - sa)) / outA);
        out[i + 2] = Math.round((srcData[i + 2] * sa + out[i + 2] * da * (1 - sa)) / outA);
        out[i + 3] = Math.round(outA * 255);
      }
    }
    return out;
  }

  return spiralPixels;
}

/**
 * Generates a vibrant built-in cosmic tunnel demo canvas (100% local, zero external URLs).
 */
export function generateCosmicTunnelDemoCanvas(size = 720): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#0F172A');
  bg.addColorStop(0.5, '#4C1D95');
  bg.addColorStop(1, '#DB2777');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Geometric neon portal frame
  const m = size * 0.07;
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = Math.max(6, size * 0.018);
  ctx.strokeRect(m, m, size - m * 2, size - m * 2);

  // Inner golden accent diamonds
  const m2 = size * 0.14;
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = Math.max(4, size * 0.01);
  ctx.strokeRect(m2, m2, size - m2 * 2, size - m2 * 2);

  // Corner luminous orbs
  const pts = [
    [m, m],
    [size - m, m],
    [size - m, size - m],
    [m, size - m],
  ];
  for (const [x, y] of pts) {
    const rg = ctx.createRadialGradient(x, y, 2, x, y, size * 0.08);
    rg.addColorStop(0, '#FFFFFF');
    rg.addColorStop(0.4, '#F472B6');
    rg.addColorStop(1, 'rgba(244,114,182,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '0F172A';
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function flattenOverBg(
  rgba: Uint8ClampedArray,
  bgHex: string
): Uint8ClampedArray<ArrayBuffer> {
  const [br, bg, bb] = parseHexColor(bgHex);
  const out = new Uint8ClampedArray(new ArrayBuffer(rgba.length));
  const total = rgba.length / 4;
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const a = rgba[i + 3] / 255;
    out[i] = Math.round(rgba[i] * a + br * (1 - a));
    out[i + 1] = Math.round(rgba[i + 1] * a + bg * (1 - a));
    out[i + 2] = Math.round(rgba[i + 2] * a + bb * (1 - a));
    out[i + 3] = 255;
  }
  return out;
}

function prepareSourceBuffer(
  source: HTMLImageElement | HTMLCanvasElement,
  width: number,
  height: number
): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Uint8ClampedArray(width * height * 4);
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

/**
 * Exports a seamless infinite zoom animated GIF89a (100% browser-local).
 */
export async function exportInfiniteZoomGif(
  source: HTMLImageElement | HTMLCanvasElement,
  config: InfiniteZoomConfig,
  baseName: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<InfiniteZoomExportResult> {
  const safe = clampInfiniteZoomConfig(config);
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const { width, height } = computeInfiniteZoomDimensions(srcW, srcH, safe.exportSize);

  const srcData = prepareSourceBuffer(source, width, height);
  // Keep GIF frame count practical & smooth (max 96 frames for snappy local encoding)
  const effectiveFps = Math.min(safe.fps, 24);
  const frameCount = computeTotalLoopFrames(safe.durationSec, effectiveFps as InfiniteZoomFps, 96);
  const delayCs = msToCentiseconds((safe.durationSec * 1000) / frameCount);

  const frames: GifFrameInput[] = [];
  for (let k = 0; k < frameCount; k++) {
    if (signal?.aborted) throw new Error('CANCELLED');
    const t = k / frameCount;
    const raw = renderInfiniteZoomFrameBuffer(srcData, width, height, safe, t, safe.antiAliasing);
    const finalRgba = safe.preserveTransparency ? raw : flattenOverBg(raw, safe.bgColor);
    frames.push({ rgba: finalRgba, width, height, delayCs });
    onProgress?.(Math.round(((k + 1) / frameCount) * 80));
    if (k % 3 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  if (signal?.aborted) throw new Error('CANCELLED');
  const bytes = buildGif89aBytes(frames, {
    width,
    height,
    loopCount: 0,
    maxColors: 256,
    transparent: safe.preserveTransparency,
  });
  onProgress?.(100);

  const blob = new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
  return {
    blob,
    actualFormat: 'gif',
    mimeType: 'image/gif',
    isFallback: false,
    filename: buildInfiniteZoomFilename(baseName, 'gif', safe.exportSize),
    width,
    height,
    frameCount,
  };
}

/**
 * Exports a seamless infinite zoom WebM / MP4 video via Canvas captureStream + MediaRecorder.
 */
export async function exportInfiniteZoomVideo(
  source: HTMLImageElement | HTMLCanvasElement,
  config: InfiniteZoomConfig,
  baseName: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<InfiniteZoomExportResult> {
  const safe = clampInfiniteZoomConfig(config);
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const { width, height } = computeInfiniteZoomDimensions(srcW, srcH, safe.exportSize);

  const desired: 'webm' | 'mp4' = safe.exportFormat === 'mp4' ? 'mp4' : 'webm';
  const picked = pickSupportedMimeType(desired);
  if (!picked.mimeType) {
    // Cleanly throw so UI can inform user
    throw new Error('NO_RECORDER_SUPPORT');
  }

  const actualFormat: InfiniteZoomFormat = picked.mimeType.includes('mp4') ? 'mp4' : 'webm';
  const isFallback = desired === 'mp4' && actualFormat === 'webm';

  const srcData = prepareSourceBuffer(source, width, height);
  const frameCount = computeTotalLoopFrames(safe.durationSec, safe.fps, 240);
  const frameMs = (safe.durationSec * 1000) / frameCount;

  // Pre-render exact loop frames first so playback recording hits exact frame pacing!
  const renderedFrames: Uint8ClampedArray<ArrayBuffer>[] = [];
  for (let k = 0; k < frameCount; k++) {
    if (signal?.aborted) throw new Error('CANCELLED');
    const t = k / frameCount;
    const raw = renderInfiniteZoomFrameBuffer(srcData, width, height, safe, t, safe.antiAliasing);
    renderedFrames.push(flattenOverBg(raw, safe.bgColor));
    onProgress?.(Math.round(((k + 1) / frameCount) * 65));
    if (k % 2 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  // Paint frame 0 before starting recorder
  ctx.putImageData(new ImageData(renderedFrames[0], width, height), 0, 0);

  const stream = canvas.captureStream(safe.fps);
  const bitrate = safe.exportSize === 1080 ? 8_000_000 : safe.exportSize === 720 ? 4_500_000 : 2_000_000;
  const recorder = new MediaRecorder(stream, {
    mimeType: picked.mimeType,
    videoBitsPerSecond: bitrate,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('RECORDER_ERROR'));
  });

  recorder.start();

  try {
    for (let k = 0; k < renderedFrames.length; k++) {
      if (signal?.aborted) {
        recorder.stop();
        throw new Error('CANCELLED');
      }
      ctx.putImageData(new ImageData(renderedFrames[k], width, height), 0, 0);
      onProgress?.(65 + Math.round(((k + 1) / renderedFrames.length) * 35));
      await new Promise((r) => setTimeout(r, Math.max(12, Math.round(frameMs))));
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((tr) => tr.stop());
  }

  await stopped;
  onProgress?.(100);

  const blob = new Blob(chunks, { type: picked.mimeType });
  return {
    blob,
    actualFormat,
    mimeType: picked.mimeType,
    isFallback,
    filename: buildInfiniteZoomFilename(baseName, actualFormat, safe.exportSize),
    width,
    height,
    frameCount,
  };
}

import JSZip from 'jszip';
import { muxApng, muxAnimatedWebp } from '../gifStudio/gifContainers.ts';
import type {
  PlatformSpec,
  StickerComplianceResult,
  StickerExportFormat,
  StickerMotionPreset,
  StickerPackEntry,
  StickerPlatformId,
} from './stickerTypes.ts';

export const STICKER_PACK_MAX_ITEMS = 30;
export const STICKER_TRAY_ICON_SIZE = 96;

export const PLATFORM_SPECS: Record<StickerPlatformId, PlatformSpec> = {
  'whatsapp-static': {
    id: 'whatsapp-static',
    width: 512,
    height: 512,
    maxBytes: 100 * 1024, // <= 100 KB
    recommendedFormat: 'webp',
    supportsApng: false,
    supportsWebp: true,
    supportsPng: true,
  },
  'whatsapp-animated': {
    id: 'whatsapp-animated',
    width: 512,
    height: 512,
    maxBytes: 500 * 1024, // <= 500 KB
    recommendedFormat: 'apng',
    supportsApng: true,
    supportsWebp: true,
    supportsPng: false,
  },
  'telegram-sticker': {
    id: 'telegram-sticker',
    width: 512,
    height: 512,
    maxBytes: 512 * 1024, // <= 512 KB
    recommendedFormat: 'webp',
    supportsApng: true,
    supportsWebp: true,
    supportsPng: true,
  },
  'discord-sticker': {
    id: 'discord-sticker',
    width: 320,
    height: 320,
    maxBytes: 512 * 1024, // <= 512 KB
    recommendedFormat: 'png',
    supportsApng: true,
    supportsWebp: false,
    supportsPng: true,
  },
  'discord-emoji': {
    id: 'discord-emoji',
    width: 128,
    height: 128,
    maxBytes: 256 * 1024 - 1, // < 256 KB
    recommendedFormat: 'png',
    supportsApng: true,
    supportsWebp: true,
    supportsPng: true,
  },
};

export function getPlatformSpec(platformId: StickerPlatformId): PlatformSpec {
  return PLATFORM_SPECS[platformId];
}

export function evaluatePlatformCompliance(
  bytes: number,
  platformId: StickerPlatformId
): StickerComplianceResult {
  const spec = getPlatformSpec(platformId);
  const safeBytes = Math.max(0, Math.round(bytes));
  return {
    passed: safeBytes > 0 && safeBytes <= spec.maxBytes,
    bytes: safeBytes,
    maxBytes: spec.maxBytes,
    platformId,
    ratioPercent: Math.min(200, Math.round((safeBytes / Math.max(1, spec.maxBytes)) * 100)),
  };
}

export function scaleCanvasToDimensions(
  sourceCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number,
  innerScale = 1
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d');
  if (!ctx) return out;
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const s = Math.max(0.55, Math.min(1, innerScale));
  const dw = targetW * s;
  const dh = targetH * s;
  ctx.drawImage(sourceCanvas, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
  return out;
}

/**
 * Lightly posterizes RGB channels (leaving alpha clean) so PNG/APNG deflation packs much tighter
 * when lossless PNG exceeds a tight platform byte cap.
 */
export function quantizeCanvasLevels(sourceCanvas: HTMLCanvasElement, levelsPerChannel: number): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  const sCtx = sourceCanvas.getContext('2d');
  if (!ctx || !sCtx) return sourceCanvas;

  const img = sCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const step = Math.max(1, Math.round(255 / Math.max(4, levelsPerChannel)));
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    d[i] = Math.min(255, Math.round(d[i] / step) * step);
    d[i + 1] = Math.min(255, Math.round(d[i + 1] / step) * step);
    d[i + 2] = Math.min(255, Math.round(d[i + 2] / step) * step);
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export async function canvasToTypedBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/png',
  quality?: number
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error(`Failed to encode ${mime}`));
        else resolve(blob);
      },
      mime,
      mime === 'image/webp' ? Math.max(0.1, Math.min(1, quality ?? 0.88)) : undefined
    );
  });
}

export interface AutoFitResult {
  blob: Blob;
  usedQuality: number;
  width: number;
  height: number;
  compliance: StickerComplianceResult;
}

/**
 * Resizes the sticker canvas to platform dimensions and binary-searches WebP quality
 * (or adaptive PNG quantization) so output meets platform KB guidelines automatically.
 */
export async function autoFitStaticStickerBlob(
  sourceCanvas: HTMLCanvasElement,
  platformId: StickerPlatformId,
  format: 'webp' | 'png',
  autoFitEnabled: boolean,
  preferredWebpQuality: number
): Promise<AutoFitResult> {
  const spec = getPlatformSpec(platformId);
  const scaled = scaleCanvasToDimensions(sourceCanvas, spec.width, spec.height, 1);

  if (format === 'webp') {
    const initialBlob = await canvasToTypedBlob(scaled, 'image/webp', preferredWebpQuality);
    if (!autoFitEnabled || initialBlob.size <= spec.maxBytes) {
      return {
        blob: initialBlob,
        usedQuality: preferredWebpQuality,
        width: spec.width,
        height: spec.height,
        compliance: evaluatePlatformCompliance(initialBlob.size, platformId),
      };
    }

    // Binary search quality between 0.14 and preferredWebpQuality
    let low = 0.14;
    let high = Math.max(0.16, preferredWebpQuality);
    let bestBlob = initialBlob;
    let bestQ = preferredWebpQuality;

    for (let iter = 0; iter < 7; iter++) {
      const mid = (low + high) / 2;
      const trial = await canvasToTypedBlob(scaled, 'image/webp', mid);
      if (trial.size <= spec.maxBytes) {
        bestBlob = trial;
        bestQ = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    // Final fallback at lowest quality if still oversized
    if (bestBlob.size > spec.maxBytes) {
      bestBlob = await canvasToTypedBlob(scaled, 'image/webp', 0.14);
      bestQ = 0.14;
    }

    return {
      blob: bestBlob,
      usedQuality: bestQ,
      width: spec.width,
      height: spec.height,
      compliance: evaluatePlatformCompliance(bestBlob.size, platformId),
    };
  }

  // PNG path
  let bestBlob = await canvasToTypedBlob(scaled, 'image/png');
  if (!autoFitEnabled || bestBlob.size <= spec.maxBytes) {
    return {
      blob: bestBlob,
      usedQuality: 1,
      width: spec.width,
      height: spec.height,
      compliance: evaluatePlatformCompliance(bestBlob.size, platformId),
    };
  }

  // Try adaptive channel quantization & slight inner padding reduction
  const attempts: Array<{ levels: number; scale: number }> = [
    { levels: 32, scale: 1 },
    { levels: 20, scale: 1 },
    { levels: 14, scale: 0.94 },
    { levels: 10, scale: 0.88 },
  ];

  for (const att of attempts) {
    const shrunk = att.scale < 1 ? scaleCanvasToDimensions(sourceCanvas, spec.width, spec.height, att.scale) : scaled;
    const quantized = quantizeCanvasLevels(shrunk, att.levels);
    const trial = await canvasToTypedBlob(quantized, 'image/png');
    if (trial.size < bestBlob.size) {
      bestBlob = trial;
    }
    if (trial.size <= spec.maxBytes) {
      break;
    }
  }

  return {
    blob: bestBlob,
    usedQuality: 1,
    width: spec.width,
    height: spec.height,
    compliance: evaluatePlatformCompliance(bestBlob.size, platformId),
  };
}

function drawMotionFrame(
  baseCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  phase01: number,
  motion: StickerMotionPreset
): void {
  const w = targetCanvas.width;
  const h = targetCanvas.height;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);

  const angle = phase01 * Math.PI * 2;
  if (motion === 'pulse') {
    const s = 0.93 + Math.sin(angle) * 0.065;
    ctx.scale(s, s);
  } else if (motion === 'wiggle') {
    const rot = Math.sin(angle) * 0.085;
    ctx.rotate(rot);
    ctx.scale(0.92, 0.92);
  } else if (motion === 'bounce') {
    const dy = -Math.abs(Math.sin(angle)) * (h * 0.065) + h * 0.02;
    const squash = 1 - Math.abs(Math.sin(angle)) * 0.03;
    ctx.translate(0, dy);
    ctx.scale(0.92 / squash, 0.92 * squash);
  } else if (motion === 'float') {
    const dy = Math.sin(angle) * (h * 0.045);
    const rot = Math.cos(angle) * 0.035;
    ctx.translate(0, dy);
    ctx.rotate(rot);
    ctx.scale(0.93, 0.93);
  }

  ctx.drawImage(baseCanvas, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/**
 * Generates animated APNG (or animated WebP when requested) frames from the live sticker canvas
 * via read-only muxApng/muxAnimatedWebp helpers and trims frame count/quantization to fit byte budgets.
 */
export async function exportAnimatedStickerBlob(
  sourceCanvas: HTMLCanvasElement,
  platformId: StickerPlatformId,
  motion: StickerMotionPreset,
  container: 'apng' | 'webp',
  autoFitEnabled: boolean
): Promise<AutoFitResult> {
  const spec = getPlatformSpec(platformId);
  const w = spec.width;
  const h = spec.height;
  const baseScaled = scaleCanvasToDimensions(sourceCanvas, w, h, 1);

  const frameSchedules = autoFitEnabled
    ? [
        { count: motion === 'none' ? 2 : 10, delayMs: 85, quantLevels: 0 },
        { count: motion === 'none' ? 2 : 8, delayMs: 105, quantLevels: 28 },
        { count: motion === 'none' ? 2 : 6, delayMs: 130, quantLevels: 18 },
      ]
    : [{ count: motion === 'none' ? 2 : 10, delayMs: 85, quantLevels: 0 }];

  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = w;
  frameCanvas.height = h;

  let bestBlob: Blob | null = null;

  for (const sched of frameSchedules) {
    if (container === 'apng') {
      const pngFrames: Array<{ pngBytes: Uint8Array; delayMs: number }> = [];
      for (let i = 0; i < sched.count; i++) {
        const phase = i / sched.count;
        drawMotionFrame(baseScaled, frameCanvas, phase, motion);
        const readyCanvas =
          sched.quantLevels > 0 ? quantizeCanvasLevels(frameCanvas, sched.quantLevels) : frameCanvas;
        const pngBlob = await canvasToTypedBlob(readyCanvas, 'image/png');
        pngFrames.push({
          pngBytes: new Uint8Array(await pngBlob.arrayBuffer()),
          delayMs: sched.delayMs,
        });
      }
      const muxed = muxApng(pngFrames, { width: w, height: h, loopCount: 0 });
      const blob = new Blob([new Uint8Array(muxed)], { type: 'image/png' });
      if (!bestBlob || blob.size < bestBlob.size) bestBlob = blob;
      if (!autoFitEnabled || blob.size <= spec.maxBytes) break;
    } else {
      const webpFrames: Array<{ webpBytes: Uint8Array; delayMs: number }> = [];
      const webpQ = sched.quantLevels > 0 ? 0.52 : 0.78;
      for (let i = 0; i < sched.count; i++) {
        const phase = i / sched.count;
        drawMotionFrame(baseScaled, frameCanvas, phase, motion);
        const wb = await canvasToTypedBlob(frameCanvas, 'image/webp', webpQ);
        webpFrames.push({
          webpBytes: new Uint8Array(await wb.arrayBuffer()),
          delayMs: sched.delayMs,
        });
      }
      const muxed = muxAnimatedWebp(webpFrames, {
        width: w,
        height: h,
        loopCount: 0,
        hasAlpha: true,
      });
      const blob = new Blob([new Uint8Array(muxed)], { type: 'image/webp' });
      if (!bestBlob || blob.size < bestBlob.size) bestBlob = blob;
      if (!autoFitEnabled || blob.size <= spec.maxBytes) break;
    }
  }

  const finalBlob = bestBlob!;
  return {
    blob: finalBlob,
    usedQuality: 1,
    width: w,
    height: h,
    compliance: evaluatePlatformCompliance(finalBlob.size, platformId),
  };
}

/**
 * Renders a 96x96 tray icon PNG for WhatsApp/Telegram/Discord sticker packs from a canvas or data URL.
 */
export async function buildTrayIconBytes(sourceCanvas: HTMLCanvasElement): Promise<Uint8Array> {
  const trayCanvas = scaleCanvasToDimensions(
    sourceCanvas,
    STICKER_TRAY_ICON_SIZE,
    STICKER_TRAY_ICON_SIZE,
    0.94
  );
  const blob = await canvasToTypedBlob(trayCanvas, 'image/png');
  return new Uint8Array(await blob.arrayBuffer());
}

export interface StickerPackZipInput {
  packName: string;
  publisher: string;
  platformId: StickerPlatformId;
  items: readonly StickerPackEntry[];
  trayIconPngBytes: Uint8Array;
}

export interface BuiltStickerPackResult {
  zipBlob: Blob;
  manifestJson: string;
  itemCount: number;
}

/**
 * Bundles up to 30 stickers, a 96x96 tray icon, and a platform manifest.json into a clean ZIP archive.
 */
export async function buildStickerPackZip(input: StickerPackZipInput): Promise<BuiltStickerPackResult> {
  const zip = new JSZip();
  const capped = input.items.slice(0, STICKER_PACK_MAX_ITEMS);
  const safePackName = input.packName.trim() || 'My Sticker Pack';
  const safePublisher = input.publisher.trim() || 'Image Solutions Studio';
  const identifier = safePackName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'custom_sticker_pack';

  const trayFileName = 'tray_icon_96x96.png';
  zip.file(trayFileName, input.trayIconPngBytes);

  const manifestStickers: Array<{
    image_file: string;
    emojis: string[];
    format: StickerExportFormat;
    width: number;
    height: number;
    bytes: number;
  }> = [];

  for (let i = 0; i < capped.length; i++) {
    const item = capped[i];
    const idxStr = String(i + 1).padStart(2, '0');
    const ext = item.format === 'apng' ? 'png' : item.format;
    const filePath = `stickers/sticker_${idxStr}.${ext}`;
    zip.file(filePath, item.bytes);
    manifestStickers.push({
      image_file: filePath,
      emojis: ['✨', '😊'],
      format: item.format,
      width: item.width,
      height: item.height,
      bytes: item.bytes.byteLength,
    });
  }

  const manifest = {
    identifier,
    name: safePackName,
    publisher: safePublisher,
    platform: input.platformId,
    tray_image_file: trayFileName,
    tray_image_size: `${STICKER_TRAY_ICON_SIZE}x${STICKER_TRAY_ICON_SIZE}`,
    max_stickers: STICKER_PACK_MAX_ITEMS,
    sticker_count: manifestStickers.length,
    stickers: manifestStickers,
  };

  const manifestJson = JSON.stringify(manifest, null, 2);
  zip.file('manifest.json', manifestJson);

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    zipBlob,
    manifestJson,
    itemCount: manifestStickers.length,
  };
}

import { buildStylizedStickerBuffers } from './stickerStudio/stickerOutlineEngine.ts';
import type { StickerEmojiOverlay, StickerStylePreset } from './stickerStudio/stickerTypes.ts';

export const STICKER_CANVAS_SIZE = 512;
export const WHATSAPP_MAX_STATIC_BYTES = 100 * 1024; // 100 KB static WebP guideline
export const TELEGRAM_MAX_STATIC_BYTES = 512 * 1024; // 512 KB PNG/WebP guideline

export type StickerShape = 'original' | 'circle' | 'rounded' | 'heart' | 'star';
export type StickerFormat = 'webp' | 'png';
export type StickerTextPosition = 'bottom' | 'top' | 'center';

export interface StickerOptions {
  shape: StickerShape;
  fitMode: 'contain' | 'cover';
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidthPx: number;
  removeEdgeBg: boolean;
  bgTolerance: number;
  captionText: string;
  captionPosition: StickerTextPosition;
  captionColor: string;
  captionStrokeColor: string;
  captionFontSize: number;
  paddingPx: number;
  format: StickerFormat;
  webpQuality: number;
  shadowEnabled: boolean;
  stylePreset?: StickerStylePreset;
  captionDirection?: 'auto' | 'rtl' | 'ltr';
  emojiOverlay?: StickerEmojiOverlay | null;
}

export interface StickerFitRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function computeStickerFitRect(
  srcW: number,
  srcH: number,
  canvasSize: number,
  marginPx: number,
  fitMode: 'contain' | 'cover'
): StickerFitRect {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const safeMargin = Math.max(0, Math.min(canvasSize / 3, marginPx));
  const boxSize = Math.max(1, canvasSize - safeMargin * 2);
  const scale =
    fitMode === 'cover' ? Math.max(boxSize / safeW, boxSize / safeH) : Math.min(boxSize / safeW, boxSize / safeH);
  const dw = safeW * scale;
  const dh = safeH * scale;
  return {
    dx: (canvasSize - dw) / 2,
    dy: (canvasSize - dh) / 2,
    dw,
    dh,
  };
}

/**
 * Flood-fills solid background pixels connected to image borders so photos on plain white/solid
 * backgrounds quickly convert into clean transparent stickers.
 */
export function removeBorderBackgroundRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 32
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  if (width <= 0 || height <= 0 || tolerance <= 0) return out;

  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  let validCount = 0;
  for (const idx of corners) {
    if (out[idx + 3] > 200) {
      refR += out[idx];
      refG += out[idx + 1];
      refB += out[idx + 2];
      validCount++;
    }
  }
  if (validCount === 0) return out;
  refR /= validCount;
  refG /= validCount;
  refB /= validCount;

  const threshSq = tolerance * tolerance * 3;
  const featherSq = (tolerance + 16) * (tolerance + 16) * 3;
  const visited = new Uint8Array(width * height);
  const stack: number[] = [];

  const pushIfSeed = (x: number, y: number) => {
    const p = y * width + x;
    if (visited[p]) return;
    const i = p * 4;
    if (out[i + 3] === 0) {
      visited[p] = 1;
      stack.push(p);
      return;
    }
    const dr = out[i] - refR;
    const dg = out[i + 1] - refG;
    const db = out[i + 2] - refB;
    if (dr * dr + dg * dg + db * db <= threshSq) {
      visited[p] = 1;
      stack.push(p);
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfSeed(x, 0);
    pushIfSeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfSeed(0, y);
    pushIfSeed(width - 1, y);
  }

  while (stack.length > 0) {
    const p = stack.pop()!;
    const x = p % width;
    const y = (p / width) | 0;
    const i = p * 4;
    out[i + 3] = 0;

    const neighbors = [
      x > 0 ? p - 1 : -1,
      x < width - 1 ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y < height - 1 ? p + width : -1,
    ];
    for (const np of neighbors) {
      if (np < 0 || visited[np]) continue;
      const ni = np * 4;
      const dr = out[ni] - refR;
      const dg = out[ni + 1] - refG;
      const db = out[ni + 2] - refB;
      const dSq = dr * dr + dg * dg + db * db;
      if (dSq <= threshSq) {
        visited[np] = 1;
        stack.push(np);
      } else if (dSq <= featherSq) {
        visited[np] = 1;
        const alphaRatio = (dSq - threshSq) / (featherSq - threshSq);
        out[ni + 3] = Math.round(out[ni + 3] * alphaRatio);
      }
    }
  }

  return out;
}

/**
 * Generates a circular-dilated silhouette mask used to draw crisp die-cut sticker outlines.
 * Preserved export consumed read-only by rtlMeme and sticker utilities.
 */
export function buildDilatedOutlineMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  radiusPx: number
): Uint8Array {
  const mask = new Uint8Array(width * height);
  const r = Math.max(0, Math.min(28, Math.round(radiusPx)));
  if (r === 0) return mask;

  const offsets: Array<[number, number]> = [];
  const rSq = r * r;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= rSq) {
        offsets.push([dx, dy]);
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a < 100) continue;
      for (let k = 0; k < offsets.length; k++) {
        const nx = x + offsets[k][0];
        const ny = y + offsets[k][1];
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          mask[ny * width + nx] = 255;
        }
      }
    }
  }
  return mask;
}

export function evaluateStickerFileLimits(byteSize: number, format: StickerFormat): {
  withinWhatsApp: boolean;
  withinTelegram: boolean;
} {
  return {
    withinWhatsApp: format === 'webp' ? byteSize <= WHATSAPP_MAX_STATIC_BYTES : byteSize <= WHATSAPP_MAX_STATIC_BYTES,
    withinTelegram: byteSize <= TELEGRAM_MAX_STATIC_BYTES,
  };
}

export function drawStickerShapeClip(
  ctx: CanvasRenderingContext2D,
  shape: StickerShape,
  rect: StickerFitRect,
  canvasSize = STICKER_CANVAS_SIZE
): void {
  const { dx, dy, dw, dh } = rect;
  const cx = dx + dw / 2;
  const cy = dy + dh / 2;
  const size = Math.min(dw, dh);
  const r = size / 2;

  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    const rad = Math.min(dw, dh) * 0.2;
    ctx.roundRect(dx, dy, dw, dh, rad);
  } else if (shape === 'heart') {
    const topY = cy - r * 0.3;
    ctx.moveTo(cx, cy + r * 0.85);
    ctx.bezierCurveTo(cx - r * 1.15, cy + r * 0.15, cx - r * 1.05, topY - r * 0.7, cx, topY);
    ctx.bezierCurveTo(cx + r * 1.05, topY - r * 0.7, cx + r * 1.15, cy + r * 0.15, cx, cy + r * 0.85);
  } else if (shape === 'star') {
    const spikes = 5;
    const outer = r;
    const inner = r * 0.48;
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? outer : inner;
      const angle = (Math.PI / spikes) * i - Math.PI / 2;
      const x = cx + Math.cos(angle) * rad;
      const y = cy + Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    ctx.rect(0, 0, canvasSize, canvasSize);
  }
  ctx.closePath();
}

export interface StickerCompositeExtras {
  preCutoutSource?: CanvasImageSource;
  precomputedOutlineRgba?: Uint8ClampedArray;
  precomputedGlossRgba?: Uint8ClampedArray;
}

/**
 * Composites subject (raw or pre-cutout), stylized die-cut outline (sync or precomputed from Worker),
 * optional glossy sheen, emoji overlay, and RTL-safe connected Arabic/Urdu/Latin caption onto the square canvas.
 */
export function renderStickerToCanvas(
  canvas: HTMLCanvasElement,
  sourceImage: CanvasImageSource,
  opts: StickerOptions,
  extras?: StickerCompositeExtras
): { fgRgba: Uint8ClampedArray; width: number; height: number } {
  const size = STICKER_CANVAS_SIZE;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { fgRgba: new Uint8ClampedArray(0), width: size, height: size };
  ctx.clearRect(0, 0, size, size);

  const outlineReserve = opts.outlineEnabled ? opts.outlineWidthPx + 6 : 0;
  const shadowReserve = opts.shadowEnabled ? 8 : 0;
  const textReserve = opts.captionText.trim() ? Math.round(opts.captionFontSize * 0.55) : 0;
  const margin = Math.max(8, opts.paddingPx + outlineReserve + shadowReserve);

  const workCanvas = document.createElement('canvas');
  workCanvas.width = size;
  workCanvas.height = size;
  const wCtx = workCanvas.getContext('2d');
  if (!wCtx) return { fgRgba: new Uint8ClampedArray(0), width: size, height: size };

  const activeSource = extras?.preCutoutSource ?? sourceImage;
  const srcDim =
    activeSource instanceof HTMLImageElement
      ? { w: activeSource.naturalWidth || activeSource.width, h: activeSource.naturalHeight || activeSource.height }
      : activeSource instanceof HTMLCanvasElement
      ? { w: activeSource.width, h: activeSource.height }
      : { w: size, h: size };

  const fitRect = computeStickerFitRect(srcDim.w, srcDim.h, size, margin, opts.fitMode);
  const yShift = textReserve
    ? opts.captionPosition === 'bottom'
      ? -Math.min(18, textReserve * 0.5)
      : opts.captionPosition === 'top'
      ? Math.min(18, textReserve * 0.5)
      : 0
    : 0;
  const shiftedRect: StickerFitRect = { ...fitRect, dy: fitRect.dy + yShift };

  wCtx.save();
  if (opts.shape !== 'original') {
    drawStickerShapeClip(wCtx, opts.shape, shiftedRect, size);
    wCtx.clip();
  }
  wCtx.drawImage(activeSource, shiftedRect.dx, shiftedRect.dy, shiftedRect.dw, shiftedRect.dh);
  wCtx.restore();

  const imgData = wCtx.getImageData(0, 0, size, size);
  const fgRgba =
    !extras?.preCutoutSource && opts.removeEdgeBg
      ? removeBorderBackgroundRgba(imgData.data, size, size, opts.bgTolerance)
      : imgData.data;

  const stylePreset: StickerStylePreset = opts.stylePreset ?? 'white-die-cut';

  // Stylized outline & gloss layers (either worker-supplied or computed cleanly)
  if ((opts.outlineEnabled && opts.outlineWidthPx > 0) || stylePreset === 'y2k-glossy' || stylePreset === 'comic-halftone') {
    let outlineBuf = extras?.precomputedOutlineRgba;
    let glossBuf = extras?.precomputedGlossRgba;
    if (!outlineBuf || !glossBuf) {
      const built = buildStylizedStickerBuffers({
        width: size,
        height: size,
        rgba: fgRgba,
        outlineWidthPx: opts.outlineEnabled ? opts.outlineWidthPx : 0,
        outlineColor: opts.outlineColor,
        stylePreset,
        shadowEnabled: opts.shadowEnabled,
      });
      outlineBuf = built.outlineRgba;
      glossBuf = built.glossRgba;
    }

    const outlineCanvas = document.createElement('canvas');
    outlineCanvas.width = size;
    outlineCanvas.height = size;
    const oCtx = outlineCanvas.getContext('2d');
    if (oCtx) {
      oCtx.putImageData(new ImageData(new Uint8ClampedArray(outlineBuf), size, size), 0, 0);
      ctx.save();
      if (opts.shadowEnabled && stylePreset !== 'comic-halftone') {
        ctx.shadowColor = 'rgba(15,23,42,0.28)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 4;
      }
      ctx.drawImage(outlineCanvas, 0, 0);
      ctx.restore();
    }

    // Composite subject foreground
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = size;
    fgCanvas.height = size;
    const fgCtx = fgCanvas.getContext('2d');
    if (fgCtx) {
      fgCtx.putImageData(new ImageData(new Uint8ClampedArray(fgRgba), size, size), 0, 0);
      ctx.drawImage(fgCanvas, 0, 0);
    }

    if (stylePreset === 'y2k-glossy' && glossBuf.length === size * size * 4) {
      const glossCanvas = document.createElement('canvas');
      glossCanvas.width = size;
      glossCanvas.height = size;
      const gCtx = glossCanvas.getContext('2d');
      if (gCtx) {
        gCtx.putImageData(new ImageData(new Uint8ClampedArray(glossBuf), size, size), 0, 0);
        ctx.drawImage(glossCanvas, 0, 0);
      }
    }
  } else {
    // Plain subject without outline
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = size;
    fgCanvas.height = size;
    const fgCtx = fgCanvas.getContext('2d');
    if (fgCtx) {
      fgCtx.putImageData(new ImageData(new Uint8ClampedArray(fgRgba), size, size), 0, 0);
      ctx.save();
      if (opts.shadowEnabled) {
        ctx.shadowColor = 'rgba(15,23,42,0.26)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 5;
      }
      ctx.drawImage(fgCanvas, 0, 0);
      ctx.restore();
    }
  }

  // Optional Emoji Sticker Overlay
  if (opts.emojiOverlay && opts.emojiOverlay.emoji) {
    ctx.save();
    const emSize = Math.max(28, Math.min(128, opts.emojiOverlay.sizePx));
    ctx.font = `${emSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(15,23,42,0.32)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillText(
      opts.emojiOverlay.emoji,
      size * opts.emojiOverlay.xRatio,
      size * opts.emojiOverlay.yRatio
    );
    ctx.restore();
  }

  // Connected RTL-safe Arabic / Urdu / Latin caption text
  const text = opts.captionText.trim();
  if (text) {
    const hasRtlScript = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
    const hasUrdu = /[\u0679\u067E\u0686\u0688\u0691\u0698\u06BA\u06BE\u06C1\u06CC\u06D2]/.test(text);
    const dir =
      opts.captionDirection && opts.captionDirection !== 'auto'
        ? opts.captionDirection
        : hasRtlScript
        ? 'rtl'
        : 'ltr';

    const fSize = Math.max(20, Math.min(84, opts.captionFontSize));
    ctx.save();
    const fontFamily = hasUrdu
      ? '"Noto Nastaliq Urdu", "IBM Plex Sans Arabic", "Cairo", sans-serif'
      : '"IBM Plex Sans Arabic", "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.font = `800 ${fSize}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = dir;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
    }
    const yPos =
      opts.captionPosition === 'top'
        ? Math.max(fSize * 0.72, 46)
        : opts.captionPosition === 'center'
        ? size / 2
        : size - Math.max(fSize * 0.72, 48);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = Math.max(6, Math.round(fSize * 0.22));
    ctx.strokeStyle = opts.captionStrokeColor;
    ctx.strokeText(text, size / 2, yPos, size - 32);

    ctx.fillStyle = opts.captionColor;
    ctx.fillText(text, size / 2, yPos, size - 32);
    ctx.restore();
  }

  return { fgRgba, width: size, height: size };
}

export async function exportStickerCanvasBlob(
  canvas: HTMLCanvasElement,
  format: StickerFormat,
  webpQuality = 0.88
): Promise<Blob> {
  const mime = format === 'webp' ? 'image/webp' : 'image/png';
  const quality = format === 'webp' ? Math.max(0.14, Math.min(1, webpQuality)) : undefined;
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Failed to export sticker image'));
        else resolve(blob);
      },
      mime,
      quality
    );
  });
}

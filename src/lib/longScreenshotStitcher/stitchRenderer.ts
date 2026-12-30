import {
  DEFAULT_MAX_CANVAS_EDGE,
  computeHorizontalOverlap,
  computePanoramaShift,
  computeVerticalOverlap,
  detectRepeatingBands,
} from './stitchMath.ts';
import type {
  FixedBandDetection,
  GrayscaleStrip,
  PrivacyBlurBox,
  SeamMatchResult,
  StitchLayoutPlan,
  StitchOrientation,
  StitchPartSlice,
  StitchSettings,
  StitchWorkerRequest,
  StitchWorkerResponse,
} from './stitchTypes.ts';
import { stripImageMetadataLossless } from '../exifRemoverEngine.ts';

export const DEFAULT_STITCH_SETTINGS: StitchSettings = {
  orientation: 'vertical',
  chatReceiptMode: true,
  trimHeaders: true,
  trimFooters: true,
  deviceFrame: 'none',
  backgroundColor: '#f1f5f9',
  paddingPx: 28,
  maxWidthPreset: '1080',
  pageSplit: 'none',
  exportFormat: 'png',
  exportQuality: 0.92,
  stripExif: true,
  maxCanvasEdge: DEFAULT_MAX_CANVAS_EDGE,
};

export interface LoadedFrameItem {
  id: string;
  name: string;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  thumbUrl: string;
}

/**
 * Downscales a canvas to a compact Rec.709 grayscale strip suitable for fast Worker correlation.
 */
export function buildGrayscaleStripFromCanvas(
  canvas: HTMLCanvasElement,
  id: string,
  maxDim = 180
): GrayscaleStrip {
  const longest = Math.max(canvas.width, canvas.height);
  const scale = longest > maxDim ? maxDim / longest : 1;
  const w = Math.max(16, Math.round(canvas.width * scale));
  const h = Math.max(16, Math.round(canvas.height * scale));

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  const luma = new Uint8Array(w * h);

  if (ctx) {
    ctx.drawImage(canvas, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      luma[i] = Math.round(0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]);
    }
  }

  return {
    id,
    srcWidth: canvas.width,
    srcHeight: canvas.height,
    width: w,
    height: h,
    luma,
  };
}

/**
 * Runs repeating-band & overlap detection in a dedicated Web Worker with main-thread fallback.
 */
export async function runStitchAnalysisWorker(
  frames: readonly LoadedFrameItem[],
  orientation: StitchOrientation,
  chatReceiptMode: boolean
): Promise<{ fixedBands: FixedBandDetection; seams: SeamMatchResult[] }> {
  if (frames.length < 2) {
    return {
      fixedBands: { topRatio: 0, bottomRatio: 0, topConfidence: 0, bottomConfidence: 0 },
      seams: [],
    };
  }

  const strips = frames.map((f) =>
    buildGrayscaleStripFromCanvas(f.canvas, f.id, orientation === 'vertical' ? 220 : 180)
  );

  if (typeof Worker !== 'undefined') {
    try {
      const requestId = Date.now();
      const transferableStrips = strips.map((s) => {
        const copy = new Uint8Array(s.luma.length);
        copy.set(s.luma);
        return {
          id: s.id,
          srcWidth: s.srcWidth,
          srcHeight: s.srcHeight,
          width: s.width,
          height: s.height,
          lumaBuffer: copy.buffer,
        };
      });
      const transferList = transferableStrips.map((s) => s.lumaBuffer);

      return await new Promise<{ fixedBands: FixedBandDetection; seams: SeamMatchResult[] }>(
        (resolve, reject) => {
          const worker = new Worker(new URL('./stitchWorker.ts', import.meta.url), {
            type: 'module',
          });
          const timer = globalThis.setTimeout(() => {
            worker.terminate();
            reject(new Error('Stitch analysis timed out'));
          }, 15000);

          worker.onmessage = (event: MessageEvent<StitchWorkerResponse>) => {
            if (event.data.requestId !== requestId) return;
            globalThis.clearTimeout(timer);
            worker.terminate();
            if (event.data.error) {
              reject(new Error(event.data.error));
              return;
            }
            resolve({
              fixedBands: event.data.fixedBands,
              seams: event.data.seams,
            });
          };

          worker.onerror = (err) => {
            globalThis.clearTimeout(timer);
            worker.terminate();
            reject(err);
          };

          const msg: StitchWorkerRequest = {
            requestId,
            orientation,
            chatReceiptMode,
            strips: transferableStrips,
          };
          worker.postMessage(msg, transferList);
        }
      );
    } catch {
      // Fall through cleanly to pure main-thread math
    }
  }

  const fixedBands =
    orientation === 'vertical'
      ? detectRepeatingBands(strips, chatReceiptMode)
      : { topRatio: 0, bottomRatio: 0, topConfidence: 0, bottomConfidence: 0 };

  const seams: SeamMatchResult[] = [];
  for (let i = 0; i < strips.length - 1; i++) {
    if (orientation === 'vertical') {
      seams.push(
        computeVerticalOverlap(strips[i], strips[i + 1], fixedBands.topRatio, fixedBands.bottomRatio)
      );
    } else if (orientation === 'horizontal') {
      seams.push(computeHorizontalOverlap(strips[i], strips[i + 1]));
    } else {
      seams.push(computePanoramaShift(strips[i], strips[i + 1]));
    }
  }

  return { fixedBands, seams };
}

function getTargetWidthScale(baseWidth: number, maxWidthPreset: StitchSettings['maxWidthPreset']): number {
  if (maxWidthPreset === 'original') return 1;
  const target = Number(maxWidthPreset);
  if (!Number.isFinite(target) || target <= 0 || baseWidth <= target) return 1;
  return target / baseWidth;
}

function drawBlurredRect(
  source: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  strength: number
): void {
  const rx = Math.max(0, Math.round(x));
  const ry = Math.max(0, Math.round(y));
  const rw = Math.min(source.width - rx, Math.round(w));
  const rh = Math.min(source.height - ry, Math.round(h));
  if (rw <= 2 || rh <= 2) return;

  const block = Math.max(6, Math.min(40, Math.round(strength)));
  const tinyW = Math.max(1, Math.ceil(rw / block));
  const tinyH = Math.max(1, Math.ceil(rh / block));
  const tiny = document.createElement('canvas');
  tiny.width = tinyW;
  tiny.height = tinyH;
  const tCtx = tiny.getContext('2d');
  if (!tCtx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(rx, ry, rw, rh);
    return;
  }
  tCtx.drawImage(source, rx, ry, rw, rh, 0, 0, tinyW, tinyH);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tiny, 0, 0, tinyW, tinyH, rx, ry, rw, rh);
  ctx.restore();
}

/**
 * Renders one tiled/paged output slice respecting max canvas limits, applying optional privacy
 * blur boxes and simple Canvas device styling (without importing the Screenshot Beautifier).
 */
export function renderStitchPartCanvas(
  frames: readonly LoadedFrameItem[],
  layout: StitchLayoutPlan,
  part: StitchPartSlice,
  privacyBoxes: readonly PrivacyBlurBox[],
  settings: StitchSettings,
  previewMaxWidth?: number
): HTMLCanvasElement {
  const baseScale = getTargetWidthScale(part.width, settings.maxWidthPreset);
  const scale =
    previewMaxWidth && part.width * baseScale > previewMaxWidth
      ? previewMaxWidth / part.width
      : baseScale;

  const contentW = Math.max(1, Math.round(part.width * scale));
  const contentH = Math.max(1, Math.round(part.height * scale));

  // Render raw stitched pixels for this slice first
  const contentCanvas = document.createElement('canvas');
  contentCanvas.width = contentW;
  contentCanvas.height = contentH;
  const cCtx = contentCanvas.getContext('2d');

  if (cCtx) {
    cCtx.fillStyle = '#ffffff';
    cCtx.fillRect(0, 0, contentW, contentH);

    for (const seg of layout.segments) {
      const interLeft = Math.max(seg.dstX, part.startX);
      const interTop = Math.max(seg.dstY, part.startY);
      const interRight = Math.min(seg.dstX + seg.srcW, part.startX + part.width);
      const interBottom = Math.min(seg.dstY + seg.srcH, part.startY + part.height);
      if (interRight <= interLeft || interBottom <= interTop) continue;

      const frame = frames[seg.frameIndex];
      if (!frame) continue;

      const sx = seg.srcX + (interLeft - seg.dstX);
      const sy = seg.srcY + (interTop - seg.dstY);
      const sw = interRight - interLeft;
      const sh = interBottom - interTop;

      const dx = (interLeft - part.startX) * scale;
      const dy = (interTop - part.startY) * scale;
      const dw = sw * scale;
      const dh = sh * scale;

      cCtx.drawImage(frame.canvas, sx, sy, sw, sh, dx, dy, dw, dh);
    }

    // Apply manual privacy blur boxes (coordinates live in full stitched layout space)
    for (const box of privacyBoxes) {
      const bx = (box.x - part.startX) * scale;
      const by = (box.y - part.startY) * scale;
      const bw = box.width * scale;
      const bh = box.height * scale;
      if (bx + bw <= 0 || by + bh <= 0 || bx >= contentW || by >= contentH) continue;
      drawBlurredRect(contentCanvas, cCtx, bx, by, bw, bh, Math.max(6, box.strength * scale));
    }
  }

  if (settings.deviceFrame === 'none') {
    return contentCanvas;
  }

  // Simple self-contained Canvas styling (phone bezel, browser header bar, or padded card)
  const pad = Math.max(8, Math.round(settings.paddingPx * (previewMaxWidth ? scale : 1)));
  const bezel = settings.deviceFrame === 'phone' ? Math.max(10, Math.round(14 * scale)) : 0;
  const headerH = settings.deviceFrame === 'browser' ? Math.max(26, Math.round(38 * scale)) : 0;
  const radius =
    settings.deviceFrame === 'phone'
      ? Math.max(16, Math.round(28 * scale))
      : Math.max(10, Math.round(16 * scale));

  const outW = Math.min(settings.maxCanvasEdge, contentW + pad * 2 + bezel * 2);
  const outH = Math.min(settings.maxCanvasEdge, contentH + pad * 2 + bezel * 2 + headerH);
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return contentCanvas;

  ctx.fillStyle = settings.backgroundColor || '#f1f5f9';
  ctx.fillRect(0, 0, outW, outH);

  const frameX = pad;
  const frameY = pad;
  const frameW = contentW + bezel * 2;
  const frameH = contentH + bezel * 2 + headerH;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = Math.max(10, Math.round(24 * scale));
  ctx.shadowOffsetY = Math.max(4, Math.round(10 * scale));
  ctx.fillStyle =
    settings.deviceFrame === 'phone'
      ? '#0f172a'
      : settings.deviceFrame === 'browser'
      ? '#e2e8f0'
      : '#ffffff';
  ctx.beginPath();
  ctx.roundRect(frameX, frameY, frameW, frameH, radius);
  ctx.fill();
  ctx.restore();

  if (settings.deviceFrame === 'browser') {
    const dotY = frameY + headerH / 2;
    const dotR = Math.max(3.5, Math.round(5.5 * scale));
    const colors = ['#ef4444', '#f59e0b', '#22c55e'];
    colors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(frameX + Math.round(18 * scale) + i * Math.round(16 * scale), dotY, dotR, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(
      frameX + Math.round(78 * scale),
      frameY + Math.round(8 * scale),
      Math.max(40, frameW - Math.round(104 * scale)),
      headerH - Math.round(16 * scale),
      Math.round(6 * scale)
    );
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  const innerX = frameX + bezel;
  const innerY = frameY + bezel + headerH;
  const innerR = Math.max(4, radius - bezel);
  ctx.roundRect(innerX, innerY, contentW, contentH, innerR);
  ctx.clip();
  ctx.drawImage(contentCanvas, innerX, innerY);
  ctx.restore();

  return out;
}

/**
 * Generates a zoomed seam-inspection canvas comparing the bottom of `prev` and top of `next`
 * around the active overlap join.
 */
export function renderSeamPreviewCanvas(
  prev: LoadedFrameItem,
  next: LoadedFrameItem,
  seam: SeamMatchResult,
  fixedBands: FixedBandDetection,
  settings: StitchSettings
): HTMLCanvasElement {
  const outW = 640;
  const bandSrcH = 180;
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = 240;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, outW, out.height);

  if (settings.orientation === 'vertical') {
    const prevBottomTrim = settings.trimFooters ? Math.round(prev.height * fixedBands.bottomRatio) : 0;
    const nextTopTrim = settings.trimHeaders ? Math.round(next.height * fixedBands.topRatio) : 0;

    const prevEndY = Math.max(16, prev.height - prevBottomTrim);
    const prevStartY = Math.max(0, prevEndY - bandSrcH);
    const nextStartY = Math.min(next.height - 16, nextTopTrim + Math.max(0, seam.overlapPx));
    const nextH = Math.min(bandSrcH, next.height - nextStartY);

    ctx.drawImage(prev.canvas, 0, prevStartY, prev.width, prevEndY - prevStartY, 0, 0, outW, 120);
    ctx.drawImage(next.canvas, 0, nextStartY, next.width, nextH, 0, 120, outW, 120);
    ctx.fillStyle = seam.lowConfidence ? '#f59e0b' : '#10b981';
    ctx.fillRect(0, 118.5, outW, 3);
  } else {
    const prevStartX = Math.max(0, prev.width - 220);
    const nextStartX = Math.min(next.width - 16, Math.max(0, seam.overlapPx));
    ctx.drawImage(prev.canvas, prevStartX, 0, prev.width - prevStartX, prev.height, 0, 0, outW / 2, out.height);
    ctx.drawImage(next.canvas, nextStartX, 0, Math.min(220, next.width - nextStartX), next.height, outW / 2, 0, outW / 2, out.height);
    ctx.fillStyle = seam.lowConfidence ? '#f59e0b' : '#10b981';
    ctx.fillRect(outW / 2 - 1.5, 0, 3, out.height);
  }

  return out;
}

export async function canvasToStitchBlob(
  canvas: HTMLCanvasElement,
  format: StitchSettings['exportFormat'],
  quality: number
): Promise<Blob> {
  const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (!b) reject(new Error('Failed to encode stitched image'));
        else resolve(b);
      },
      mime,
      format === 'png' ? undefined : Math.max(0.6, Math.min(1, quality))
    );
  });
}

export async function scrubStitchExifBlob(blob: Blob): Promise<Blob> {
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const result = stripImageMetadataLossless(bytes, { preset: 'social' });
    return new Blob([new Uint8Array(result.cleanedBytes)], { type: blob.type || 'image/png' });
  } catch {
    return blob;
  }
}

/**
 * Exports 1..N stitched canvas slices into a single multi-page PDF using the existing pdf-lib dependency.
 */
export async function exportPartsToPdf(
  partCanvases: readonly HTMLCanvasElement[],
  stripExif: boolean
): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();

  for (const canvas of partCanvases) {
    let jpegBlob = await canvasToStitchBlob(canvas, 'jpeg', 0.9);
    if (stripExif) {
      jpegBlob = await scrubStitchExifBlob(jpegBlob);
    }
    const imgBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const embedded = await pdf.embedJpg(imgBytes);
    const pageW = 595.28; // A4 width in pt
    const scale = pageW / embedded.width;
    const pageH = Math.max(180, Math.min(14400, embedded.height * scale));
    const page = pdf.addPage([pageW, pageH]);
    page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
  }

  const pdfBytes = await pdf.save();
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}

export async function exportPartsToZip(
  items: ReadonlyArray<{ name: string; blob: Blob }>
): Promise<Blob> {
  const mod = await import('jszip');
  const JSZipCtor = mod.default ?? mod;
  const zip = new JSZipCtor();
  for (const item of items) {
    zip.file(item.name, item.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

/**
 * Generates 3 crisp overlapping scrolling chat/receipt frames with a sticky header/status bar,
 * fixed bottom input bar, and repeating messages so stitching works out of the box.
 */
export function generateSyntheticScrollSampleFrames(): LoadedFrameItem[] {
  const W = 720;
  const H = 960;
  const headerH = 92;
  const footerH = 104;

  const messages: Array<{ side: 'in' | 'out'; text: string; time: string }> = [
    { side: 'in', text: 'Order #4821 — Receipt Summary', time: '09:41' },
    { side: 'out', text: 'Confirmed! Sending the full scrolling breakdown.', time: '09:41' },
    { side: 'in', text: '2x Ceramic Coffee Mug — $28.00', time: '09:42' },
    { side: 'in', text: '1x Insulated Travel Flask — $34.00', time: '09:42' },
    { side: 'out', text: 'Please include express delivery option.', time: '09:43' },
    { side: 'in', text: 'Express Courier (Next Day) — $12.00', time: '09:43' },
    { side: 'in', text: 'Subtotal: $74.00  ·  Tax: $5.92', time: '09:44' },
    { side: 'out', text: 'Total paid via ending 4419 — thank you!', time: '09:44' },
    { side: 'in', text: 'Tracking ID: TRK-8820-9914-AX', time: '09:45' },
    { side: 'in', text: 'Dispatch window: Today 14:00 - 16:00', time: '09:46' },
    { side: 'out', text: 'Got it, saving this long receipt screenshot.', time: '09:46' },
    { side: 'in', text: 'Reply HELP anytime for order support.', time: '09:47' },
  ];

  // Build master tall chat feed
  const rowH = 142;
  const feedH = messages.length * rowH + 80;
  const feed = document.createElement('canvas');
  feed.width = W;
  feed.height = feedH;
  const fCtx = feed.getContext('2d');
  if (fCtx) {
    fCtx.fillStyle = '#f8fafc';
    fCtx.fillRect(0, 0, W, feedH);
    messages.forEach((msg, idx) => {
      const y = 26 + idx * rowH;
      const isOut = msg.side === 'out';
      const bw = 510;
      const bx = isOut ? W - bw - 34 : 34;
      fCtx.fillStyle = isOut ? '#0f766e' : '#e2e8f0';
      fCtx.beginPath();
      fCtx.roundRect(bx, y, bw, 108, 22);
      fCtx.fill();

      fCtx.fillStyle = isOut ? '#ffffff' : '#0f172a';
      fCtx.font = '600 24px system-ui, sans-serif';
      fCtx.fillText(msg.text, bx + 26, y + 48);

      fCtx.fillStyle = isOut ? '#ccfbf1' : '#475569';
      fCtx.font = '500 18px ui-monospace, monospace';
      fCtx.fillText(msg.time, bx + 26, y + 84);
    });
  }

  // Capture 3 overlapping viewport slices with identical sticky header & footer
  const viewportContentH = H - headerH - footerH; // 764
  const scrollOffsets = [0, 480, Math.max(0, feedH - viewportContentH)];

  return scrollOffsets.map((scrollY, idx) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(feed, 0, scrollY, W, viewportContentH, 0, headerH, W, viewportContentH);

      // Sticky top status bar + header (identical across all 3 frames)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, headerH);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText('09:47   Support Chat · Order #4821', 32, 54);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, headerH - 2, W, 2);

      // Fixed bottom composer / nav bar (identical across all 3 frames)
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, H - footerH, W, footerH);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(28, H - footerH + 22, W - 140, 58, 29);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.font = '500 20px system-ui, sans-serif';
      ctx.fillText('Write a message...', 56, H - footerH + 58);
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.arc(W - 60, H - footerH + 51, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    return {
      id: `sample-${idx + 1}`,
      name: `capture-${idx + 1}.png`,
      canvas: c,
      width: W,
      height: H,
      thumbUrl: c.toDataURL('image/jpeg', 0.72),
    };
  });
}

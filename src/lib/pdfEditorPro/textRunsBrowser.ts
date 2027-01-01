import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { buildZipArchive, type ZipEntryInput } from '../zipArchive.ts';
import { hasRtlText, matchPdfFontName } from './fontMatcher.ts';
import type { ExtractedTextRun } from './types.ts';

let pdfWorkerConfigured = false;
function ensurePdfWorker(): void {
  if (!pdfWorkerConfigured && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    pdfWorkerConfigured = true;
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
}

/**
 * Samples surrounding pixel background color and dominant dark ink color inside a normalized box.
 */
function sampleBoxColors(
  imgData: ImageData,
  box: { x: number; y: number; width: number; height: number }
): { backgroundHex: string; colorHex: string } {
  const w = imgData.width;
  const h = imgData.height;
  const x0 = Math.max(0, Math.floor(box.x * w));
  const y0 = Math.max(0, Math.floor(box.y * h));
  const x1 = Math.min(w - 1, Math.ceil((box.x + box.width) * w));
  const y1 = Math.min(h - 1, Math.ceil((box.y + box.height) * h));

  const borderSamples: Array<[number, number, number]> = [];
  const stepX = Math.max(1, Math.floor((x1 - x0) / 10));
  const padY0 = Math.max(0, y0 - 2);
  const padY1 = Math.min(h - 1, y1 + 2);

  for (let x = x0; x <= x1; x += stepX) {
    const topIdx = (padY0 * w + x) * 4;
    borderSamples.push([imgData.data[topIdx], imgData.data[topIdx + 1], imgData.data[topIdx + 2]]);
    const botIdx = (padY1 * w + x) * 4;
    borderSamples.push([imgData.data[botIdx], imgData.data[botIdx + 1], imgData.data[botIdx + 2]]);
  }

  let bgR = 255;
  let bgG = 255;
  let bgB = 255;
  if (borderSamples.length > 0) {
    bgR = borderSamples.reduce((s, c) => s + c[0], 0) / borderSamples.length;
    bgG = borderSamples.reduce((s, c) => s + c[1], 0) / borderSamples.length;
    bgB = borderSamples.reduce((s, c) => s + c[2], 0) / borderSamples.length;
  }

  let darkestLum = 999;
  let fgR = 17;
  let fgG = 24;
  let fgB = 39;
  const stepY = Math.max(1, Math.floor((y1 - y0) / 8));
  for (let y = y0; y <= y1; y += stepY) {
    for (let x = x0; x <= x1; x += stepX) {
      const idx = (y * w + x) * 4;
      const r = imgData.data[idx];
      const g = imgData.data[idx + 1];
      const b = imgData.data[idx + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      if (lum < darkestLum) {
        darkestLum = lum;
        fgR = r;
        fgG = g;
        fgB = b;
      }
    }
  }

  return {
    backgroundHex: rgbToHex(bgR, bgG, bgB),
    colorHex: darkestLum < 200 ? rgbToHex(fgR, fgG, fgB) : '#111827',
  };
}

/**
 * Extracts editable text runs with position, font size, font name, sampled background & ink color.
 */
export async function extractDetailedTextRunsBrowser(
  pdfBytes: Uint8Array,
  pageNumber: number
): Promise<ExtractedTextRun[]> {
  ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdfDoc = await loadingTask.promise;
  const canvas = document.createElement('canvas');

  try {
    const safePage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const page = await pdfDoc.getPage(safePage);
    const baseVp = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 1.5 });
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    let imgData: ImageData | null = null;
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }

    const content = await page.getTextContent();
    const styles = content.styles as Record<string, { fontFamily?: string } | undefined>;
    const runs: ExtractedTextRun[] = [];

    for (let i = 0; i < content.items.length; i += 1) {
      const item = content.items[i] as {
        str?: string;
        transform?: number[];
        width?: number;
        height?: number;
        fontName?: string;
      };
      if (!item || typeof item.str !== 'string' || !item.str.trim() || !Array.isArray(item.transform)) {
        continue;
      }

      const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
      const fontHeightPx = Math.max(8, Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 12);
      const fontSizePt = Math.max(6, Math.min(96, Math.round((fontHeightPx / 1.5) * 10) / 10));
      const rawWidthPx = Math.max(8, (item.width ?? 0) * 1.5);
      const xLeft = tx[4];
      const yTop = tx[5] - fontHeightPx * 0.88;

      const nx = Math.max(0, Math.min(0.98, xLeft / canvas.width));
      const ny = Math.max(0, Math.min(0.98, yTop / canvas.height));
      const nw = Math.max(0.015, Math.min(1 - nx, rawWidthPx / canvas.width));
      const nh = Math.max(0.014, Math.min(1 - ny, (fontHeightPx * 1.2) / canvas.height));

      const rawFontName = item.fontName ?? 'Helvetica';
      const fontFamily = styles[rawFontName]?.fontFamily ?? '';
      const sampled = imgData
        ? sampleBoxColors(imgData, { x: nx, y: ny, width: nw, height: nh })
        : { backgroundHex: '#FFFFFF', colorHex: '#111827' };

      const text = item.str.trim();
      runs.push({
        id: `run-p${safePage}-${i}`,
        pageNumber: safePage,
        str: text,
        box: { x: nx, y: ny, width: nw, height: nh },
        fontSizePt: fontSizePt || Math.max(8, Math.round(baseVp.height * nh * 0.72)),
        fontName: rawFontName,
        fontFamily,
        colorHex: sampled.colorHex,
        backgroundHex: sampled.backgroundHex,
        isRtl: hasRtlText(text),
        match: matchPdfFontName(rawFontName, fontFamily),
      });
    }

    page.cleanup();
    return runs;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Renders Arabic / Unicode replacement text onto a crisp transparent PNG with RTL shaping.
 */
export async function renderUnicodeReplacementPatchPng(
  text: string,
  fontSizePt: number,
  colorHex: string,
  isRtl: boolean
): Promise<{ pngBytes: Uint8Array; widthPx: number; heightPx: number }> {
  const scale = 3;
  const pxSize = Math.max(12, Math.round(fontSizePt * scale));
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  const fontStack = `"IBM Plex Sans Arabic", "Cairo", "Noto Naskh Arabic", "Tahoma", sans-serif`;
  if (!mctx) throw new Error('Canvas unavailable');

  mctx.font = `500 ${pxSize}px ${fontStack}`;
  const metrics = mctx.measureText(text || ' ');
  const widthPx = Math.max(24, Math.ceil(metrics.width + pxSize * 0.6));
  const heightPx = Math.max(24, Math.ceil(pxSize * 1.6));

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  try {
    ctx.clearRect(0, 0, widthPx, heightPx);
    ctx.font = `500 ${pxSize}px ${fontStack}`;
    ctx.fillStyle = colorHex;
    ctx.textBaseline = 'middle';
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.fillText(text, isRtl ? widthPx - pxSize * 0.25 : pxSize * 0.25, heightPx / 2);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Failed to encode PNG patch');
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    return { pngBytes, widthPx, heightPx };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    measureCanvas.width = 0;
    measureCanvas.height = 0;
  }
}

/**
 * Exports every PDF page as PNG images bundled into a single downloadable ZIP archive.
 */
export async function exportPdfPagesAsPngZip(
  pdfBytes: Uint8Array,
  baseName: string,
  scale = 2
): Promise<Uint8Array> {
  ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdfDoc = await loadingTask.promise;
  const entries: ZipEntryInput[] = [];

  try {
    for (let p = 1; p <= pdfDoc.numPages; p += 1) {
      const page = await pdfDoc.getPage(p);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          entries.push({
            name: `${baseName}-page-${String(p).padStart(2, '0')}.png`,
            data: new Uint8Array(await blob.arrayBuffer()),
          });
        }
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return buildZipArchive(entries);
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

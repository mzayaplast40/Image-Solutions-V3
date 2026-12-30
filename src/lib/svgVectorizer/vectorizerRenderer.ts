import { computeFidelityMetrics, vectorizeRgbaBuffer } from './vectorizerCore.ts';
import type {
  CutPreset,
  FidelityMetrics,
  VectorizerOptions,
  VectorizerResult,
  VectorizerWorkerRequest,
  VectorizerWorkerResponse,
} from './vectorizerTypes.ts';

export const DEFAULT_VECTORIZER_OPTIONS: VectorizerOptions = {
  mode: 'multicolor',
  thresholdMethod: 'otsu',
  threshold: 128,
  invert: false,
  denoise: 1,
  contrast: 1.08,
  turdSize: 16,
  alphaMax: 0.9,
  optTolerance: 1.15,
  colorCount: 5,
  stackOverlap: true,
  logoCleanSnap: true,
  cutPreset: 'logo-web',
  strokeCutMode: false,
  precision: 2,
};

export function applyCutPresetOptions(
  current: VectorizerOptions,
  preset: CutPreset
): VectorizerOptions {
  if (preset === 'cricut-vinyl') {
    return {
      ...current,
      cutPreset: preset,
      mode: 'multicolor',
      colorCount: Math.min(current.colorCount, 6),
      turdSize: Math.max(current.turdSize, 28),
      optTolerance: 1.4,
      strokeCutMode: false,
      stackOverlap: false,
      logoCleanSnap: true,
    };
  }
  if (preset === 'laser-cut') {
    return {
      ...current,
      cutPreset: preset,
      mode: 'monochrome',
      strokeCutMode: true,
      turdSize: Math.max(current.turdSize, 22),
      optTolerance: 1.25,
      logoCleanSnap: true,
    };
  }
  if (preset === 'logo-web') {
    return {
      ...current,
      cutPreset: preset,
      strokeCutMode: false,
      logoCleanSnap: true,
      stackOverlap: true,
      precision: 1,
      optTolerance: 1.15,
    };
  }
  return {
    ...current,
    cutPreset: 'none',
    strokeCutMode: false,
  };
}

/**
 * Traces raster canvas data into clean vector paths inside a dedicated Web Worker
 * with a synchronous pure-TS fallback if Worker initialization fails.
 */
export async function runVectorizerWorker(
  sourceCanvas: HTMLCanvasElement,
  options: VectorizerOptions
): Promise<VectorizerResult> {
  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const rgbaCopy = new Uint8ClampedArray(imgData.data);

  if (typeof Worker !== 'undefined') {
    try {
      return await new Promise<VectorizerResult>((resolve, reject) => {
        const worker = new Worker(new URL('./vectorizerWorker.ts', import.meta.url), {
          type: 'module',
        });
        const requestId = Date.now();
        const timeoutId = globalThis.setTimeout(() => {
          worker.terminate();
          reject(new Error('Vectorizer worker timed out'));
        }, 25000);

        worker.onmessage = (event: MessageEvent<VectorizerWorkerResponse>) => {
          if (event.data.requestId !== requestId) return;
          globalThis.clearTimeout(timeoutId);
          worker.terminate();
          if (event.data.error || !event.data.result) {
            reject(new Error(event.data.error || 'Vectorization failed'));
            return;
          }
          resolve(event.data.result);
        };

        worker.onerror = (err) => {
          globalThis.clearTimeout(timeoutId);
          worker.terminate();
          reject(err);
        };

        const msg: VectorizerWorkerRequest = {
          requestId,
          width: w,
          height: h,
          rgbaBuffer: rgbaCopy.buffer,
          options,
        };
        worker.postMessage(msg, [rgbaCopy.buffer]);
      });
    } catch {
      // Fall back cleanly to pure JS tracer
    }
  }

  return vectorizeRgbaBuffer(imgData.data, w, h, options);
}

/**
 * Rasterizes the generated SVG markup back to an offscreen canvas at matching dimensions
 * to compute exact pixel MAE, PSNR, and Fidelity Score against the original raster image.
 */
export async function computeLiveSvgFidelity(
  sourceCanvas: HTMLCanvasElement,
  svgMarkup: string
): Promise<FidelityMetrics> {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const sCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx || w <= 0 || h <= 0) {
    return { scorePercent: 0, mae: 255, psnrDb: 0 };
  }

  const origRgba = sCtx.getImageData(0, 0, w, h).data;
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('SVG rasterize failed'));
      el.src = url;
    });

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const oCtx = off.getContext('2d', { willReadFrequently: true });
    if (!oCtx) return { scorePercent: 0, mae: 255, psnrDb: 0 };
    oCtx.fillStyle = '#ffffff';
    oCtx.fillRect(0, 0, w, h);
    oCtx.drawImage(img, 0, 0, w, h);
    const vecRgba = oCtx.getImageData(0, 0, w, h).data;

    return computeFidelityMetrics(origRgba, vecRgba);
  } catch {
    return { scorePercent: 0, mae: 255, psnrDb: 0 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Exports genuine scalable vector paths as a PDF document using existing pdf-lib `drawSvgPath`.
 */
export async function exportVectorPdf(
  result: VectorizerResult,
  options: Pick<VectorizerOptions, 'strokeCutMode' | 'cutPreset'>
): Promise<Blob> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([result.width, result.height]);
  const isCut = options.strokeCutMode || options.cutPreset === 'laser-cut';

  for (const layer of result.layers) {
    const [r, g, b] = layer.rgb;
    const col = rgb(r / 255, g / 255, b / 255);
    const strokeCol = r > 240 && g > 240 && b > 240 ? rgb(0.06, 0.09, 0.16) : col;
    for (const d of layer.pathsD) {
      if (!d) continue;
      page.drawSvgPath(d, {
        x: 0,
        y: result.height,
        color: isCut ? undefined : col,
        borderColor: isCut ? strokeCol : undefined,
        borderWidth: isCut ? 0.8 : undefined,
      });
    }
  }

  const bytes = await pdf.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

/**
 * Generates a crisp multi-color geometric emblem demo logo so users can inspect OKLab layers,
 * Logo-Clean Auto-Snap, Cricut/Laser DXF paths, and 1600% live diff immediately on load.
 */
export function generateSyntheticLogoSample(canvas: HTMLCanvasElement): void {
  const W = 420;
  const H = 420;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Outer shield badge
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(210, 38);
  ctx.lineTo(354, 96);
  ctx.lineTo(334, 266);
  ctx.lineTo(210, 376);
  ctx.lineTo(86, 266);
  ctx.lineTo(66, 96);
  ctx.closePath();
  ctx.fill();

  // Inner teal geometric diamond
  ctx.fillStyle = '#0d9488';
  ctx.beginPath();
  ctx.moveTo(210, 82);
  ctx.lineTo(314, 126);
  ctx.lineTo(298, 246);
  ctx.lineTo(210, 326);
  ctx.lineTo(122, 246);
  ctx.lineTo(106, 126);
  ctx.closePath();
  ctx.fill();

  // Warm amber sun circle
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(210, 168, 46, 0, Math.PI * 2);
  ctx.fill();

  // Crisp coral peak triangles
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.moveTo(142, 264);
  ctx.lineTo(210, 178);
  ctx.lineTo(278, 264);
  ctx.closePath();
  ctx.fill();

  // Crisp white cutout bar
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(156, 276, 108, 18);
  ctx.beginPath();
  ctx.arc(210, 168, 16, 0, Math.PI * 2);
  ctx.fill();
}

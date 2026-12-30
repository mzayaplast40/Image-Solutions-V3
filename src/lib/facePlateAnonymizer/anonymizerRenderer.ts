import {
  extractSensitiveBoxesFromOcrWords,
  makeBoxId,
  mergeAndDedupeBoxes,
} from './anonymizerDetectCore.ts';
import type {
  AnonymizerSettings,
  AnonymizerWorkerRequest,
  AnonymizerWorkerResponse,
  OcrWordBox,
  RedactionBox,
} from './anonymizerTypes.ts';
import {
  stripImageMetadataLossless,
  type ScrubPresetId,
} from '../exifRemoverEngine.ts';
import {
  OCR_CORE_PATH,
  OCR_LOCAL_LANG_PATH,
  OCR_WORKER_PATH,
} from '../ocrLanguages.ts';
import { preprocessRgbaPixels } from '../ocrProcessing.ts';

export const DEFAULT_ANONYMIZER_SETTINGS: AnonymizerSettings = {
  style: 'black-bar',
  blurRadius: 22,
  pixelSize: 18,
  solidColor: '#111827',
  emoji: '🙈',
  padPercent: 8,
  stripExifGps: true,
  exportFormat: 'png',
  exportQuality: 0.92,
};

interface NativeDetectedFace {
  boundingBox: DOMRectReadOnly;
}

interface NativeFaceDetectorInstance {
  detect(image: ImageBitmapSource): Promise<NativeDetectedFace[]>;
}

interface NativeFaceDetectorCtor {
  new (options?: { fastMode?: boolean; maxDetectedFaces?: number }): NativeFaceDetectorInstance;
}

/**
 * Uses the native browser FaceDetector API when available (Chromium Shape Detection API).
 * Returns null when the API is unavailable so callers can cleanly fall back to the local Worker model.
 */
export async function detectFacesViaNativeApi(
  sourceCanvas: HTMLCanvasElement
): Promise<RedactionBox[] | null> {
  const host = globalThis as unknown as { FaceDetector?: NativeFaceDetectorCtor };
  if (typeof host.FaceDetector !== 'function') {
    return null;
  }

  try {
    const detector = new host.FaceDetector({ fastMode: false, maxDetectedFaces: 30 });
    const detected = await detector.detect(sourceCanvas);
    return detected.map((face, idx) => ({
      id: makeBoxId('nface'),
      kind: 'face',
      x: Math.max(0, Math.round(face.boundingBox.x)),
      y: Math.max(0, Math.round(face.boundingBox.y)),
      width: Math.max(12, Math.round(face.boundingBox.width)),
      height: Math.max(12, Math.round(face.boundingBox.height)),
      confidence: 0.94,
      protected: false,
      label: `Face ${idx + 1}`,
      source: 'native-face-api',
    }));
  } catch {
    return null;
  }
}

/**
 * Executes lightweight heuristic face + plate detection inside a dedicated Web Worker.
 * Falls back to main-thread execution only if Worker construction fails.
 */
export async function runWorkerDetection(
  sourceCanvas: HTMLCanvasElement,
  options: { detectFaces: boolean; detectPlates: boolean }
): Promise<RedactionBox[]> {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  if (width <= 0 || height <= 0 || (!options.detectFaces && !options.detectPlates)) {
    return [];
  }

  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  const imageData = ctx.getImageData(0, 0, width, height);
  const rgbaCopy = new Uint8ClampedArray(imageData.data);

  if (typeof Worker !== 'undefined') {
    try {
      return await new Promise<RedactionBox[]>((resolve, reject) => {
        const worker = new Worker(new URL('./anonymizerWorker.ts', import.meta.url), {
          type: 'module',
        });
        const requestId = Date.now();
        const timeoutId = globalThis.setTimeout(() => {
          worker.terminate();
          reject(new Error('Detection worker timed out'));
        }, 12000);

        worker.onmessage = (event: MessageEvent<AnonymizerWorkerResponse>) => {
          if (event.data.requestId !== requestId) return;
          globalThis.clearTimeout(timeoutId);
          worker.terminate();
          if (event.data.error) {
            reject(new Error(event.data.error));
            return;
          }
          resolve(event.data.boxes);
        };

        worker.onerror = (err) => {
          globalThis.clearTimeout(timeoutId);
          worker.terminate();
          reject(err);
        };

        const payload: AnonymizerWorkerRequest = {
          requestId,
          width,
          height,
          rgbaBuffer: rgbaCopy.buffer,
          detectFaces: options.detectFaces,
          detectPlates: options.detectPlates,
        };
        worker.postMessage(payload, [rgbaCopy.buffer]);
      });
    } catch {
      // Fall through to synchronous pure heuristic if Worker creation fails
    }
  }

  const { detectFacesHeuristic, detectPlatesHeuristic } = await import(
    './anonymizerDetectCore.ts'
  );
  const found: RedactionBox[] = [];
  if (options.detectFaces) {
    found.push(...detectFacesHeuristic(imageData.data, width, height));
  }
  if (options.detectPlates) {
    found.push(...detectPlatesHeuristic(imageData.data, width, height));
  }
  return mergeAndDedupeBoxes(found, 0.35);
}

interface TesseractWordNode {
  text?: string;
  confidence?: number;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
}

interface TesseractLineNode {
  words?: TesseractWordNode[];
}

interface TesseractParagraphNode {
  lines?: TesseractLineNode[];
}

interface TesseractBlockNode {
  paragraphs?: TesseractParagraphNode[];
}

interface TesseractResultData {
  words?: TesseractWordNode[];
  blocks?: TesseractBlockNode[] | null;
}

function collectOcrWordBoxes(data: TesseractResultData, scaleInv: number): OcrWordBox[] {
  const words: OcrWordBox[] = [];
  const pushWord = (w: TesseractWordNode) => {
    const text = (w.text ?? '').trim();
    if (!text || !w.bbox) return;
    if (w.bbox.x1 <= w.bbox.x0 || w.bbox.y1 <= w.bbox.y0) return;
    words.push({
      text,
      confidence: typeof w.confidence === 'number' ? w.confidence : 60,
      bbox: {
        x0: w.bbox.x0 * scaleInv,
        y0: w.bbox.y0 * scaleInv,
        x1: w.bbox.x1 * scaleInv,
        y1: w.bbox.y1 * scaleInv,
      },
    });
  };

  if (Array.isArray(data.words) && data.words.length > 0) {
    for (const w of data.words) {
      pushWord(w);
    }
    return words;
  }

  if (Array.isArray(data.blocks)) {
    for (const block of data.blocks) {
      if (!Array.isArray(block.paragraphs)) continue;
      for (const para of block.paragraphs) {
        if (!Array.isArray(para.lines)) continue;
        for (const line of para.lines) {
          if (!Array.isArray(line.words)) continue;
          for (const w of line.words) {
            pushWord(w);
          }
        }
      }
    }
  }

  return words;
}

/**
 * Optional local-only Tesseract OCR sweep reusing the app's existing offline assets and preprocessor.
 * Never contacts external CDNs; fails gracefully if local /tesseract/* assets are unavailable.
 */
export async function runLocalOcrSweep(
  sourceCanvas: HTMLCanvasElement,
  onProgress?: (progress: number) => void
): Promise<{ boxes: RedactionBox[]; ok: boolean; reason?: string }> {
  if (typeof window === 'undefined') {
    return { boxes: [], ok: false, reason: 'unavailable' };
  }

  const maxDim = 1800;
  const longest = Math.max(sourceCanvas.width, sourceCanvas.height);
  const scale = longest > maxDim ? maxDim / longest : 1;
  const workW = Math.max(32, Math.round(sourceCanvas.width * scale));
  const workH = Math.max(32, Math.round(sourceCanvas.height * scale));

  const off = document.createElement('canvas');
  off.width = workW;
  off.height = workH;
  const offCtx = off.getContext('2d', { willReadFrequently: true });
  if (!offCtx) {
    return { boxes: [], ok: false, reason: 'canvas-error' };
  }
  offCtx.drawImage(sourceCanvas, 0, 0, workW, workH);
  const img = offCtx.getImageData(0, 0, workW, workH);
  const processed = preprocessRgbaPixels(img.data, workW, workH, { contrastFactor: 1.16 });
  const copy = new Uint8ClampedArray(processed.output.length);
  copy.set(processed.output);
  offCtx.putImageData(new ImageData(copy, workW, workH), 0, 0);

  interface LocalOcrWorker {
    recognize: (
      img: HTMLCanvasElement,
      opts?: Record<string, unknown>,
      output?: Record<string, boolean>
    ) => Promise<{ data: TesseractResultData }>;
    terminate: () => Promise<unknown>;
  }

  let worker: LocalOcrWorker | null = null;

  try {
    const tesseractModule = await import('tesseract.js');
    const created = await tesseractModule.createWorker(['eng', 'ara'], 1, {
      workerPath: OCR_WORKER_PATH,
      corePath: OCR_CORE_PATH,
      langPath: OCR_LOCAL_LANG_PATH,
      gzip: true,
      cacheMethod: 'write',
      logger: (msg: { progress?: number }) => {
        if (typeof msg.progress === 'number') {
          onProgress?.(Math.min(1, Math.max(0, msg.progress)));
        }
      },
    });
    const activeWorker = created as unknown as LocalOcrWorker;
    worker = activeWorker;

    const res = await activeWorker.recognize(off, {}, { blocks: true });
    const ocrWords = collectOcrWordBoxes(res.data, 1 / scale);
    const detected = extractSensitiveBoxesFromOcrWords(ocrWords);
    return { boxes: detected, ok: true };
  } catch {
    return { boxes: [], ok: false, reason: 'offline-assets-missing' };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore terminate cleanup failure
      }
    }
  }
}

function expandBoxWithPadding(
  box: RedactionBox,
  padPercent: number,
  maxW: number,
  maxH: number
): { x: number; y: number; w: number; h: number } {
  const padX = Math.round((box.width * padPercent) / 100);
  const padY = Math.round((box.height * padPercent) / 100);
  const x = Math.max(0, Math.round(box.x - padX));
  const y = Math.max(0, Math.round(box.y - padY));
  const right = Math.min(maxW, Math.round(box.x + box.width + padX));
  const bottom = Math.min(maxH, Math.round(box.y + box.height + padY));
  return {
    x,
    y,
    w: Math.max(4, right - x),
    h: Math.max(4, bottom - y),
  };
}

function applyPixelateRegion(
  sourceCanvas: HTMLCanvasElement,
  destCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pixelSize: number
): void {
  const block = Math.max(4, Math.min(64, Math.round(pixelSize)));
  const tinyW = Math.max(1, Math.ceil(w / block));
  const tinyH = Math.max(1, Math.ceil(h / block));
  const tiny = document.createElement('canvas');
  tiny.width = tinyW;
  tiny.height = tinyH;
  const tinyCtx = tiny.getContext('2d');
  if (!tinyCtx) {
    destCtx.fillStyle = '#000000';
    destCtx.fillRect(x, y, w, h);
    return;
  }
  tinyCtx.imageSmoothingEnabled = true;
  tinyCtx.drawImage(sourceCanvas, x, y, w, h, 0, 0, tinyW, tinyH);

  destCtx.save();
  destCtx.imageSmoothingEnabled = false;
  destCtx.drawImage(tiny, 0, 0, tinyW, tinyH, x, y, w, h);
  destCtx.restore();
}

function applyFallbackBoxBlurRegion(
  sourceCanvas: HTMLCanvasElement,
  destCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const downFactor = Math.max(4, Math.round(radius / 2.2));
  const smallW = Math.max(2, Math.round(w / downFactor));
  const smallH = Math.max(2, Math.round(h / downFactor));
  const small = document.createElement('canvas');
  small.width = smallW;
  small.height = smallH;
  const sCtx = small.getContext('2d');
  if (!sCtx) {
    destCtx.fillStyle = '#000000';
    destCtx.fillRect(x, y, w, h);
    return;
  }
  sCtx.imageSmoothingEnabled = true;
  sCtx.drawImage(sourceCanvas, x, y, w, h, 0, 0, smallW, smallH);

  destCtx.save();
  destCtx.beginPath();
  destCtx.rect(x, y, w, h);
  destCtx.clip();
  destCtx.imageSmoothingEnabled = true;
  destCtx.drawImage(small, 0, 0, smallW, smallH, x, y, w, h);
  destCtx.restore();
}

/**
 * Permanently burns all active (non-protected) redaction boxes into flat output pixels.
 * No original pixel data or metadata layer is preserved beneath redacted areas.
 */
export function renderRedactedCanvas(
  sourceCanvas: HTMLCanvasElement,
  destCanvas: HTMLCanvasElement,
  boxes: readonly RedactionBox[],
  settings: AnonymizerSettings
): void {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  if (destCanvas.width !== width) destCanvas.width = width;
  if (destCanvas.height !== height) destCanvas.height = height;

  const ctx = destCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(sourceCanvas, 0, 0);

  const supportsFilter = typeof ctx.filter === 'string';

  for (const box of boxes) {
    if (box.protected) continue;
    const { x, y, w, h } = expandBoxWithPadding(box, settings.padPercent, width, height);
    const radius = Math.min(18, Math.round(Math.min(w, h) * 0.14));

    if (settings.style === 'black-bar') {
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    } else if (settings.style === 'solid') {
      ctx.save();
      ctx.fillStyle = settings.solidColor || '#111827';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    } else if (settings.style === 'pixelate') {
      applyPixelateRegion(sourceCanvas, ctx, x, y, w, h, settings.pixelSize);
    } else if (settings.style === 'blur') {
      if (supportsFilter) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.filter = `blur(${Math.max(4, Math.round(settings.blurRadius))}px)`;
        // Expand draw slightly so blur edge does not pull transparent pixels inward
        const bleed = Math.ceil(settings.blurRadius * 1.5);
        const sx = Math.max(0, x - bleed);
        const sy = Math.max(0, y - bleed);
        const sw = Math.min(width - sx, w + bleed * 2);
        const sh = Math.min(height - sy, h + bleed * 2);
        ctx.drawImage(sourceCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
        ctx.filter = 'none';
        ctx.restore();
      } else {
        applyFallbackBoxBlurRegion(sourceCanvas, ctx, x, y, w, h, settings.blurRadius);
      }
    } else if (settings.style === 'emoji') {
      ctx.save();
      // Opaque backing guarantees original pixels are completely overwritten
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      if (box.kind === 'face') {
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else {
        ctx.roundRect(x, y, w, h, radius);
      }
      ctx.fill();

      const fontSize = Math.max(18, Math.round(Math.min(w, h) * 0.78));
      ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(settings.emoji || '🙈', x + w / 2, y + h / 2 + fontSize * 0.04);
      ctx.restore();
    }
  }
}

export function renderComparisonCanvas(
  sourceCanvas: HTMLCanvasElement,
  redactedCanvas: HTMLCanvasElement,
  splitPercent: number,
  mode: 'split' | 'side-by-side'
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');

  if (mode === 'side-by-side') {
    const gap = 8;
    out.width = w * 2 + gap;
    out.height = h;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(sourceCanvas, 0, 0);
      ctx.drawImage(redactedCanvas, w + gap, 0);
    }
    return out;
  }

  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (ctx) {
    const splitX = Math.round((w * Math.max(0, Math.min(100, splitPercent))) / 100);
    ctx.drawImage(redactedCanvas, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(splitX - 1.5, 0, 3, h);
  }
  return out;
}

export async function canvasToExportBlob(
  canvas: HTMLCanvasElement,
  format: AnonymizerSettings['exportFormat'],
  quality: number
): Promise<Blob> {
  const mime =
    format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode output image'));
          return;
        }
        resolve(blob);
      },
      mime,
      format === 'png' ? undefined : Math.max(0.6, Math.min(1, quality))
    );
  });
}

/**
 * Strips EXIF / GPS / XMP metadata losslessly using the existing read-only exifRemoverEngine module.
 */
export async function stripExifFromBlob(
  blob: Blob,
  preset: ScrubPresetId = 'gps-only'
): Promise<{ blob: Blob; removedFieldsCount: number; stripped: boolean }> {
  try {
    const raw = new Uint8Array(await blob.arrayBuffer());
    const result = stripImageMetadataLossless(raw, { preset });
    const removedFieldsCount =
      result.removedKeys.length + result.removedSegments.length;
    const cleanCopy = new Uint8Array(result.cleanedBytes);
    return {
      blob: new Blob([cleanCopy], { type: blob.type || 'image/png' }),
      removedFieldsCount,
      stripped: true,
    };
  } catch {
    return { blob, removedFieldsCount: 0, stripped: false };
  }
}

/**
 * Renders a built-in privacy demo scene (two stylized portraits, a sedan with a high-contrast
 * license plate, and a contact badge showing a sample phone & email) so users can test
 * Smart Privacy Sweep immediately with zero uploads.
 */
export function generateSyntheticAnonymizerSample(canvas: HTMLCanvasElement): void {
  const W = 1280;
  const H = 760;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Sky & daylight street backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, 440);
  sky.addColorStop(0, '#bae6fd');
  sky.addColorStop(1, '#f0f9ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 440);

  // Clean concrete buildings (cool neutral tones — zero skin-tone false positives)
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(40, 120, 220, 320);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(300, 170, 180, 270);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(860, 110, 380, 330);

  // Building windows
  ctx.fillStyle = '#e2e8f0';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillRect(70 + c * 62, 155 + r * 62, 38, 38);
      ctx.fillRect(900 + c * 112, 150 + r * 64, 72, 40);
    }
  }

  // Asphalt street & curb
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 440, W, 320);
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 468, W, 292);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 434, W, 16);

  // Draw two people with distinct warm skin tones & clear facial contrast
  const drawPerson = (cx: number, cy: number, skin: string, hair: string, shirt: string) => {
    // Shoulders
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 165, 96, 86, 0, Math.PI, Math.PI * 2);
    ctx.fillRect(cx - 96, cy + 165, 192, 120);
    ctx.fill();

    // Hair silhouette behind head
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 12, 68, 78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face oval
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 56, 70, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle cheek & forehead shading for natural variance
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 28, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Brows
    ctx.strokeStyle = hair;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 32, cy - 18);
    ctx.lineTo(cx - 10, cy - 22);
    ctx.moveTo(cx + 10, cy - 22);
    ctx.lineTo(cx + 32, cy - 18);
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(cx - 21, cy - 6, 10, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 21, cy - 6, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(cx - 21, cy - 6, 4.5, 0, Math.PI * 2);
    ctx.arc(cx + 21, cy - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Nose & mouth
    ctx.strokeStyle = 'rgba(55,25,10,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx - 4, cy + 16);
    ctx.lineTo(cx + 4, cy + 18);
    ctx.stroke();

    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 34, 17, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  drawPerson(220, 320, '#e8be9e', '#1e293b', '#1d4ed8');
  drawPerson(430, 338, '#c68d65', '#0f172a', '#0f766e');

  // Parked sedan on the right side
  const carX = 630;
  const carY = 390;
  ctx.fillStyle = '#1e293b';
  // Tires
  ctx.fillRect(carX + 36, carY + 195, 72, 42);
  ctx.fillRect(carX + 412, carY + 195, 72, 42);

  // Car body
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(carX, carY + 60, 520, 152, 24);
  ctx.fill();

  // Cabin
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(carX + 64, carY - 38, 392, 118, 28);
  ctx.fill();

  // Windshield
  ctx.fillStyle = '#93c5fd';
  ctx.beginPath();
  ctx.roundRect(carX + 86, carY - 18, 348, 78, 16);
  ctx.fill();

  // Headlights
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.roundRect(carX + 24, carY + 96, 76, 30, 8);
  ctx.roundRect(carX + 420, carY + 96, 76, 30, 8);
  ctx.fill();

  // Grille
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(carX + 128, carY + 96, 264, 42, 8);
  ctx.fill();

  // High-contrast license plate (3.5:1 ratio)
  const plateX = carX + 148;
  const plateY = carY + 148;
  const plateW = 224;
  const plateH = 54;
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(plateX, plateY, plateW, plateH, 6);
  ctx.fill();
  ctx.stroke();

  // Blue EU/country stripe
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(plateX + 2, plateY + 2, 24, plateH - 4);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ABC 1234', plateX + plateW / 2 + 12, plateY + plateH / 2 + 2);

  // Sample contact badge card (tests OCR phone/email detection when enabled)
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(875, 42, 360, 118, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('Contact Demo Card', 898, 72);
  ctx.font = '500 19px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#1e293b';
  ctx.fillText('+1 555 019 4820', 898, 104);
  ctx.fillText('user@example.com', 898, 134);
}

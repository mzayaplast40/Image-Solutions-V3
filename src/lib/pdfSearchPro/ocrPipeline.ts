import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, PSM } from 'tesseract.js';
import { buildOrderedTextFromWords, computeQualityGrade } from './arabicSearch.ts';
import { preprocessCanvasForOcr } from './imagePreprocess.ts';
import type {
  OcrDpi,
  OcrLangAvailability,
  OcrLangCode,
  OcrPageResult,
  OcrProgressEvent,
  OcrWordBox,
  PreprocessOptions,
} from './types.ts';

let pdfWorkerReady = false;
function ensurePdfWorker(): void {
  if (!pdfWorkerReady && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    pdfWorkerReady = true;
  }
}

export async function checkLocalOcrLanguages(): Promise<OcrLangAvailability> {
  const probe = async (code: 'ara' | 'eng' | 'urd'): Promise<boolean> => {
    try {
      const res = await fetch(`/tesseract/lang/${code}.traineddata.gz`, { method: 'HEAD' });
      return res.ok;
    } catch {
      return false;
    }
  };
  const [ara, eng, urd] = await Promise.all([probe('ara'), probe('eng'), probe('urd')]);
  return { ara, eng, urd };
}

function resolveTesseractLangs(
  lang: OcrLangCode,
  availability: OcrLangAvailability
): string[] {
  if (lang === 'auto') {
    const out: string[] = [];
    if (availability.ara) out.push('ara');
    if (availability.eng) out.push('eng');
    return out.length > 0 ? out : ['eng'];
  }
  if (lang === 'ara+eng') {
    const out: string[] = [];
    if (availability.ara) out.push('ara');
    if (availability.eng) out.push('eng');
    return out.length > 0 ? out : ['ara', 'eng'];
  }
  if (lang === 'ara+urd') {
    if (!availability.urd) {
      throw new Error('Missing local Urdu OCR model: public/tesseract/lang/urd.traineddata.gz');
    }
    return ['ara', 'urd'];
  }
  if (lang === 'urd' && !availability.urd) {
    throw new Error('Missing local Urdu OCR model: public/tesseract/lang/urd.traineddata.gz');
  }
  return [lang];
}

interface TesseractWordLike {
  text?: string;
  confidence?: number;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
}

interface TesseractDataLike {
  words?: TesseractWordLike[];
  lines?: Array<{ words?: TesseractWordLike[] }>;
  blocks?: Array<{ paragraphs?: Array<{ lines?: Array<{ words?: TesseractWordLike[] }> }> }>;
  text?: string;
  confidence?: number;
}

function extractWordsFromTesseract(
  data: TesseractDataLike,
  pageNumber: number,
  canvasW: number,
  canvasH: number
): OcrWordBox[] {
  const rawWords: TesseractWordLike[] = [];
  if (Array.isArray(data.words) && data.words.length > 0) {
    rawWords.push(...data.words);
  } else if (Array.isArray(data.blocks)) {
    for (const b of data.blocks) {
      for (const p of b.paragraphs ?? []) {
        for (const l of p.lines ?? []) {
          for (const w of l.words ?? []) rawWords.push(w);
        }
      }
    }
  } else if (Array.isArray(data.lines)) {
    for (const l of data.lines) {
      for (const w of l.words ?? []) rawWords.push(w);
    }
  }

  const out: OcrWordBox[] = [];
  const safeW = Math.max(1, canvasW);
  const safeH = Math.max(1, canvasH);

  rawWords.forEach((w, idx) => {
    const txt = (w.text ?? '').trim();
    if (!txt || !w.bbox) return;
    const x = Math.max(0, Math.min(0.99, w.bbox.x0 / safeW));
    const y = Math.max(0, Math.min(0.99, w.bbox.y0 / safeH));
    const width = Math.max(0.006, Math.min(1 - x, (w.bbox.x1 - w.bbox.x0) / safeW));
    const height = Math.max(0.008, Math.min(1 - y, (w.bbox.y1 - w.bbox.y0) / safeH));
    const conf = typeof w.confidence === 'number' && Number.isFinite(w.confidence) ? w.confidence : 0;

    out.push({
      id: `p${pageNumber}-w${idx + 1}`,
      pageNumber,
      text: txt,
      confidence: Math.max(0, Math.min(100, Math.round(conf))),
      x,
      y,
      width,
      height,
    });
  });

  return out;
}

export async function runSearchablePdfOcrPipeline(params: {
  pdfBytes: Uint8Array;
  pageNumbersToOcr: number[]; // 1-based; e.g. only pages missing a text layer
  existingPages: OcrPageResult[];
  lang: OcrLangCode;
  preprocess: PreprocessOptions;
  signal?: AbortSignal;
  onProgress?: (ev: OcrProgressEvent) => void;
}): Promise<OcrPageResult[]> {
  ensurePdfWorker();
  const availability = await checkLocalOcrLanguages();
  const langs = resolveTesseractLangs(params.lang, availability);
  const langLabel = langs.join('+');

  const targets = [...new Set(params.pageNumbersToOcr)].sort((a, b) => a - b);
  if (targets.length === 0) return params.existingPages;

  const loadingTask = pdfjsLib.getDocument({ data: params.pdfBytes.slice() });
  const pdfDoc = await loadingTask.promise;

  // Pool of up to 2 workers when multiple pages need OCR
  const poolSize = targets.length > 1 ? 2 : 1;
  const workers: Array<Awaited<ReturnType<typeof createWorker>>> = [];

  try {
    for (let i = 0; i < poolSize; i += 1) {
      if (params.signal?.aborted) break;
      const w = await createWorker(langs, 1, {
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract/core',
        langPath: '/tesseract/lang',
        gzip: true,
        cacheMethod: 'write', // IndexedDB offline cache
      });
      await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
      workers.push(w);
    }

    const resultMap = new Map<number, OcrPageResult>();
    for (const p of params.existingPages) resultMap.set(p.pageNumber, p);

    let completed = 0;
    let nextCursor = 0;

    const runWorkerLoop = async (worker: Awaited<ReturnType<typeof createWorker>>) => {
      while (!params.signal?.aborted) {
        const idx = nextCursor++;
        if (idx >= targets.length) break;
        const pageNumber = targets[idx];
        if (pageNumber < 1 || pageNumber > pdfDoc.numPages) continue;

        params.onProgress?.({
          pageNumber,
          totalPages: targets.length,
          stage: 'render',
          percent: Math.round((completed / targets.length) * 100),
          langUsed: langLabel,
        });

        const page = await pdfDoc.getPage(pageNumber);
        const baseVp = page.getViewport({ scale: 1 });
        const scale = Math.max(1.5, Math.min(4.2, params.preprocess.dpi / 72));
        const vp = page.getViewport({ scale });

        const rawCanvas = document.createElement('canvas');
        rawCanvas.width = Math.max(1, Math.round(vp.width));
        rawCanvas.height = Math.max(1, Math.round(vp.height));
        let cleanCanvas: HTMLCanvasElement | null = null;

        try {
          const ctx = rawCanvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
          await page.render({ canvasContext: ctx, viewport: vp, canvas: rawCanvas }).promise;

          if (params.signal?.aborted) break;

          params.onProgress?.({
            pageNumber,
            totalPages: targets.length,
            stage: 'preprocess',
            percent: Math.round(((completed + 0.3) / targets.length) * 100),
            langUsed: langLabel,
          });

          const pre = preprocessCanvasForOcr(rawCanvas, params.preprocess);
          cleanCanvas = pre.canvas;

          if (params.signal?.aborted) break;

          params.onProgress?.({
            pageNumber,
            totalPages: targets.length,
            stage: 'ocr',
            percent: Math.round(((completed + 0.55) / targets.length) * 100),
            langUsed: langLabel,
          });

          const rec = await worker.recognize(cleanCanvas, {}, { blocks: true, text: true });
          const data = rec.data as unknown as TesseractDataLike;
          const words = extractWordsFromTesseract(data, pageNumber, cleanCanvas.width, cleanCanvas.height);

          const avgConfidence =
            words.length > 0
              ? Math.round(words.reduce((acc, w) => acc + w.confidence, 0) / words.length)
              : Math.round(typeof data.confidence === 'number' ? data.confidence : 0);

          const fullText = words.length > 0 ? buildOrderedTextFromWords(words) : (data.text ?? '').trim();

          resultMap.set(pageNumber, {
            pageNumber,
            pageWidthPt: baseVp.width,
            pageHeightPt: baseVp.height,
            dpi: params.preprocess.dpi,
            avgConfidence,
            qualityGrade: computeQualityGrade(avgConfidence),
            words,
            fullText,
            hasExistingTextLayer: false,
            usedOcr: true,
            skewAngleDeg: pre.skewAngleDeg,
          });

          completed += 1;
          params.onProgress?.({
            pageNumber,
            totalPages: targets.length,
            stage: 'done',
            percent: Math.round((completed / targets.length) * 100),
            langUsed: langLabel,
          });
        } finally {
          rawCanvas.width = 0;
          rawCanvas.height = 0;
          if (cleanCanvas && cleanCanvas !== rawCanvas) {
            cleanCanvas.width = 0;
            cleanCanvas.height = 0;
          }
          page.cleanup();
        }
      }
    };

    await Promise.all(workers.map((w) => runWorkerLoop(w)));

    if (params.signal?.aborted) {
      params.onProgress?.({
        pageNumber: targets[0],
        totalPages: targets.length,
        stage: 'cancelled',
        percent: Math.round((completed / targets.length) * 100),
        langUsed: langLabel,
      });
    }

    return [...resultMap.values()].sort((a, b) => a.pageNumber - b.pageNumber);
  } finally {
    await Promise.all(workers.map((w) => w.terminate().catch(() => {})));
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export async function reOcrSinglePageAtDpi(params: {
  pdfBytes: Uint8Array;
  pageNumber: number;
  existingPages: OcrPageResult[];
  lang: OcrLangCode;
  preprocess: PreprocessOptions;
  higherDpi: OcrDpi;
  signal?: AbortSignal;
}): Promise<OcrPageResult[]> {
  return runSearchablePdfOcrPipeline({
    pdfBytes: params.pdfBytes,
    pageNumbersToOcr: [params.pageNumber],
    existingPages: params.existingPages,
    lang: params.lang,
    preprocess: { ...params.preprocess, dpi: params.higherDpi },
    signal: params.signal,
  });
}

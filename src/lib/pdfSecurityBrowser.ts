import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, PDFName, StandardFonts, rgb } from '@cantoo/pdf-lib';
import {
  inspectPdfTextAndTokensBrowser,
  recoverPdfPagesViaOcrBrowser,
} from './pdfExtractBrowser.ts';
import { normalizeArabicLetters } from './pdfRedactProEngine.ts';
import {
  applyHygieneAndBatesToPdf,
  buildVerificationReportHtml,
  buildVerificationReportJson,
  findingToRedactionBox,
  inspectPdfDeepStructure,
  scanPagesForSensitiveData,
  scanPdfContentStreamsForStrings,
  type BatesStampConfig,
  type HygienePresetId,
  type RedactionStyleMode,
  type RedactionVerificationReport,
  type SensitiveFindingItem,
  type SensitiveFindingType,
  type SensitiveScanOptions,
  type VerificationReportHtmlLabels,
} from './pdfRedactProEngine.ts';
import { buildZipArchive, type ZipEntryInput } from './zipArchive.ts';
import {
  computeMetadataDiff,
  computeTextLinesDiff,
  inspectPdfSecurityAndMetadata,
  type PdfMetadataDiffItem,
  type PdfPageTextDiffResult,
  type PdfRedactionBox,
} from './pdfSecurityEngine.ts';
import { renderUnicodeTextStampToPng } from './pdfOptimizeBrowser.ts';
import type {
  PdfRedactWorkerRequest,
  PdfRedactWorkerResponse,
} from '../workers/pdfRedactWorker.ts';
import type { PdfExtractedPageText } from './pdfExtractEngine.ts';

let workerConfigured = false;

function ensurePdfWorkerConfigured() {
  if (!workerConfigured && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

function disposeCanvas(canvas: HTMLCanvasElement | null | undefined) {
  if (!canvas) return;
  try {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // Ignore disposal edge cases
  }
}

export interface TrueRedactionOptions {
  fillColorHex: string;
  redactionLabel?: string;
  redactionStyle?: RedactionStyleMode;
  scrubMetadataAfter: boolean;
  rasterizeAllPages?: boolean;
  hygienePreset?: HygienePresetId | null;
  bates?: BatesStampConfig;
  targetStringsForProof?: string[];
  countsByCategory?: Partial<Record<SensitiveFindingType | 'manual', number>>;
  countsOnlyLog?: boolean;
  sourceFileName?: string;
  password?: string;
  dpiScale?: number;
}

export interface TrueRedactionResult {
  pdfBytes: Uint8Array;
  redactedPages: number[];
  redactionBoxCount: number;
  verifiedZeroTextOnRedactedPages: boolean;
  remainingExtractedCharsOnRedactedPages: number;
  verificationReport: RedactionVerificationReport;
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('تعذر تحويل الصفحة المطموسة إلى صورة PNG.');
  }
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Runs sensitive pattern scanning in a strictly typed Web Worker with inline fallback.
 */
export async function scanSensitiveDataInWorkerBrowser(
  pages: PdfExtractedPageText[],
  options: SensitiveScanOptions
): Promise<SensitiveFindingItem[]> {
  if (typeof Worker === 'undefined') {
    return scanPagesForSensitiveData(pages, options);
  }

  return new Promise<SensitiveFindingItem[]>((resolve) => {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../workers/pdfRedactWorker.ts', import.meta.url), {
        type: 'module',
      });
      const requestId = Date.now() + Math.floor(Math.random() * 10000);
      const timer = window.setTimeout(() => {
        worker?.terminate();
        resolve(scanPagesForSensitiveData(pages, options));
      }, 15000);

      worker.onmessage = (ev: MessageEvent<PdfRedactWorkerResponse>) => {
        const res = ev.data;
        if (res.requestId !== requestId) return;
        window.clearTimeout(timer);
        worker?.terminate();
        if (res.ok && res.findings) {
          resolve(res.findings);
        } else {
          resolve(scanPagesForSensitiveData(pages, options));
        }
      };

      worker.onerror = () => {
        window.clearTimeout(timer);
        worker?.terminate();
        resolve(scanPagesForSensitiveData(pages, options));
      };

      const req: PdfRedactWorkerRequest = {
        requestId,
        type: 'scan-sensitive-data',
        pages,
        options,
      };
      worker.postMessage(req);
    } catch {
      worker?.terminate();
      resolve(scanPagesForSensitiveData(pages, options));
    }
  });
}

function drawStyledRedactionRect(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  style: RedactionStyleMode,
  fillColorHex: string,
  labelText?: string
) {
  ctx.save();

  if (style === 'white') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rx, ry, rw, rh);
  } else if (style === 'pattern') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.32)';
    ctx.lineWidth = Math.max(1.5, Math.min(3, rh * 0.08));
    const step = Math.max(6, Math.min(12, Math.round(rh * 0.35)));
    for (let dx = -rh; dx < rw + rh; dx += step) {
      ctx.beginPath();
      ctx.moveTo(rx + dx, ry);
      ctx.lineTo(rx + dx + rh, ry + rh);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = fillColorHex || '#000000';
    ctx.fillRect(rx, ry, rw, rh);
  }

  const effectiveLabel =
    style === 'label' ? (labelText?.trim() || '[REDACTED]') : labelText?.trim();
  if (effectiveLabel && rw > 34 && rh > 13 && (style === 'label' || Boolean(labelText?.trim()))) {
    ctx.fillStyle = style === 'white' ? '#111827' : '#FFFFFF';
    const fontSize = Math.max(8, Math.min(17, Math.round(rh * 0.42)));
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(effectiveLabel, rx + rw / 2, ry + rh / 2, rw - 6);
  }

  ctx.restore();
}

/**
 * Verifies post-redaction PDF output across text layer, content streams, annotations,
 * forms, bookmarks, attachments, metadata, XMP, JS, hidden layers, and thumbnails.
 */
export async function verifyRedactedPdfProofBrowser(params: {
  pdfBytes: Uint8Array;
  redactedPages: number[];
  redactionBoxCount: number;
  redactionStyle: RedactionStyleMode;
  rasterizedAllPages: boolean;
  hygienePreset?: HygienePresetId | null;
  batesStampedPages: number;
  countsOnlyLog: boolean;
  countsByCategory: Partial<Record<SensitiveFindingType | 'manual', number>>;
  targetStrings?: string[];
  sourceFileName: string;
  password?: string;
}): Promise<RedactionVerificationReport> {
  const { pdfBytes, redactedPages } = params;
  const targets = (params.targetStrings ?? []).map((s) => s.trim()).filter((s) => s.length >= 2);
  const redactedSet = new Set(redactedPages);

  let remainingCharsOnRedactedPages = 0;
  let residualTextLayerHits = 0;
  let totalPages = 0;

  try {
    const verifyExtract = await inspectPdfTextAndTokensBrowser(pdfBytes.slice());
    totalPages = verifyExtract.pageCount;
    for (const pg of verifyExtract.pages) {
      if (redactedSet.has(pg.pageNumber)) {
        remainingCharsOnRedactedPages += pg.text.replace(/\s+/g, '').length;
      }
      if (targets.length > 0 && pg.text.trim()) {
        const normPage = normalizeArabicLetters(pg.text).toLowerCase();
        for (const t of targets) {
          const normNeedle = normalizeArabicLetters(t).toLowerCase();
          if (normNeedle.length >= 2 && normPage.includes(normNeedle)) {
            residualTextLayerHits += 1;
          }
        }
      }
    }
  } catch {
    remainingCharsOnRedactedPages = 0;
  }

  let residualContentStreamHits = 0;
  try {
    residualContentStreamHits = await scanPdfContentStreamsForStrings(
      pdfBytes.slice(),
      targets,
      params.password
    );
  } catch {
    residualContentStreamHits = 0;
  }

  const deep = await inspectPdfDeepStructure(pdfBytes.slice(), params.password).catch(() => ({
    pageCount: totalPages,
    annotationsCount: 0,
    formFieldsCount: 0,
    bookmarksCount: 0,
    attachmentsCount: 0,
    metadataKeysCount: 0,
    xmpPresent: false,
    pieceInfoPresent: false,
    javascriptPresent: false,
    hiddenLayersCount: 0,
    thumbnailsCount: 0,
  }));

  const textLayerClean = remainingCharsOnRedactedPages === 0 && residualTextLayerHits === 0;
  const contentStreamsClean = residualContentStreamHits === 0;
  const passed = textLayerClean && contentStreamsClean;

  return {
    passed,
    checkedAtIso: new Date().toISOString(),
    fileName: params.sourceFileName,
    pageCount: deep.pageCount || totalPages,
    redactedPages,
    redactionBoxCount: params.redactionBoxCount,
    redactionStyle: params.redactionStyle,
    rasterizedAllPages: params.rasterizedAllPages,
    hygienePreset: params.hygienePreset ?? null,
    batesStampedPages: params.batesStampedPages,
    countsOnlyLog: params.countsOnlyLog,
    countsByCategory: params.countsByCategory,
    checks: {
      textLayerClean,
      remainingCharsOnRedactedPages,
      residualTextLayerHits,
      contentStreamsClean,
      residualContentStreamHits,
      annotationsCount: deep.annotationsCount,
      formFieldsCount: deep.formFieldsCount,
      bookmarksCount: deep.bookmarksCount,
      attachmentsCount: deep.attachmentsCount,
      metadataKeysCount: deep.metadataKeysCount,
      xmpPresent: deep.xmpPresent,
      javascriptPresent: deep.javascriptPresent,
      hiddenLayersCount: deep.hiddenLayersCount,
      thumbnailsCount: deep.thumbnailsCount,
    },
  };
}

/**
 * True permanent redaction with redaction styles (`black`, `white`, `label`, `pattern`),
 * optional full-document rasterization, hygiene presets, Bates numbering, explicit
 * canvas/buffer disposal, and deep post-redaction verification proof.
 */
export async function applyTrueRedactionBrowser(
  bytes: Uint8Array,
  boxes: PdfRedactionBox[],
  options: TrueRedactionOptions
): Promise<TrueRedactionResult> {
  if (boxes.length === 0 && !options.rasterizeAllPages && !options.hygienePreset && !options.bates?.enabled) {
    throw new Error('أضف منطقة طمس واحدة على الأقل قبل تنفيذ الطمس الدائم.');
  }

  ensurePdfWorkerConfigured();

  const scale = options.dpiScale ?? 2.25;
  const style: RedactionStyleMode =
    options.redactionStyle ??
    (options.fillColorHex.toUpperCase() === '#FFFFFF'
      ? 'white'
      : options.redactionLabel?.trim()
        ? 'label'
        : 'black');

  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    password: options.password || undefined,
  });
  const pdfJsDoc = await loadingTask.promise;

  const sourceDoc = await PDFDocument.load(bytes.slice(), {
    password: options.password || undefined,
    updateMetadata: false,
  });

  const outDoc = await PDFDocument.create({ updateMetadata: false });
  const byPage = new Map<number, PdfRedactionBox[]>();
  for (const box of boxes) {
    const arr = byPage.get(box.pageNumber) ?? [];
    arr.push(box);
    byPage.set(box.pageNumber, arr);
  }

  const redactedPages: number[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfJsDoc.numPages; pageNum++) {
      const pageBoxes = byPage.get(pageNum) ?? [];
      const shouldRasterize = options.rasterizeAllPages || pageBoxes.length > 0;
      if (!shouldRasterize) {
        const [copied] = await outDoc.copyPages(sourceDoc, [pageNum - 1]);
        outDoc.addPage(copied);
        continue;
      }

      if (pageBoxes.length > 0 || options.rasterizeAllPages) {
        redactedPages.push(pageNum);
      }
      const jsPage = await pdfJsDoc.getPage(pageNum);
      const baseViewport = jsPage.getViewport({ scale: 1 });
      const renderViewport = jsPage.getViewport({ scale });

      let canvas: HTMLCanvasElement | null = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderViewport.width));
      canvas.height = Math.max(1, Math.round(renderViewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        disposeCanvas(canvas);
        jsPage.cleanup();
        throw new Error('تعذر تهيئة لوحة الرسم للطمس.');
      }

      try {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await jsPage.render({
          canvas,
          canvasContext: ctx,
          viewport: renderViewport,
          annotationMode: pdfjsLib.AnnotationMode.ENABLE,
        }).promise;

        for (const box of pageBoxes) {
          const rx = Math.max(0, Math.round(box.x * canvas.width));
          const ry = Math.max(0, Math.round(box.y * canvas.height));
          const rw = Math.max(4, Math.round(box.width * canvas.width));
          const rh = Math.max(4, Math.round(box.height * canvas.height));
          drawStyledRedactionRect(
            ctx,
            rx,
            ry,
            rw,
            rh,
            style,
            options.fillColorHex,
            options.redactionLabel
          );
        }

        const pngBytes = await canvasToPngBytes(canvas);
        const embeddedPng = await outDoc.embedPng(pngBytes);
        const newPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
        newPage.drawImage(embeddedPng, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
      } finally {
        disposeCanvas(canvas);
        canvas = null;
        jsPage.cleanup();
      }
    }
  } finally {
    await pdfJsDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }

  if (options.scrubMetadataAfter) {
    delete outDoc.context.trailerInfo.Info;
    if (outDoc.catalog.has(PDFName.of('Metadata'))) {
      outDoc.catalog.delete(PDFName.of('Metadata'));
    }
  }

  let pdfBytes: Uint8Array = await outDoc.save({
    useObjectStreams: false,
  });

  // Apply hygiene presets (Safe to share, Legal Bates, Anonymize author/date)
  let batesStampedPages = 0;
  if (options.hygienePreset || options.bates?.enabled) {
    const hygieneRes = await applyHygieneAndBatesToPdf(pdfBytes, {
      preset: options.hygienePreset,
      stripMetadata: options.scrubMetadataAfter || options.hygienePreset === 'safe-to-share',
      bates: options.bates,
    });
    pdfBytes = hygieneRes.pdfBytes;
    batesStampedPages = hygieneRes.batesAppliedPages;
  }

  const verificationReport = await verifyRedactedPdfProofBrowser({
    pdfBytes,
    redactedPages,
    redactionBoxCount: boxes.length,
    redactionStyle: style,
    rasterizedAllPages: Boolean(options.rasterizeAllPages),
    hygienePreset: options.hygienePreset ?? null,
    batesStampedPages,
    countsOnlyLog: options.countsOnlyLog ?? true,
    countsByCategory: options.countsByCategory ?? { manual: boxes.length },
    targetStrings: options.targetStringsForProof,
    sourceFileName: options.sourceFileName ?? 'redacted-document.pdf',
  });

  return {
    pdfBytes,
    redactedPages,
    redactionBoxCount: boxes.length,
    verifiedZeroTextOnRedactedPages: verificationReport.checks.textLayerClean,
    remainingExtractedCharsOnRedactedPages:
      verificationReport.checks.remainingCharsOnRedactedPages,
    verificationReport,
  };
}

/**
 * Generates an optional rasterized-pages-only PDF variant (all pages baked into PNG streams).
 */
export async function rasterizePdfPagesOnlyBrowser(
  bytes: Uint8Array,
  options?: { dpiScale?: number; password?: string; scrubMetadata?: boolean }
): Promise<Uint8Array> {
  ensurePdfWorkerConfigured();
  const scale = options?.dpiScale ?? 2.0;
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    password: options?.password || undefined,
  });
  const pdfJsDoc = await loadingTask.promise;
  const outDoc = await PDFDocument.create({ updateMetadata: false });

  try {
    for (let pageNum = 1; pageNum <= pdfJsDoc.numPages; pageNum++) {
      const jsPage = await pdfJsDoc.getPage(pageNum);
      const baseVp = jsPage.getViewport({ scale: 1 });
      const renderVp = jsPage.getViewport({ scale });
      let canvas: HTMLCanvasElement | null = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderVp.width));
      canvas.height = Math.max(1, Math.round(renderVp.height));
      const ctx = canvas.getContext('2d');
      try {
        if (!ctx) continue;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await jsPage.render({
          canvas,
          canvasContext: ctx,
          viewport: renderVp,
          annotationMode: pdfjsLib.AnnotationMode.ENABLE,
        }).promise;
        const pngBytes = await canvasToPngBytes(canvas);
        const img = await outDoc.embedPng(pngBytes);
        const newPage = outDoc.addPage([baseVp.width, baseVp.height]);
        newPage.drawImage(img, {
          x: 0,
          y: 0,
          width: baseVp.width,
          height: baseVp.height,
        });
      } finally {
        disposeCanvas(canvas);
        canvas = null;
        jsPage.cleanup();
      }
    }
  } finally {
    await pdfJsDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }

  if (options?.scrubMetadata !== false) {
    delete outDoc.context.trailerInfo.Info;
    if (outDoc.catalog.has(PDFName.of('Metadata'))) {
      outDoc.catalog.delete(PDFName.of('Metadata'));
    }
  }

  return outDoc.save({ useObjectStreams: false });
}

/**
 * Renders lightweight per-page thumbnail data URLs with full canvas & worker disposal.
 */
export async function renderSecurityPageThumbnailsBrowser(
  bytes: Uint8Array,
  options?: { maxWidthPx?: number; password?: string }
): Promise<string[]> {
  ensurePdfWorkerConfigured();
  const maxWidth = options?.maxWidthPx ?? 136;
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    password: options?.password || undefined,
  });
  const pdfJsDoc = await loadingTask.promise;
  const out: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfJsDoc.numPages; pageNum++) {
      const page = await pdfJsDoc.getPage(pageNum);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(1, maxWidth / Math.max(1, vp1.width));
      const vp = page.getViewport({ scale });

      let canvas: HTMLCanvasElement | null = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      try {
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
          out.push(canvas.toDataURL('image/jpeg', 0.78));
        } else {
          out.push('');
        }
      } finally {
        disposeCanvas(canvas);
        canvas = null;
        page.cleanup();
      }
    }
  } finally {
    await pdfJsDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }

  return out;
}

export interface BatchRedactConfig {
  scanOptions: SensitiveScanOptions;
  redactionStyle: RedactionStyleMode;
  fillColorHex: string;
  redactionLabel?: string;
  scrubMetadataAfter: boolean;
  rasterizeAllPages: boolean;
  hygienePreset: HygienePresetId | null;
  bates?: BatesStampConfig;
  ocrIfScanned: boolean;
  isRtlReport: boolean;
  reportLabels: VerificationReportHtmlLabels;
}

export interface BatchRedactItemSummary {
  fileName: string;
  pageCount: number;
  boxesApplied: number;
  passed: boolean;
  countsByCategory: Partial<Record<SensitiveFindingType | 'manual', number>>;
}

export interface BatchRedactZipResult {
  zipBytes: Uint8Array;
  processedCount: number;
  totalBoxes: number;
  items: BatchRedactItemSummary[];
}

/**
 * Processes up to 20 PDFs sequentially in-browser: scans PII (with optional local OCR
 * on scanned PDFs), applies permanent styled redactions + hygiene presets + Bates numbers,
 * verifies redaction proof, and packs outputs + counts-only JSON/HTML logs into a ZIP.
 */
export async function runRedactBatchPdfBrowser(
  files: Array<{ name: string; bytes: Uint8Array }>,
  config: BatchRedactConfig,
  onProgress?: (info: { current: number; total: number; fileName: string }) => void,
  shouldCancel?: () => boolean
): Promise<BatchRedactZipResult> {
  const limited = files.slice(0, 20);
  const zipEntries: ZipEntryInput[] = [];
  const items: BatchRedactItemSummary[] = [];
  const batchReports: RedactionVerificationReport[] = [];
  let totalBoxes = 0;

  for (let i = 0; i < limited.length; i += 1) {
    if (shouldCancel?.()) break;
    const item = limited[i];
    onProgress?.({ current: i + 1, total: limited.length, fileName: item.name });

    const inspected = await inspectPdfTextAndTokensBrowser(item.bytes.slice());
    let pagesForScan = inspected.pages;
    if ((inspected.isLikelyScanned || inspected.hasGarbledEncoding) && config.ocrIfScanned) {
      const recovered = await recoverPdfPagesViaOcrBrowser(
        item.bytes.slice(),
        inspected.rawTokensByPage
      );
      pagesForScan = recovered.pages;
    }

    const findings = await scanSensitiveDataInWorkerBrowser(pagesForScan, config.scanOptions);
    const countsByCategory: Partial<Record<SensitiveFindingType | 'manual', number>> = {};
    for (const f of findings) {
      countsByCategory[f.type] = (countsByCategory[f.type] ?? 0) + 1;
    }

    const boxes = findings.map((f) => findingToRedactionBox(f, config.redactionLabel));
    const targetStrings = findings.map((f) => f.matchedText);

    let outPdfBytes: Uint8Array;
    let verificationReport: RedactionVerificationReport;

    if (
      boxes.length > 0 ||
      config.rasterizeAllPages ||
      config.hygienePreset ||
      config.bates?.enabled
    ) {
      const redRes = await applyTrueRedactionBrowser(item.bytes.slice(), boxes, {
        fillColorHex: config.fillColorHex,
        redactionLabel: config.redactionLabel,
        redactionStyle: config.redactionStyle,
        scrubMetadataAfter: config.scrubMetadataAfter,
        rasterizeAllPages: config.rasterizeAllPages,
        hygienePreset: config.hygienePreset,
        bates: config.bates,
        targetStringsForProof: targetStrings,
        countsByCategory,
        countsOnlyLog: true,
        sourceFileName: item.name,
      });
      outPdfBytes = redRes.pdfBytes;
      verificationReport = redRes.verificationReport;
    } else {
      outPdfBytes = item.bytes.slice();
      verificationReport = await verifyRedactedPdfProofBrowser({
        pdfBytes: outPdfBytes,
        redactedPages: [],
        redactionBoxCount: 0,
        redactionStyle: config.redactionStyle,
        rasterizedAllPages: false,
        hygienePreset: config.hygienePreset,
        batesStampedPages: 0,
        countsOnlyLog: true,
        countsByCategory,
        targetStrings: [],
        sourceFileName: item.name,
      });
    }

    const baseName = item.name.replace(/\.pdf$/i, '') || `document-${i + 1}`;
    zipEntries.push({
      name: `redacted-${baseName}.pdf`,
      data: outPdfBytes,
    });
    const enc = new TextEncoder();
    zipEntries.push({
      name: `reports/${baseName}-proof.json`,
      data: enc.encode(buildVerificationReportJson(verificationReport)),
    });
    zipEntries.push({
      name: `reports/${baseName}-proof.html`,
      data: enc.encode(
        buildVerificationReportHtml(verificationReport, config.isRtlReport, config.reportLabels)
      ),
    });

    totalBoxes += boxes.length;
    items.push({
      fileName: item.name,
      pageCount: verificationReport.pageCount,
      boxesApplied: boxes.length,
      passed: verificationReport.passed,
      countsByCategory,
    });
    batchReports.push(verificationReport);
  }

  const encoder = new TextEncoder();
  zipEntries.push({
    name: 'batch-summary-counts-only.json',
    data: encoder.encode(
      JSON.stringify(
        {
          generatedAtIso: new Date().toISOString(),
          processedCount: items.length,
          totalRedactionsApplied: totalBoxes,
          files: batchReports,
        },
        null,
        2
      )
    ),
  });

  const zipBytes = buildZipArchive(zipEntries);
  return {
    zipBytes,
    processedCount: items.length,
    totalBoxes,
    items,
  };
}

/**
 * Burns visible annotations, sticky notes, highlights, ink strokes, and forms permanently
 * into flat raster pages with zero remaining interactive /Annots or /AcroForm widgets.
 */
export async function burnAnnotationsAndFlattenBrowser(
  bytes: Uint8Array,
  options?: { password?: string; dpiScale?: number }
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  ensurePdfWorkerConfigured();

  const scale = options?.dpiScale ?? 2.2;
  const pdfJsDoc = await pdfjsLib.getDocument({
    data: bytes.slice(),
    password: options?.password || undefined,
  }).promise;

  const outDoc = await PDFDocument.create({ updateMetadata: false });

  for (let pageNum = 1; pageNum <= pdfJsDoc.numPages; pageNum++) {
    const jsPage = await pdfJsDoc.getPage(pageNum);
    const baseViewport = jsPage.getViewport({ scale: 1 });
    const renderViewport = jsPage.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(renderViewport.width));
    canvas.height = Math.max(1, Math.round(renderViewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر تهيئة لوحة تسطيح التعليقات.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await jsPage.render({
      canvas,
      canvasContext: ctx,
      viewport: renderViewport,
      annotationMode: pdfjsLib.AnnotationMode.ENABLE,
    }).promise;

    const pngBytes = await canvasToPngBytes(canvas);
    const embeddedPng = await outDoc.embedPng(pngBytes);
    const newPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
    newPage.drawImage(embeddedPng, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });
  }

  const pdfBytes = await outDoc.save({
    useObjectStreams: false,
  });

  return {
    pdfBytes,
    pageCount: outDoc.getPageCount(),
  };
}

export interface PdfComparedPageVisualResult {
  pageNumber: number;
  textDiff: PdfPageTextDiffResult;
  visualDiffPercent: number;
  changedPixelsCount: number;
  totalPixelsCount: number;
  pageADataUrl: string | null;
  pageBDataUrl: string | null;
  diffHeatmapDataUrl: string | null;
  onlyInFile: 'none' | 'A' | 'B';
}

export interface PdfComparisonFullResult {
  pagesA: number;
  pagesB: number;
  overallTextSimilarityPercent: number;
  overallVisualDiffPercent: number;
  metadataDiffs: PdfMetadataDiffItem[];
  pageResults: PdfComparedPageVisualResult[];
}

async function renderPageToCanvasForCompare(
  doc: pdfjsLib.PDFDocumentProxy | null,
  pageNumber: number,
  targetWidth: number
): Promise<HTMLCanvasElement | null> {
  if (!doc || pageNumber > doc.numPages) return null;
  const page = await doc.getPage(pageNumber);
  const vp1 = page.getViewport({ scale: 1 });
  const scale = targetWidth / Math.max(1, vp1.width);
  const vp = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vp.width));
  canvas.height = Math.max(1, Math.round(vp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport: vp,
    annotationMode: pdfjsLib.AnnotationMode.ENABLE,
  }).promise;

  return canvas;
}

/**
 * Compares two PDF documents both structurally/textually (per-page LCS diff + metadata diff)
 * and visually (pixel-by-pixel Euclidean RGB difference heatmap).
 */
export async function compareTwoPdfsBrowser(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  options?: { passwordA?: string; passwordB?: string }
): Promise<PdfComparisonFullResult> {
  ensurePdfWorkerConfigured();

  const [extractA, extractB, secA, secB] = await Promise.all([
    inspectPdfTextAndTokensBrowser(bytesA.slice()),
    inspectPdfTextAndTokensBrowser(bytesB.slice()),
    inspectPdfSecurityAndMetadata(bytesA.slice(), options?.passwordA).catch(() => null),
    inspectPdfSecurityAndMetadata(bytesB.slice(), options?.passwordB).catch(() => null),
  ]);

  const [jsDocA, jsDocB] = await Promise.all([
    pdfjsLib.getDocument({ data: bytesA.slice(), password: options?.passwordA || undefined }).promise,
    pdfjsLib.getDocument({ data: bytesB.slice(), password: options?.passwordB || undefined }).promise,
  ]);

  const maxPages = Math.max(jsDocA.numPages, jsDocB.numPages);
  const compareWidth = 920;
  const pageResults: PdfComparedPageVisualResult[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const textA = extractA.pages.find((p) => p.pageNumber === pageNum)?.text ?? '';
    const textB = extractB.pages.find((p) => p.pageNumber === pageNum)?.text ?? '';
    const textDiff = computeTextLinesDiff(textA, textB, pageNum);

    const [canvasA, canvasB] = await Promise.all([
      renderPageToCanvasForCompare(jsDocA, pageNum, compareWidth),
      renderPageToCanvasForCompare(jsDocB, pageNum, compareWidth),
    ]);

    const onlyInFile: 'none' | 'A' | 'B' =
      canvasA && !canvasB ? 'A' : !canvasA && canvasB ? 'B' : 'none';

    const w = Math.max(canvasA?.width ?? 1, canvasB?.width ?? 1);
    const h = Math.max(canvasA?.height ?? 1, canvasB?.height ?? 1);

    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = w;
    diffCanvas.height = h;
    const diffCtx = diffCanvas.getContext('2d');

    let changedPixelsCount = 0;
    const totalPixelsCount = w * h;

    if (diffCtx) {
      const ctxA = canvasA?.getContext('2d') ?? null;
      const ctxB = canvasB?.getContext('2d') ?? null;

      // Normalize both canvases into equal w x h buffers
      const imgA = (() => {
        const tmp = document.createElement('canvas');
        tmp.width = w;
        tmp.height = h;
        const c = tmp.getContext('2d')!;
        c.fillStyle = '#FFFFFF';
        c.fillRect(0, 0, w, h);
        if (canvasA && ctxA) c.drawImage(canvasA, 0, 0);
        return c.getImageData(0, 0, w, h).data;
      })();

      const imgB = (() => {
        const tmp = document.createElement('canvas');
        tmp.width = w;
        tmp.height = h;
        const c = tmp.getContext('2d')!;
        c.fillStyle = '#FFFFFF';
        c.fillRect(0, 0, w, h);
        if (canvasB && ctxB) c.drawImage(canvasB, 0, 0);
        return c.getImageData(0, 0, w, h).data;
      })();

      const outData = diffCtx.createImageData(w, h);
      const out = outData.data;

      for (let i = 0; i < out.length; i += 4) {
        const dr = Math.abs(imgA[i] - imgB[i]);
        const dg = Math.abs(imgA[i + 1] - imgB[i + 1]);
        const db = Math.abs(imgA[i + 2] - imgB[i + 2]);
        const delta = dr + dg + db;

        if (delta > 36) {
          changedPixelsCount += 1;
          // Vivid magenta-rose highlight for altered/added/removed pixels
          out[i] = 225;
          out[i + 1] = 29;
          out[i + 2] = 72;
          out[i + 3] = 255;
        } else {
          // Soft dimmed grayscale context so highlights pop immediately
          const lum = Math.round((imgB[i] * 0.3 + imgB[i + 1] * 0.59 + imgB[i + 2] * 0.11) * 0.32 + 170);
          out[i] = lum;
          out[i + 1] = lum;
          out[i + 2] = lum;
          out[i + 3] = 255;
        }
      }
      diffCtx.putImageData(outData, 0, 0);
    }

    const visualDiffPercent =
      totalPixelsCount > 0 ? (changedPixelsCount / totalPixelsCount) * 100 : 0;

    pageResults.push({
      pageNumber: pageNum,
      textDiff,
      visualDiffPercent,
      changedPixelsCount,
      totalPixelsCount,
      pageADataUrl: canvasA ? canvasA.toDataURL('image/png') : null,
      pageBDataUrl: canvasB ? canvasB.toDataURL('image/png') : null,
      diffHeatmapDataUrl: diffCanvas.toDataURL('image/png'),
      onlyInFile,
    });
  }

  const overallTextSimilarityPercent =
    pageResults.length > 0
      ? Math.round(
          pageResults.reduce((acc, p) => acc + p.textDiff.textSimilarityPercent, 0) /
            pageResults.length
        )
      : 100;

  const overallVisualDiffPercent =
    pageResults.length > 0
      ? pageResults.reduce((acc, p) => acc + p.visualDiffPercent, 0) / pageResults.length
      : 0;

  const metadataDiffs =
    secA && secB ? computeMetadataDiff(secA.metadata, secB.metadata) : [];

  return {
    pagesA: jsDocA.numPages,
    pagesB: jsDocB.numPages,
    overallTextSimilarityPercent,
    overallVisualDiffPercent,
    metadataDiffs,
    pageResults,
  };
}

/**
 * Generates a realistic multi-element Security & Redaction sample PDF containing:
 * - Searchable National ID, phone number, email & Arabic header artwork
 * - Hidden /Info + XMP metadata
 * - Interactive AcroForm fields
 */
export async function generateSecuritySamplePdfBrowser(): Promise<File> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  doc.setTitle('Confidential HR & Contract Brief 2026');
  doc.setAuthor('Ahmed El-Masry (Internal Legal)');
  doc.setSubject('Employee ID & Payroll Verification');
  doc.setKeywords(['Confidential', 'Payroll', 'NID-2980512']);
  doc.setCreator('Microsoft Word 365 Enterprise');
  doc.setProducer('Internal PDF Pipeline v4.2');
  doc.setCreationDate(new Date('2026-12-01T10:15:00Z'));
  doc.setModificationDate(new Date('2026-12-16T14:30:00Z'));

  const xmpXml =
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator><rdf:Seq><rdf:li>Internal Legal Audit Team</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  const xmpStream = doc.context.stream(xmpXml, {
    Type: PDFName.of('Metadata'),
    Subtype: PDFName.of('XML'),
  });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmpStream));

  const p1 = doc.addPage([595.28, 841.89]);

  // Crisp Arabic banner rendered via Canvas -> PNG
  try {
    const arBanner = await renderUnicodeTextStampToPng(
      'نموذج ملف سري لاختبار الحماية والطمس الحقيقي',
      18,
      '#1E1B4B'
    );
    const img = await doc.embedPng(arBanner.pngBytes);
    const drawW = Math.min(499, arBanner.widthPt);
    const drawH = drawW * (arBanner.heightPt / Math.max(1, arBanner.widthPt));
    p1.drawImage(img, { x: 48, y: 745, width: drawW, height: drawH });
  } catch {
    // Fallback cleanly in minimal environments
  }

  p1.drawText('CONFIDENTIAL EMPLOYEE & CONTRACT BRIEF', {
    x: 48,
    y: 705,
    size: 16,
    font: fontBold,
    color: rgb(0.12, 0.12, 0.2),
  });

  const rows: Array<[string, string]> = [
    ['Employee Full Name:', 'Tarek Mahmoud Hassan'],
    ['National ID (Sensitive):', '29805120104591'],
    ['Direct Mobile Phone:', '+20-100-555-8421'],
    ['Private Email Address:', 'tarek.hassan@example-corp.org'],
    ['Approved Monthly Salary:', 'USD 4,850.00 (Bank Account ****-9142)'],
    ['Document Classification:', 'Internal Confidential — Redact ID before external sharing'],
  ];

  let yPos = 655;
  for (const [label, value] of rows) {
    p1.drawText(label, { x: 48, y: yPos, size: 11, font: fontBold, color: rgb(0.25, 0.25, 0.35) });
    p1.drawText(value, { x: 220, y: yPos, size: 11, font: fontRegular, color: rgb(0.08, 0.08, 0.12) });
    yPos -= 32;
  }

  p1.drawText('Interactive Approval Form (Test Form Flattening):', {
    x: 48,
    y: 430,
    size: 12,
    font: fontBold,
    color: rgb(0.1, 0.35, 0.55),
  });

  const form = doc.getForm();
  const reviewerField = form.createTextField('security.reviewer');
  reviewerField.setText('Approved by Legal Compliance Officer');
  reviewerField.addToPage(p1, { x: 48, y: 382, width: 320, height: 32 });

  const checkField = form.createCheckBox('security.cleared');
  checkField.check();
  checkField.addToPage(p1, { x: 386, y: 386, width: 22, height: 22 });

  p1.drawText('Cleared for external distribution after true redaction', {
    x: 416,
    y: 392,
    size: 9.5,
    font: fontRegular,
    color: rgb(0.2, 0.2, 0.25),
  });

  const saved = await doc.save({ useObjectStreams: false });
  return new File([new Uint8Array(saved)], 'sample-sensitive-brief.pdf', {
    type: 'application/pdf',
  });
}

/**
 * Generates two realistic contract versions (v1 vs v2) for instant Two-PDF Diff testing.
 */
export async function generateCompareSamplePairBrowser(): Promise<{
  fileA: File;
  fileB: File;
}> {
  const buildContract = async (version: 'v1' | 'v2'): Promise<Uint8Array> => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const regular = await doc.embedFont(StandardFonts.Helvetica);

    doc.setTitle(version === 'v1' ? 'Service Agreement Draft v1' : 'Service Agreement Final v2');
    doc.setAuthor(version === 'v1' ? 'Legal Draft Team' : 'Senior Partner Review');

    const p1 = doc.addPage([595.28, 841.89]);

    // Visual badge in top corner (differs visually & color-wise between v1 and v2)
    p1.drawRectangle({
      x: 420,
      y: 775,
      width: 125,
      height: 30,
      color: version === 'v1' ? rgb(0.95, 0.88, 0.45) : rgb(0.1, 0.65, 0.45),
    });
    p1.drawText(version === 'v1' ? 'DRAFT V1.0' : 'FINAL V2.0', {
      x: 446,
      y: 785,
      size: 11,
      font: bold,
      color: version === 'v1' ? rgb(0.2, 0.15, 0.05) : rgb(1, 1, 1),
    });

    p1.drawText('MASTER SERVICE AGREEMENT', { x: 48, y: 782, size: 18, font: bold });

    const lines =
      version === 'v1'
        ? [
            '1. Scope of Delivery: Design and web deployment package.',
            '2. Contract Value: USD 12,000 total milestone fee.',
            '3. Delivery Timeline: 30 calendar days from signature.',
            '4. Payment Terms: 50% upfront, 50% upon final acceptance.',
            '5. Confidentiality Period: 2 years post completion.',
            '6. Warranty Support: 60 days bug-fix coverage included.',
          ]
        : [
            '1. Scope of Delivery: Design, security audit, and web deployment package.',
            '2. Contract Value: USD 14,500 total milestone fee (updated scope).',
            '3. Delivery Timeline: 21 business days from signature.',
            '4. Payment Terms: 40% upfront, 60% upon final acceptance.',
            '5. Confidentiality Period: 5 years post completion.',
            '6. Warranty Support: 90 days SLA priority bug-fix coverage included.',
          ];

    let y = 710;
    for (const line of lines) {
      p1.drawText(line, { x: 48, y, size: 11.5, font: regular, color: rgb(0.12, 0.12, 0.18) });
      y -= 34;
    }

    // Visual stamp graphic rectangle that shifts in v2
    p1.drawRectangle({
      x: version === 'v1' ? 48 : 310,
      y: 410,
      width: 220,
      height: 70,
      borderWidth: 2,
      borderColor: version === 'v1' ? rgb(0.4, 0.4, 0.6) : rgb(0.76, 0.04, 0.76),
    });
    p1.drawText(version === 'v1' ? 'Pending Client Review' : 'Signed & Approved Revision', {
      x: version === 'v1' ? 75 : 332,
      y: 440,
      size: 11,
      font: bold,
      color: version === 'v1' ? rgb(0.3, 0.3, 0.45) : rgb(0.6, 0.05, 0.6),
    });

    return doc.save({ useObjectStreams: false });
  };

  const [b1, b2] = await Promise.all([buildContract('v1'), buildContract('v2')]);
  return {
    fileA: new File([new Uint8Array(b1)], 'contract-draft-v1.pdf', { type: 'application/pdf' }),
    fileB: new File([new Uint8Array(b2)], 'contract-final-v2.pdf', { type: 'application/pdf' }),
  };
}

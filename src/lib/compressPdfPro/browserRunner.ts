import { buildPdfFromImages, type ImageToPdfInputItem } from '../pdfImagesEngine.ts';
import { renderPdfPagesToImages } from '../pdfToImagesBrowser.ts';
import { inspectPdfDocument } from '../pdfPagesEngine.ts';
import { optimizeAndOrganizePdf, type PdfOptimizeOptions } from '../pdfOptimizeEngine.ts';
import { renderUnicodeTextStampToPng } from '../pdfOptimizeBrowser.ts';
import { compressPdfContentAware, type ImageReencoderFn } from './pdfObjectCompressor.ts';
import {
  buildBatchCsvReport,
  buildTargetSearchSchedule,
  resolveTargetBytes,
  runIterativeTargetSearch,
} from './targetSearch.ts';
import {
  HARD_CAP_TARGET_PASSES,
  MAX_BATCH_PDFS,
  type BatchCsvRow,
  type CompressPdfProConfig,
  type CompressPdfProReport,
  type ImageReencodeRequest,
  type ImageReencodeResult,
  type PdfImageWorkerInMessage,
  type PdfImageWorkerOutMessage,
} from './types.ts';

class PdfImageWorkerPool {
  private worker: Worker | null = null;
  private reqId = 0;
  private pending = new Map<
    number,
    { resolve: (res: ImageReencodeResult) => void; reject: (err: Error) => void }
  >();

  constructor() {
    if (typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./imageWorker.ts', import.meta.url), { type: 'module' });
        this.worker.addEventListener('message', (event: MessageEvent<PdfImageWorkerOutMessage>) => {
          const msg = event.data;
          const entry = this.pending.get(msg.requestId);
          if (!entry) return;
          this.pending.delete(msg.requestId);
          if (msg.type === 'result') {
            entry.resolve(msg.result);
          } else {
            entry.reject(new Error(msg.message));
          }
        });
        this.worker.addEventListener('error', (err) => {
          for (const entry of this.pending.values()) {
            entry.reject(new Error(err.message || 'Worker error'));
          }
          this.pending.clear();
        });
      } catch {
        this.worker = null;
      }
    }
  }

  public reencode: ImageReencoderFn = async (req: ImageReencodeRequest) => {
    if (this.worker) {
      try {
        const id = ++this.reqId;
        return await new Promise<ImageReencodeResult>((resolve, reject) => {
          this.pending.set(id, { resolve, reject });
          const msg: PdfImageWorkerInMessage = {
            type: 'reencode',
            requestId: id,
            payload: req,
          };
          this.worker!.postMessage(msg, [req.bytes]);
        });
      } catch {
        // Fallback to main-thread canvas below
        return null;
      }
    }
    return mainThreadReencodeFallback(req);
  };

  public dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}

async function mainThreadReencodeFallback(
  req: ImageReencodeRequest
): Promise<ImageReencodeResult | null> {
  if (typeof document === 'undefined') return null;
  const targetW = Math.max(8, Math.round(req.targetWidth));
  const targetH = Math.max(8, Math.round(req.targetHeight));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);

  let bmp: ImageBitmap | null = null;
  try {
    if (req.sourceKind === 'encoded') {
      const blob = new Blob([req.bytes], { type: req.mimeType || 'image/jpeg' });
      bmp = await createImageBitmap(blob);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, targetW, targetH);
    } else {
      const src = document.createElement('canvas');
      src.width = req.origWidth;
      src.height = req.origHeight;
      const sctx = src.getContext('2d');
      if (!sctx) return null;
      const imgData = new ImageData(new Uint8ClampedArray(req.bytes), req.origWidth, req.origHeight);
      sctx.putImageData(imgData, 0, 0);
      ctx.drawImage(src, 0, 0, targetW, targetH);
    }

    if (req.colorMode !== 'color') {
      const scaled = ctx.getImageData(0, 0, targetW, targetH);
      const data = scaled.data;
      const thresh = Math.max(40, Math.min(240, req.monoThreshold));
      for (let i = 0; i < data.length; i += 4) {
        const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        const val = req.colorMode === 'grayscale' ? Math.round(lum) : lum >= thresh ? 255 : 0;
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
        data[i + 3] = 255;
      }
      ctx.putImageData(scaled, 0, 0);
    }

    const q = Math.max(0.2, Math.min(0.95, req.quality));
    const jpgBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (!jpgBlob) return null;
    const buf = await jpgBlob.arrayBuffer();
    return { bytes: buf, width: targetW, height: targetH, mimeType: 'image/jpeg' };
  } finally {
    bmp?.close();
  }
}

export async function runCompressPdfPro(options: {
  sourceBytes: Uint8Array;
  baseName: string;
  config: CompressPdfProConfig;
  optimizeOptions: PdfOptimizeOptions;
  onPhase?: (messageAr: string, messageEn: string) => void;
}): Promise<{ bytes: Uint8Array; report: CompressPdfProReport }> {
  const { sourceBytes, baseName, config, optimizeOptions, onPhase } = options;
  const origSize = sourceBytes.byteLength;

  onPhase?.(
    'جارٍ تنظيف البنية والصفحات الفارغة وإعداد فحص الكائنات...',
    'Cleaning structure, blank pages, and preparing object tree scan...'
  );

  const structuralResult = await optimizeAndOrganizePdf(sourceBytes, {
    ...optimizeOptions,
    renderUnicodeStamp: renderUnicodeTextStampToPng,
  });

  const pool = new PdfImageWorkerPool();
  const targetBytes = resolveTargetBytes(config);

  try {
    const executeSinglePass = async (
      passConfig: CompressPdfProConfig
    ): Promise<{ bytes: Uint8Array; report: CompressPdfProReport }> => {
      if (passConfig.flattenToImages) {
        const inspected = await inspectPdfDocument(
          structuralResult.bytes,
          baseName,
          `flat-${Date.now()}`
        );
        const pageIndices = inspected.pages.map((_, idx) => idx);
        const exportDpi: 72 | 150 | 300 =
          passConfig.targetDpi <= 110 ? 72 : passConfig.targetDpi <= 220 ? 150 : 300;
        const rendered = await renderPdfPagesToImages({
          pdfBytes: structuralResult.bytes,
          baseName,
          pageIndices,
          format: 'jpeg',
          dpi: exportDpi,
          jpegQuality: passConfig.jpegQuality,
        });

        try {
          const inputs: ImageToPdfInputItem[] = rendered.map((pg, idx) => ({
            id: `flat-${idx}`,
            fileName: pg.fileName,
            mimeType: 'image/jpeg',
            bytes: pg.bytes,
            widthPx: pg.widthPx,
            heightPx: pg.heightPx,
          }));
          const flattenedBytes = await buildPdfFromImages(inputs, {
            pageSize: 'fit-image',
            orientation: 'auto',
            margin: 'none',
            fitMode: 'contain',
          });
          const savedBytes = origSize - flattenedBytes.byteLength;
          const savedPercent = origSize > 0 ? Math.round((savedBytes / origSize) * 1000) / 10 : 0;

          return {
            bytes: flattenedBytes,
            report: {
              ...structuralResult.report,
              outputBytes: flattenedBytes.byteLength,
              savedBytes,
              savedPercent,
              engineMode: 'flatten-raster',
              textPreserved: false,
              usedFlatten: true,
              metadataStripped: passConfig.stripMetadata,
              thumbnailsStripped: 0,
              dedupedImagesCount: 0,
              dedupedFontsCount: 0,
              imagesInspected: rendered.length,
              imagesCompressed: rendered.length,
              imagesSkippedLarger: 0,
              imagesSkippedUnsupported: 0,
              imageStats: [],
              pageStats: rendered.map((pg, idx) => ({
                pageNumber: idx + 1,
                imageCount: 1,
                imageBytesBefore: Math.round(origSize / Math.max(1, rendered.length)),
                imageBytesAfter: pg.bytes.byteLength,
                savedBytes: Math.round(origSize / Math.max(1, rendered.length)) - pg.bytes.byteLength,
                savedPercent: 0,
                hasSelectableText: false,
              })),
              targetBytes,
              targetMet: targetBytes !== null ? flattenedBytes.byteLength <= targetBytes : null,
              attempts: [],
              usedQpdfWasm: false,
            },
          };
        } finally {
          for (const pg of rendered) {
            URL.revokeObjectURL(pg.previewUrl);
          }
        }
      }

      // Default safe mode: content-aware object-tree compression keeping text selectable!
      const pro = await compressPdfContentAware(structuralResult.bytes, passConfig, pool.reencode);
      const usePro = pro.bytes.byteLength <= structuralResult.bytes.byteLength;
      const chosenBytes = usePro ? pro.bytes : structuralResult.bytes;
      const savedBytes = origSize - chosenBytes.byteLength;
      const savedPercent = origSize > 0 ? Math.round((savedBytes / origSize) * 1000) / 10 : 0;

      return {
        bytes: chosenBytes,
        report: {
          ...structuralResult.report,
          outputBytes: chosenBytes.byteLength,
          savedBytes,
          savedPercent,
          engineMode: usePro ? 'content-aware' : 'structural',
          textPreserved: true,
          usedFlatten: false,
          metadataStripped: pro.metadataStripped,
          thumbnailsStripped: pro.thumbnailsStripped,
          dedupedImagesCount: pro.dedupedImagesCount,
          dedupedFontsCount: pro.dedupedFontsCount,
          imagesInspected: pro.imagesInspected,
          imagesCompressed: pro.imagesCompressed,
          imagesSkippedLarger: pro.imagesSkippedLarger,
          imagesSkippedUnsupported: pro.imagesSkippedUnsupported,
          imageStats: pro.imageStats,
          pageStats: pro.pageStats,
          targetBytes,
          targetMet: targetBytes !== null ? chosenBytes.byteLength <= targetBytes : null,
          attempts: [],
          usedQpdfWasm: false,
        },
      };
    };

    if (targetBytes !== null) {
      const schedule = buildTargetSearchSchedule(
        config,
        Math.min(HARD_CAP_TARGET_PASSES, config.maxPasses)
      );
      const search = await runIterativeTargetSearch({
        targetBytes,
        schedule,
        executePass: async (candidate, passNumber) => {
          onPhase?.(
            `المحاولة ${passNumber}/${schedule.length}: دقة ${candidate.dpi} DPI · جودة ${Math.round(candidate.quality * 100)}%`,
            `Pass ${passNumber}/${schedule.length}: ${candidate.dpi} DPI · ${Math.round(candidate.quality * 100)}% quality`
          );
          return executeSinglePass({
            ...config,
            targetDpi: candidate.dpi,
            jpegQuality: candidate.quality,
            colorMode: candidate.colorMode,
          });
        },
      });

      return {
        bytes: search.best.bytes,
        report: {
          ...search.best.report,
          targetBytes,
          targetMet: search.targetMet,
          attempts: search.attempts,
        },
      };
    }

    onPhase?.(
      'جارٍ فحص وإعادة ضغط الصور داخل شجرة كائنات PDF مع الحفاظ على النصوص...',
      'Scanning & re-encoding embedded images inside PDF object tree while preserving text...'
    );
    return await executeSinglePass(config);
  } finally {
    pool.dispose();
  }
}

export async function buildBatchZipAndCsv(params: {
  items: Array<{
    fileName: string;
    originalBytes: number;
    outputBytes?: Uint8Array;
    report?: CompressPdfProReport;
    error?: string;
  }>;
}): Promise<{ zipBlob: Blob; csvContent: string }> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const usedNames = new Set<string>();
  const rows: BatchCsvRow[] = [];

  for (const item of params.items.slice(0, MAX_BATCH_PDFS)) {
    if (item.outputBytes && item.report) {
      const cleanBase = item.fileName.replace(/[/\\:*?"<>|]/g, '-');
      const safeName = cleanBase.toLowerCase().endsWith('.pdf') ? cleanBase : `${cleanBase}.pdf`;
      let finalName = safeName;
      let counter = 2;
      while (usedNames.has(finalName)) {
        finalName = safeName.replace(/\.pdf$/i, `-${counter}.pdf`);
        counter += 1;
      }
      usedNames.add(finalName);
      zip.file(finalName, item.outputBytes);
      rows.push({
        fileName: finalName,
        originalBytes: item.originalBytes,
        outputBytes: item.report.outputBytes,
        savedBytes: item.report.savedBytes,
        savedPercent: item.report.savedPercent,
        pagesBefore: item.report.originalPageCount,
        pagesAfter: item.report.outputPageCount,
        imagesCompressed: item.report.imagesCompressed,
        textPreserved: item.report.textPreserved,
        targetMet: item.report.targetMet,
        status: 'ok',
      });
    } else {
      rows.push({
        fileName: item.fileName,
        originalBytes: item.originalBytes,
        outputBytes: 0,
        savedBytes: 0,
        savedPercent: 0,
        pagesBefore: 0,
        pagesAfter: 0,
        imagesCompressed: 0,
        textPreserved: false,
        targetMet: null,
        status: 'error',
        errorMessage: item.error ?? 'Failed',
      });
    }
  }

  const csvContent = buildBatchCsvReport(rows);
  zip.file('savings-report.csv', csvContent);
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return { zipBlob, csvContent };
}

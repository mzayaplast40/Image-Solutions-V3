import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker, PSM } from 'tesseract.js';
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';
import { renderPdfPageForEditor } from './pdfEditorBrowser.ts';
import {
  inspectPdfTextAndTokensBrowser,
  recoverPdfPagesViaOcrBrowser,
} from './pdfExtractBrowser.ts';
import {
  containsArabicText,
  detectGarbledPdfEncoding,
  extractRawJpegXObjectsFromPdf,
  repairCorruptPdfTokenText,
  type PdfDetectedTable,
  type PdfExtractedPageText,
} from './pdfExtractEngine.ts';
import { detectParagraphDirection } from './multilingualTextEngine.ts';
import { renderUnicodeTextStampToPng } from './pdfOptimizeBrowser.ts';
import {
  buildDocxFromExtractedPages,
  buildHtmlFromExtractedPages,
  buildPdfToOfficeWarnings,
  buildPptxFromPdfPages,
  buildXlsxFromTables,
  detectTablesFromTokens,
  parseDocxToStructuredHtml,
  serializeTableToCsv,
  type OfficeConversionWarning,
  type OfficePairId,
  type ParsedPptxSlide,
  type ParsedSpreadsheetSheet,
  type PptxReconstructionMode,
} from './pdfOfficeEngine.ts';
import {
  applyPdfAMetadataToPdf,
  buildExtractedPagesSummary,
  buildLayoutAwareDocx,
  buildMarkdownFromLayout,
  buildPagePreviewHtml,
  buildPlainTextFromLayout,
  cleanPdfTokenText,
  containsUrduChars,
  extractDocxMetaForPdf,
  reconstructPdfLayout,
  type DocxToPdfProOptions,
  type PageConversionQualityStats,
  type PdfExtractedImageAsset,
  type PdfRichTextToken,
  type PdfRulingSegment,
  type ReconstructedDocument,
  type WordPdfConversionReport,
  type WordPdfFidelityMode,
  type WordPdfOcrLangOption,
} from './wordPdfProEngine.ts';
import type { WordPdfWorkerBuildRequest, WordPdfWorkerResponse } from '../workers/wordPdfWorker.ts';

let wordPdfWorkerConfigured = false;
function ensureWordPdfPdfJsWorker(): void {
  if (!wordPdfWorkerConfigured && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    wordPdfWorkerConfigured = true;
  }
}

export interface RenderedPdfOutputBundle {
  pdfBytes: Uint8Array;
  pageCount: number;
  previewPageDataUrls: string[];
}

export interface PdfToOfficeConversionResult {
  targetFormat: OfficePairId;
  outputBytes: Uint8Array;
  outputFileName: string;
  outputMimeType: string;
  pageCount: number;
  isLikelyScanned: boolean;
  hasGarbledEncoding: boolean;
  usedOcr: boolean;
  warnings: OfficeConversionWarning[];
  extractedPages: PdfExtractedPageText[];
  detectedTables: PdfDetectedTable[];
  previewHtmlText?: string;
}

const CANVAS_FONT_FAMILY = '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif';

async function canvasToPngUint8(canvas: HTMLCanvasElement): Promise<{ bytes: Uint8Array; dataUrl: string }> {
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('تعذر توليد صفحة PNG للتحويل.');
  }
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    dataUrl,
  };
}

async function loadImageFromSrc(src: string): Promise<HTMLImageElement | null> {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextToLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(w).width > maxWidth) {
        // Hard-break oversized token
        let slice = '';
        for (const ch of w) {
          if (ctx.measureText(slice + ch).width > maxWidth && slice) {
            lines.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        current = slice;
      } else {
        current = w;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function assembleCanvasesIntoPdf(
  canvases: HTMLCanvasElement[],
  pageWidthPt: number,
  pageHeightPt: number
): Promise<RenderedPdfOutputBundle> {
  const doc = await PDFDocument.create();
  const previewPageDataUrls: string[] = [];

  for (let i = 0; i < canvases.length; i++) {
    const canvas = canvases[i];
    const { bytes, dataUrl } = await canvasToPngUint8(canvas);
    previewPageDataUrls.push(dataUrl);
    const png = await doc.embedPng(bytes);
    const page = doc.addPage([pageWidthPt, pageHeightPt]);
    page.drawImage(png, { x: 0, y: 0, width: pageWidthPt, height: pageHeightPt });
  }

  const pdfBytes = await doc.save({ useObjectStreams: false });
  return {
    pdfBytes,
    pageCount: canvases.length,
    previewPageDataUrls,
  };
}

export interface HtmlToPdfRenderOptions {
  isRtl: boolean;
  documentTitle?: string;
  pageSize?: 'A4' | 'Letter';
  margins?: 'normal' | 'narrow' | 'wide';
  includeHeader?: boolean;
  headerText?: string;
  includeFooter?: boolean;
  footerText?: string;
  includePageNumbers?: boolean;
  pdfAMetadata?: boolean;
}

/**
 * Renders sanitized HTML (from Word `.docx` or user HTML) into crisp paginated A4/Letter PDF pages
 * with authentic Arabic RTL text shaping, headings, bullet lists, tables, inline images,
 * running headers/footers, and optional PDF/A-style XMP metadata.
 */
export async function renderHtmlToPaginatedPdfBrowser(
  sanitizedHtml: string,
  options: HtmlToPdfRenderOptions
): Promise<RenderedPdfOutputBundle> {
  const scale = 2;
  const isLetter = options.pageSize === 'Letter';
  const pageWPt = isLetter ? 612 : 595.28;
  const pageHPt = isLetter ? 792 : 841.89;
  const W = Math.round(pageWPt * scale);
  const H = Math.round(pageHPt * scale);
  const marginPt =
    options.margins === 'narrow' ? 32 : options.margins === 'wide' ? 76 : 52;
  const marginX = marginPt * scale;
  const marginTop = (marginPt + (options.includeHeader ? 16 : 0)) * scale;
  const marginBottom = (marginPt + (options.includeFooter || options.includePageNumbers !== false ? 18 : 0)) * scale;
  const contentW = W - marginX * 2;

  const parsed = new DOMParser().parseFromString(sanitizedHtml, 'text/html');
  const canvases: HTMLCanvasElement[] = [];

  const createPageCanvas = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    canvases.push(c);
    return { c, ctx };
  };

  let current = createPageCanvas();
  let cursorY = marginTop;

  const ensureSpace = (neededH: number) => {
    if (cursorY + neededH > H - marginBottom) {
      current = createPageCanvas();
      cursorY = marginTop;
    }
  };

  type BlockTask =
    | { kind: 'text'; text: string; fontSizePt: number; bold: boolean; color: string; spaceBefore: number; spaceAfter: number; indentPx: number; isRtl: boolean }
    | { kind: 'table'; rows: string[][] }
    | { kind: 'image'; src: string };

  const tasks: BlockTask[] = [];

  const extractTableRows = (tbl: Element): string[][] => {
    const rows: string[][] = [];
    tbl.querySelectorAll('tr').forEach((tr) => {
      const cells: string[] = [];
      tr.querySelectorAll('th, td').forEach((cell) => {
        cells.push((cell.textContent ?? '').replace(/\s+/g, ' ').trim());
      });
      if (cells.length > 0) rows.push(cells);
    });
    return rows;
  };

  const walkElement = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'table') {
      const rows = extractTableRows(el);
      if (rows.length > 0) tasks.push({ kind: 'table', rows });
      return;
    }
    if (tag === 'img') {
      const src = el.getAttribute('src') || '';
      if (src.startsWith('data:image/')) {
        tasks.push({ kind: 'image', src });
      }
      return;
    }
    if (/^h[1-6]$/.test(tag)) {
      const lvl = Number(tag[1]);
      const sizeMap: Record<number, number> = { 1: 20, 2: 16, 3: 14, 4: 12.5, 5: 11.5, 6: 11 };
      const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (txt) {
        tasks.push({
          kind: 'text',
          text: txt,
          fontSizePt: sizeMap[lvl] ?? 13,
          bold: true,
          color: '#1E1B4B',
          spaceBefore: lvl === 1 ? 8 * scale : 6 * scale,
          spaceAfter: 6 * scale,
          indentPx: 0,
          isRtl: detectParagraphDirection(txt, options.isRtl),
        });
      }
      return;
    }
    if (tag === 'li') {
      const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (txt) {
        tasks.push({
          kind: 'text',
          text: `• ${txt}`,
          fontSizePt: 11.5,
          bold: false,
          color: '#0F172A',
          spaceBefore: 2 * scale,
          spaceAfter: 3 * scale,
          indentPx: 14 * scale,
          isRtl: detectParagraphDirection(txt, options.isRtl),
        });
      }
      return;
    }
    if (tag === 'p' || tag === 'blockquote' || tag === 'pre') {
      // Check nested images inside paragraph
      el.querySelectorAll('img').forEach((imgEl) => {
        const src = imgEl.getAttribute('src') || '';
        if (src.startsWith('data:image/')) tasks.push({ kind: 'image', src });
      });
      const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (txt) {
        tasks.push({
          kind: 'text',
          text: txt,
          fontSizePt: tag === 'pre' ? 10 : 11.5,
          bold: false,
          color: tag === 'blockquote' ? '#334155' : '#0F172A',
          spaceBefore: 2 * scale,
          spaceAfter: 5 * scale,
          indentPx: tag === 'blockquote' ? 12 * scale : 0,
          isRtl: tag === 'pre' ? false : detectParagraphDirection(txt, options.isRtl),
        });
      }
      return;
    }
    for (const child of Array.from(el.children)) {
      walkElement(child);
    }
  };

  if (parsed.body) {
    for (const child of Array.from(parsed.body.children)) {
      walkElement(child);
    }
    if (tasks.length === 0 && parsed.body.textContent?.trim()) {
      for (const ln of parsed.body.textContent.split('\n').map((s) => s.trim()).filter(Boolean)) {
        tasks.push({
          kind: 'text',
          text: ln,
          fontSizePt: 11.5,
          bold: false,
          color: '#0F172A',
          spaceBefore: 2 * scale,
          spaceAfter: 4 * scale,
          indentPx: 0,
          isRtl: detectParagraphDirection(ln, options.isRtl),
        });
      }
    }
  }

  for (const task of tasks) {
    if (task.kind === 'text') {
      cursorY += task.spaceBefore;
      const fontPx = task.fontSizePt * scale;
      const lineHeight = fontPx * 1.48;
      current.ctx.font = `${task.bold ? '700' : '400'} ${fontPx}px ${CANVAS_FONT_FAMILY}`;
      const lines = wrapTextToLines(current.ctx, task.text, contentW - task.indentPx);
      for (const line of lines) {
        ensureSpace(lineHeight + 4);
        const ctx = current.ctx;
        ctx.font = `${task.bold ? '700' : '400'} ${fontPx}px ${CANVAS_FONT_FAMILY}`;
        ctx.fillStyle = task.color;
        ctx.textBaseline = 'top';
        ctx.direction = task.isRtl ? 'rtl' : 'ltr';
        ctx.textAlign = task.isRtl ? 'right' : 'left';
        const drawX = task.isRtl ? W - marginX - task.indentPx : marginX + task.indentPx;
        ctx.fillText(line, drawX, cursorY);
        cursorY += lineHeight;
      }
      cursorY += task.spaceAfter;
    } else if (task.kind === 'image') {
      const img = await loadImageFromSrc(task.src);
      if (img && img.width > 0 && img.height > 0) {
        const ratio = Math.min(1, contentW / (img.width * 1.2));
        const drawW = Math.min(contentW, img.width * ratio);
        const drawH = (drawW * img.height) / img.width;
        const cappedH = Math.min(drawH, H - marginTop - marginBottom - 20);
        const cappedW = (cappedH * img.width) / img.height;
        ensureSpace(cappedH + 16);
        const imgX = (W - cappedW) / 2;
        current.ctx.drawImage(img, imgX, cursorY, cappedW, cappedH);
        cursorY += cappedH + 12 * scale;
      }
    } else if (task.kind === 'table') {
      const colCount = task.rows.reduce((mx, r) => Math.max(mx, r.length), 1);
      const colW = contentW / colCount;
      const cellPad = 6 * scale;
      const fontPx = 10 * scale;
      const lineH = fontPx * 1.38;

      for (let rIdx = 0; rIdx < task.rows.length; rIdx++) {
        const row = task.rows[rIdx];
        const orderedRow = options.isRtl ? [...row].reverse() : row;
        current.ctx.font = `${rIdx === 0 ? '700' : '400'} ${fontPx}px ${CANVAS_FONT_FAMILY}`;
        const cellLines = orderedRow.map((val) =>
          wrapTextToLines(current.ctx, val || '', colW - cellPad * 2)
        );
        const maxLines = Math.max(1, ...cellLines.map((cl) => cl.length));
        const rowH = maxLines * lineH + cellPad * 2;
        ensureSpace(rowH + 4);

        const ctx = current.ctx;
        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          const cx = marginX + cIdx * colW;
          ctx.fillStyle = rIdx === 0 ? '#EDE9FE' : rIdx % 2 === 1 ? '#FFFFFF' : '#F8FAFC';
          ctx.fillRect(cx, cursorY, colW, rowH);
          ctx.strokeStyle = '#CBD5E1';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx, cursorY, colW, rowH);

          const valLines = cellLines[cIdx] ?? [];
          const cellIsRtl = detectParagraphDirection(valLines.join(' '), options.isRtl);
          ctx.font = `${rIdx === 0 ? '700' : '400'} ${fontPx}px ${CANVAS_FONT_FAMILY}`;
          ctx.fillStyle = rIdx === 0 ? '#312E81' : '#0F172A';
          ctx.textBaseline = 'top';
          ctx.direction = cellIsRtl ? 'rtl' : 'ltr';
          ctx.textAlign = cellIsRtl ? 'right' : 'left';
          const textX = cellIsRtl ? cx + colW - cellPad : cx + cellPad;
          valLines.forEach((ln, lIdx) => {
            ctx.fillText(ln, textX, cursorY + cellPad + lIdx * lineH);
          });
        }
        cursorY += rowH;
      }
      cursorY += 10 * scale;
    }
  }

  // Running headers, footers, and page numbers
  const showNumbers = options.includePageNumbers !== false;
  const headerStr = options.includeHeader ? (options.headerText ?? options.documentTitle ?? '').trim() : '';
  const footerStr = options.includeFooter ? (options.footerText ?? '').trim() : '';

  canvases.forEach((c, idx) => {
    const ctx = c.getContext('2d')!;
    if (headerStr) {
      const hRtl = detectParagraphDirection(headerStr, options.isRtl);
      ctx.font = `400 ${8.5 * scale}px ${CANVAS_FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.textBaseline = 'top';
      ctx.direction = hRtl ? 'rtl' : 'ltr';
      ctx.textAlign = hRtl ? 'right' : 'left';
      ctx.fillText(headerStr, hRtl ? W - marginX : marginX, Math.max(14 * scale, (marginPt - 20) * scale));
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(marginX, marginTop - 8 * scale);
      ctx.lineTo(W - marginX, marginTop - 8 * scale);
      ctx.stroke();
    }

    if (footerStr || showNumbers) {
      ctx.font = `400 ${8.5 * scale}px ${CANVAS_FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.textBaseline = 'top';
      if (footerStr && showNumbers) {
        const fRtl = detectParagraphDirection(footerStr, options.isRtl);
        ctx.direction = fRtl ? 'rtl' : 'ltr';
        ctx.textAlign = fRtl ? 'right' : 'left';
        ctx.fillText(footerStr, fRtl ? W - marginX : marginX, H - 24 * scale);
        ctx.direction = 'ltr';
        ctx.textAlign = fRtl ? 'left' : 'right';
        ctx.fillText(`${idx + 1} / ${canvases.length}`, fRtl ? marginX : W - marginX, H - 24 * scale);
      } else if (footerStr) {
        const fRtl = detectParagraphDirection(footerStr, options.isRtl);
        ctx.direction = fRtl ? 'rtl' : 'ltr';
        ctx.textAlign = 'center';
        ctx.fillText(footerStr, W / 2, H - 24 * scale);
      } else if (showNumbers) {
        ctx.direction = 'ltr';
        ctx.textAlign = 'center';
        ctx.fillText(`${idx + 1} / ${canvases.length}`, W / 2, H - 24 * scale);
      }
    }
  });

  const assembled = await assembleCanvasesIntoPdf(canvases, pageWPt, pageHPt);
  canvases.forEach((c) => {
    c.width = 0;
    c.height = 0;
  });

  if (options.pdfAMetadata) {
    const taggedBytes = await applyPdfAMetadataToPdf(
      assembled.pdfBytes,
      options.documentTitle || 'Converted Document'
    );
    return {
      ...assembled,
      pdfBytes: taggedBytes,
    };
  }
  return assembled;
}

/**
 * Renders XLSX/CSV spreadsheets cleanly into paginated Landscape/Portrait A4 PDF pages
 * preserving RTL column order, wrapped Arabic text, repeated headers, and sheet titles.
 */
export async function renderSheetsToPaginatedPdfBrowser(
  sheets: ParsedSpreadsheetSheet[],
  options: { orientation: 'landscape' | 'portrait' }
): Promise<RenderedPdfOutputBundle> {
  const nonEmptySheets = sheets.filter((s) => s.rows.length > 0);
  if (nonEmptySheets.length === 0) {
    throw new Error('الجدول فارغ ولا يحتوي صفوفًا للتحويل إلى PDF.');
  }

  const scale = 2;
  const pageWPt = options.orientation === 'landscape' ? 841.89 : 595.28;
  const pageHPt = options.orientation === 'landscape' ? 595.28 : 841.89;
  const W = Math.round(pageWPt * scale);
  const H = Math.round(pageHPt * scale);
  const marginX = 36 * scale;
  const marginTop = 44 * scale;
  const marginBottom = 38 * scale;
  const contentW = W - marginX * 2;

  const canvases: HTMLCanvasElement[] = [];

  for (const sheet of nonEmptySheets) {
    const colCount = Math.max(1, sheet.colCount);
    const colW = contentW / colCount;
    const fontPx = Math.max(7.5, Math.min(10, 10 - Math.max(0, colCount - 5) * 0.45)) * scale;
    const lineH = fontPx * 1.35;
    const cellPad = 5 * scale;
    const headerRow = sheet.rows[0] ?? [];

    const startNewSheetPage = (includeColHeader: boolean) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);
      canvases.push(c);

      let y = marginTop;
      ctx.font = `700 ${12 * scale}px ${CANVAS_FONT_FAMILY}`;
      ctx.fillStyle = '#4C1D95';
      ctx.textBaseline = 'top';
      ctx.direction = sheet.isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = sheet.isRtl ? 'right' : 'left';
      ctx.fillText(sheet.name, sheet.isRtl ? W - marginX : marginX, y);
      y += 22 * scale;

      if (includeColHeader && headerRow.length > 0) {
        y = drawSheetRow(ctx, headerRow, y, true);
      }
      return { c, ctx, y };
    };

    const drawSheetRow = (
      ctx: CanvasRenderingContext2D,
      row: string[],
      y: number,
      isHeader: boolean
    ): number => {
      const ordered = sheet.isRtl ? [...row].reverse() : row;
      ctx.font = `${isHeader ? '700' : '400'} ${fontPx}px ${CANVAS_FONT_FAMILY}`;
      const wrapped = ordered.map((val) => wrapTextToLines(ctx, val || '', colW - cellPad * 2));
      const maxLines = Math.max(1, ...wrapped.map((w) => w.length));
      const rowH = maxLines * lineH + cellPad * 2;

      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const cx = marginX + cIdx * colW;
        ctx.fillStyle = isHeader ? '#1E1B4B' : '#FFFFFF';
        ctx.fillRect(cx, y, colW, rowH);
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cx, y, colW, rowH);

        const lines = wrapped[cIdx] ?? [];
        const cellRtl = detectParagraphDirection(lines.join(' '), sheet.isRtl);
        ctx.font = `${isHeader ? '700' : '400'} ${fontPx}px ${CANVAS_FONT_FAMILY}`;
        ctx.fillStyle = isHeader ? '#FFFFFF' : '#0F172A';
        ctx.textBaseline = 'top';
        ctx.direction = cellRtl ? 'rtl' : 'ltr';
        ctx.textAlign = cellRtl ? 'right' : 'left';
        const tx = cellRtl ? cx + colW - cellPad : cx + cellPad;
        lines.forEach((ln, li) => ctx.fillText(ln, tx, y + cellPad + li * lineH));
      }
      return y + rowH;
    };

    let pageState = startNewSheetPage(false);
    for (let rIdx = 0; rIdx < sheet.rows.length; rIdx++) {
      const row = sheet.rows[rIdx];
      const isHeader = rIdx === 0;
      const ordered = sheet.isRtl ? [...row].reverse() : row;
      pageState.ctx.font = `${isHeader ? '700' : '400'} ${fontPx}px ${CANVAS_FONT_FAMILY}`;
      const estLines = Math.max(
        1,
        ...ordered.map((v) => wrapTextToLines(pageState.ctx, v || '', colW - cellPad * 2).length)
      );
      const estH = estLines * lineH + cellPad * 2;
      if (pageState.y + estH > H - marginBottom) {
        pageState = startNewSheetPage(true);
      }
      pageState.y = drawSheetRow(pageState.ctx, row, pageState.y, isHeader);
    }
  }

  canvases.forEach((c, idx) => {
    const ctx = c.getContext('2d')!;
    ctx.font = `400 ${9 * scale}px ${CANVAS_FONT_FAMILY}`;
    ctx.fillStyle = '#64748B';
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillText(`${idx + 1} / ${canvases.length}`, W / 2, H - 20 * scale);
  });

  return assembleCanvasesIntoPdf(canvases, pageWPt, pageHPt);
}

/**
 * Renders parsed PowerPoint `.pptx` slides into 16:9 widescreen PDF pages
 * preserving slide titles, RTL/LTR bullet text, and embedded slide visuals.
 */
export async function renderPptxSlidesToPdfBrowser(
  slides: ParsedPptxSlide[]
): Promise<RenderedPdfOutputBundle> {
  const scale = 2;
  const pageWPt = 960;
  const pageHPt = 540;
  const W = pageWPt * scale; // 1920
  const H = pageHPt * scale; // 1080
  const canvases: HTMLCanvasElement[] = [];

  for (const slide of slides) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Top accent strip
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, '#7C3AED');
    grad.addColorStop(1, '#C209C1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 16);

    const padX = 96;
    const hasEmbeddedImg = slide.embeddedImages.length > 0;
    const textColW = hasEmbeddedImg ? W * 0.54 : W - padX * 2;

    // Slide Title
    ctx.font = `700 ${28 * scale}px ${CANVAS_FONT_FAMILY}`;
    ctx.fillStyle = '#1E1B4B';
    ctx.textBaseline = 'top';
    ctx.direction = slide.isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = slide.isRtl ? 'right' : 'left';
    const titleX = slide.isRtl ? W - padX : padX;

    let y = 78;
    const titleLines = wrapTextToLines(ctx, slide.title, textColW);
    for (const tl of titleLines.slice(0, 2)) {
      ctx.fillText(tl, titleX, y);
      y += 28 * scale * 1.35;
    }

    // Subtle divider under title
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(padX, y + 8, W - padX * 2, 3);
    y += 38;

    // Body paragraphs
    const bodyFontPx = 17 * scale;
    const bodyLineH = bodyFontPx * 1.48;
    ctx.font = `400 ${bodyFontPx}px ${CANVAS_FONT_FAMILY}`;
    ctx.fillStyle = '#1F2937';

    for (const para of slide.bodyParagraphs) {
      const lines = wrapTextToLines(ctx, `• ${para}`, textColW);
      for (const ln of lines) {
        if (y + bodyLineH > H - 70) break;
        const lineRtl = slide.isRtl || containsArabicText(ln);
        ctx.direction = lineRtl ? 'rtl' : 'ltr';
        ctx.textAlign = lineRtl ? 'right' : 'left';
        ctx.fillText(ln, lineRtl ? W - padX : padX, y);
        y += bodyLineH;
      }
      y += 10;
    }

    // First embedded slide image if available
    if (hasEmbeddedImg) {
      const first = slide.embeddedImages[0];
      const blob = new Blob([new Uint8Array(first.bytes)], { type: first.mimeType });
      const url = URL.createObjectURL(blob);
      const img = await loadImageFromSrc(url);
      URL.revokeObjectURL(url);
      if (img && img.width > 0 && img.height > 0) {
        const boxW = W * 0.34;
        const boxH = H * 0.56;
        const ratio = Math.min(boxW / img.width, boxH / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        const ix = slide.isRtl ? padX : W - padX - dw;
        const iy = 210;
        ctx.drawImage(img, ix, iy, dw, dh);
      }
    }

    // Slide number badge
    ctx.font = `600 ${11 * scale}px ${CANVAS_FONT_FAMILY}`;
    ctx.fillStyle = '#64748B';
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillText(`${slide.slideNumber} / ${slides.length}`, W / 2, H - 44);

    canvases.push(c);
  }

  return assembleCanvasesIntoPdf(canvases, pageWPt, pageHPt);
}

/**
 * Converts a PDF file into DOCX, XLSX, PPTX, CSV, or HTML with optional offline Arabic+English OCR
 * recovery and explicit uncertainty warnings.
 */
export async function convertPdfToOfficeBrowser(
  pdfBytes: Uint8Array,
  targetFormat: OfficePairId,
  options: {
    baseFileName: string;
    runOcrIfScanned: boolean;
    pptxMode: PptxReconstructionMode;
    forceRtl?: boolean;
    colGapNorm?: number;
  }
): Promise<PdfToOfficeConversionResult> {
  const inspected = await inspectPdfTextAndTokensBrowser(pdfBytes.slice());
  let pages = inspected.pages;
  let tokens = inspected.allTokens;
  let usedOcr = false;

  if (options.runOcrIfScanned && (inspected.isLikelyScanned || inspected.hasGarbledEncoding)) {
    const recovered = await recoverPdfPagesViaOcrBrowser(
      pdfBytes.slice(),
      inspected.rawTokensByPage
    );
    if (recovered.allTokens.length > 0 || recovered.pages.some((p) => p.text.trim().length > 0)) {
      pages = recovered.pages;
      tokens = recovered.allTokens;
      usedOcr = true;
    }
  }

  const detectedTables = detectTablesFromTokens(tokens, {
    direction: options.forceRtl ? 'rtl' : 'auto',
    colGapNorm: options.colGapNorm ?? 0.025,
  });

  const warnings = buildPdfToOfficeWarnings({
    targetFormat,
    isLikelyScanned: inspected.isLikelyScanned && !usedOcr,
    hasGarbledEncoding: inspected.hasGarbledEncoding && !usedOcr,
    detectedTablesCount: detectedTables.length,
  });

  const stem = options.baseFileName.replace(/\.pdf$/i, '') || 'converted-document';
  const enc = new TextEncoder();

  if (targetFormat === 'word') {
    const docxBytes = buildDocxFromExtractedPages(pages, {
      forceRtl: options.forceRtl ?? pages.some((p) => p.hasArabic),
      docTitle: stem,
    });
    return {
      targetFormat,
      outputBytes: docxBytes,
      outputFileName: `${stem}.docx`,
      outputMimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      pageCount: inspected.pageCount,
      isLikelyScanned: inspected.isLikelyScanned,
      hasGarbledEncoding: inspected.hasGarbledEncoding,
      usedOcr,
      warnings,
      extractedPages: pages,
      detectedTables,
    };
  }

  if (targetFormat === 'excel') {
    const exportTables: PdfDetectedTable[] =
      detectedTables.length > 0
        ? detectedTables
        : [
            {
              id: 'fallback-lines',
              pageNumber: 1,
              titleAr: 'صفوف النص المستخرجة (لم يُكتشف جدول متعدد الأعمدة)',
              titleEn: 'Extracted Text Lines (No Multi-Column Table Detected)',
              isRtl: pages.some((p) => p.hasArabic),
              rows: [
                ['Page', 'Extracted Line'],
                ...pages.flatMap((p) =>
                  p.text
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((l) => [String(p.pageNumber), l])
                ),
              ],
            },
          ];
    const xlsxBytes = buildXlsxFromTables(exportTables);
    return {
      targetFormat,
      outputBytes: xlsxBytes,
      outputFileName: `${stem}.xlsx`,
      outputMimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pageCount: inspected.pageCount,
      isLikelyScanned: inspected.isLikelyScanned,
      hasGarbledEncoding: inspected.hasGarbledEncoding,
      usedOcr,
      warnings,
      extractedPages: pages,
      detectedTables: exportTables,
    };
  }

  if (targetFormat === 'csv') {
    const matrix: string[][] =
      detectedTables.length > 0
        ? detectedTables.flatMap((tbl, idx) =>
            idx === 0 ? tbl.rows : [[`--- ${tbl.titleEn} ---`], ...tbl.rows]
          )
        : [
            ['Page', 'Text Line'],
            ...pages.flatMap((p) =>
              p.text
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .map((l) => [String(p.pageNumber), l])
            ),
          ];
    const csvString = serializeTableToCsv(matrix, true);
    return {
      targetFormat,
      outputBytes: enc.encode(csvString),
      outputFileName: `${stem}.csv`,
      outputMimeType: 'text/csv;charset=utf-8',
      pageCount: inspected.pageCount,
      isLikelyScanned: inspected.isLikelyScanned,
      hasGarbledEncoding: inspected.hasGarbledEncoding,
      usedOcr,
      warnings,
      extractedPages: pages,
      detectedTables:
        detectedTables.length > 0
          ? detectedTables
          : [
              {
                id: 'csv-fallback',
                pageNumber: 1,
                titleAr: 'جدول CSV مستخرج',
                titleEn: 'Extracted CSV Matrix',
                isRtl: pages.some((p) => p.hasArabic),
                rows: matrix,
              },
            ],
    };
  }

  if (targetFormat === 'powerpoint') {
    const pageImagesDataUrls: Record<number, string> = {};
    if (options.pptxMode === 'visual-slides') {
      for (const p of pages) {
        try {
          const rendered = await renderPdfPageForEditor(pdfBytes.slice(), p.pageNumber, 1280);
          pageImagesDataUrls[p.pageNumber] = rendered.imageDataUrl;
        } catch {
          // Graceful text fallback per slide if page raster fails
        }
      }
    }
    const pptxBytes = await buildPptxFromPdfPages(pages, {
      mode: options.pptxMode,
      pageImagesDataUrls,
      title: stem,
    });
    return {
      targetFormat,
      outputBytes: pptxBytes,
      outputFileName: `${stem}.pptx`,
      outputMimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      pageCount: inspected.pageCount,
      isLikelyScanned: inspected.isLikelyScanned,
      hasGarbledEncoding: inspected.hasGarbledEncoding,
      usedOcr,
      warnings,
      extractedPages: pages,
      detectedTables,
    };
  }

  // HTML export
  const htmlText = buildHtmlFromExtractedPages(pages, detectedTables, { title: stem });
  return {
    targetFormat: 'html',
    outputBytes: enc.encode(htmlText),
    outputFileName: `${stem}.html`,
    outputMimeType: 'text/html;charset=utf-8',
    pageCount: inspected.pageCount,
    isLikelyScanned: inspected.isLikelyScanned,
    hasGarbledEncoding: inspected.hasGarbledEncoding,
    usedOcr,
    warnings,
    extractedPages: pages,
    detectedTables,
    previewHtmlText: htmlText,
  };
}

/**
 * Generates a realistic Arabic + English multi-section PDF containing both paragraphs
 * AND an aligned multi-column financial table for instant testing of PDF -> Office conversions.
 */
export async function buildSamplePdfForOfficeBrowser(): Promise<File> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const p1 = doc.addPage([595.28, 841.89]);

  try {
    const arStamp = await renderUnicodeTextStampToPng(
      'نموذج مستند PDF ثنائي اللغة لاختبار التحويل إلى Office',
      16,
      '#1E1B4B'
    );
    const png = await doc.embedPng(arStamp.pngBytes);
    const w = Math.min(500, arStamp.widthPt);
    const h = w * (arStamp.heightPt / Math.max(1, arStamp.widthPt));
    p1.drawImage(png, { x: 48, y: 760, width: w, height: h });
  } catch {
    // fallback silently
  }

  p1.drawText('STAGE P-7 EXECUTIVE SUMMARY & FINANCIAL BREAKDOWN', {
    x: 48,
    y: 722,
    size: 14,
    font: bold,
    color: rgb(0.12, 0.12, 0.25),
  });

  p1.drawText(
    'This structured PDF validates lossless table extraction and Office reconstruction across DOCX, XLSX, PPTX, CSV, and HTML.',
    { x: 48, y: 694, size: 10.5, font: regular, maxWidth: 495, lineHeight: 15 }
  );

  // Clean 4-column table grid
  const tableTop = 620;
  const cols = [48, 220, 340, 445];
  const rows = [
    ['Service Module', 'Quarter', 'Units', 'Total USD'],
    ['PDF Redact & Crypto', 'Q4-2026', '24', '4800'],
    ['Excel & CSV Engine', 'Q4-2026', '18', '3240'],
    ['PPTX Slide Builder', 'Q4-2026', '12', '2760'],
    ['HTML5 Accessibility', 'Q4-2026', '15', '1950'],
  ];

  rows.forEach((row, rIdx) => {
    const y = tableTop - rIdx * 30;
    const f = rIdx === 0 ? bold : regular;
    row.forEach((cell, cIdx) => {
      p1.drawText(cell, {
        x: cols[cIdx],
        y,
        size: 10.5,
        font: f,
        color: rIdx === 0 ? rgb(0.3, 0.1, 0.6) : rgb(0.1, 0.1, 0.15),
      });
    });
  });

  const saved = await doc.save({ useObjectStreams: false });
  return new File([new Uint8Array(saved)], 'sample-office-source.pdf', {
    type: 'application/pdf',
  });
}

// ============================================================================
// WORD <-> PDF PRO CONVERTER ENGINE (Layout-aware DOCX, Local OCR, Split Preview, Batch 20 ZIP)
// ============================================================================

export interface WordPdfProConversionResult {
  outputFileName: string;
  docxBytes: Uint8Array;
  markdownText: string;
  plainText: string;
  pageCount: number;
  fidelityMode: WordPdfFidelityMode;
  reconstructed: ReconstructedDocument;
  extractedPages: PdfExtractedPageText[];
  originalPageDataUrls: Record<number, string>;
  previewPageHtml: Record<number, string>;
  imageDataUrls: Record<string, string>;
  report: WordPdfConversionReport;
  warnings: OfficeConversionWarning[];
  ocrNote?: string | null;
}

export interface WordPdfBatchItemResult {
  sourceName: string;
  outputName: string;
  status: 'success' | 'error';
  pageCount: number;
  usedOcr?: boolean;
  avgConfidence?: number | null;
  errorMessage?: string;
}

export interface WordPdfBatchResult {
  zipBytes: Uint8Array;
  zipFileName: string;
  items: WordPdfBatchItemResult[];
  completedCount: number;
  failedCount: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function probeLocalTesseractAssets(): Promise<{
  hasWorker: boolean;
  ara: boolean;
  eng: boolean;
  urd: boolean;
}> {
  const probe = async (url: string): Promise<boolean> => {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      return res.ok;
    } catch {
      return false;
    }
  };
  const [hasWorker, ara, eng, urd] = await Promise.all([
    probe('/tesseract/worker.min.js'),
    probe('/tesseract/lang/ara.traineddata.gz'),
    probe('/tesseract/lang/eng.traineddata.gz'),
    probe('/tesseract/lang/urd.traineddata.gz'),
  ]);
  return { hasWorker, ara, eng, urd };
}

function chooseOcrLangs(
  option: WordPdfOcrLangOption,
  avail: { hasWorker: boolean; ara: boolean; eng: boolean; urd: boolean }
): { langs: string[]; missingNote: string | null } {
  if (!avail.hasWorker) {
    return {
      langs: ['ara', 'eng'],
      missingNote: 'Local OCR worker `/tesseract/worker.min.js` is not installed yet; place Tesseract assets under `public/tesseract/`.',
    };
  }
  if (option === 'urd') {
    if (!avail.urd) {
      return {
        langs: avail.ara ? ['ara', 'eng'] : ['eng'],
        missingNote: 'Missing `public/tesseract/lang/urd.traineddata.gz` — falling back cleanly to Arabic/English OCR.',
      };
    }
    return { langs: ['urd'], missingNote: null };
  }
  if (option === 'ara+eng+urd') {
    if (!avail.urd) {
      return {
        langs: [avail.ara ? 'ara' : '', avail.eng ? 'eng' : ''].filter(Boolean),
        missingNote: 'Missing `public/tesseract/lang/urd.traineddata.gz` — using Arabic+English OCR without Urdu.',
      };
    }
    return { langs: ['ara', 'eng', 'urd'], missingNote: null };
  }
  if (option === 'ara') return { langs: ['ara'], missingNote: avail.ara ? null : 'Missing `public/tesseract/lang/ara.traineddata.gz`.' };
  if (option === 'eng') return { langs: ['eng'], missingNote: avail.eng ? null : 'Missing `public/tesseract/lang/eng.traineddata.gz`.' };
  // auto or ara+eng
  const picked: string[] = [];
  if (avail.ara) picked.push('ara');
  if (avail.eng) picked.push('eng');
  if (picked.length === 0) picked.push('ara', 'eng');
  return { langs: picked, missingNote: !avail.ara && !avail.eng ? 'Missing local `.traineddata.gz` packs under `public/tesseract/lang/`.' : null };
}

function runWordPdfWorkerTask(
  payload: WordPdfWorkerBuildRequest['payload'],
  signal?: AbortSignal,
  onProgress?: (percent: number) => void
): Promise<{
  reconstructed: ReconstructedDocument;
  docxBytes: Uint8Array;
  markdownText: string;
  plainText: string;
}> {
  if (typeof Worker === 'undefined') {
    return (async () => {
      const reconstructed = reconstructPdfLayout({
        pageCount: payload.pageCount,
        tokensByPage: payload.tokensByPage,
        rulingsByPage: payload.rulingsByPage,
        imagesByPage: payload.imagesByPage,
        pageDimensionsPt: payload.pageDimensionsPt,
        forceRtl: payload.forceRtl,
      });
      const docxBytes = await buildLayoutAwareDocx({
        reconstructed,
        fidelityMode: payload.fidelityMode,
        docTitle: payload.docTitle,
        forceRtl: payload.forceRtl,
      });
      return {
        reconstructed,
        docxBytes,
        markdownText: buildMarkdownFromLayout(reconstructed),
        plainText: buildPlainTextFromLayout(reconstructed),
      };
    })();
  }

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/wordPdfWorker.ts', import.meta.url), {
      type: 'module',
    });
    const reqId = `wp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const cleanup = () => {
      worker.terminate();
      if (signal) signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Conversion cancelled', 'AbortError'));
    };

    if (signal?.aborted) {
      cleanup();
      reject(new DOMException('Conversion cancelled', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (ev: MessageEvent<WordPdfWorkerResponse>) => {
      const msg = ev.data;
      if (!msg || msg.id !== reqId) return;
      if (msg.type === 'PROGRESS') {
        onProgress?.(msg.percent);
      } else if (msg.type === 'RESULT') {
        cleanup();
        resolve({
          reconstructed: msg.reconstructed,
          docxBytes: msg.docxBytes,
          markdownText: msg.markdownText,
          plainText: msg.plainText,
        });
      } else if (msg.type === 'ERROR') {
        cleanup();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = (err) => {
      cleanup();
      reject(new Error(err.message || 'Worker execution failed'));
    };

    const req: WordPdfWorkerBuildRequest = {
      id: reqId,
      type: 'RECONSTRUCT_AND_BUILD_DOCX',
      payload,
    };
    worker.postMessage(req);
  });
}

async function inspectRichPdfForWordPro(
  pdfBytes: Uint8Array,
  signal?: AbortSignal
): Promise<{
  pageCount: number;
  tokensByPage: Record<number, PdfRichTextToken[]>;
  rulingsByPage: Record<number, PdfRulingSegment[]>;
  imagesByPage: Record<number, PdfExtractedImageAsset[]>;
  pageDimensionsPt: Record<number, { widthPt: number; heightPt: number }>;
  garbledPageNumbers: Set<number>;
  scannedPageNumbers: number[];
}> {
  ensureWordPdfPdfJsWorker();
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdfDoc = await loadingTask.promise;

  const tokensByPage: Record<number, PdfRichTextToken[]> = {};
  const rulingsByPage: Record<number, PdfRulingSegment[]> = {};
  const imagesByPage: Record<number, PdfExtractedImageAsset[]> = {};
  const pageDimensionsPt: Record<number, { widthPt: number; heightPt: number }> = {};
  const garbledPageNumbers = new Set<number>();
  const scannedPageNumbers: number[] = [];

  // Map raw JPEGs inside PDF to respective pages as clean embedded visual assets
  try {
    const rawImages = await extractRawJpegXObjectsFromPdf(pdfBytes);
    rawImages.forEach((ri, idx) => {
      const pg = Math.min(pdfDoc.numPages, Math.max(1, ri.pageNumber || 1));
      if (!imagesByPage[pg]) imagesByPage[pg] = [];
      const b64 = uint8ToBase64(ri.bytes);
      const dataUrl = `data:${ri.mimeType};base64,${b64}`;
      imagesByPage[pg].push({
        id: `pdf-img-${pg}-${idx + 1}`,
        pageNumber: pg,
        x: 0.12,
        y: 0.55,
        width: 0.76,
        height: 0.25,
        mimeType: ri.mimeType,
        bytes: ri.bytes,
        widthPx: ri.widthPx || 640,
        heightPx: ri.heightPx || 400,
        dataUrl,
      });
    });
  } catch {
    // Non-fatal: continue cleanly without raw extracted JPEGs
  }

  try {
    for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      const page = await pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      pageDimensionsPt[pageNumber] = { widthPt: viewport.width, heightPt: viewport.height };

      const content = await page.getTextContent();
      const stylesMap = (content.styles ?? {}) as Record<
        string,
        { fontFamily?: string; ascent?: number; descent?: number }
      >;
      const pageTokens: PdfRichTextToken[] = [];
      let totalChars = 0;
      let garbledCount = 0;

      for (const rawItem of content.items) {
        const item = rawItem as {
          str?: string;
          transform?: number[];
          width?: number;
          height?: number;
          fontName?: string;
        };
        if (!item || typeof item.str !== 'string' || !item.str.trim() || !Array.isArray(item.transform)) {
          continue;
        }
        const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
        const fontH = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 10);
        const rawW = Math.max(4, item.width ?? item.str.length * (fontH * 0.48));
        const x = Math.max(0, Math.min(0.99, tx[4] / Math.max(1, viewport.width)));
        const y = Math.max(0, Math.min(0.99, (tx[5] - fontH * 0.85) / Math.max(1, viewport.height)));
        const w = Math.max(0.008, Math.min(1 - x, rawW / Math.max(1, viewport.width)));
        const h = Math.max(0.008, Math.min(1 - y, (fontH * 1.15) / Math.max(1, viewport.height)));

        const fontKey = item.fontName ?? '';
        const fontFamily = stylesMap[fontKey]?.fontFamily || fontKey || 'Unknown';
        const isBold = /bold|black|heavy|demi|700|800|900/i.test(`${fontKey} ${fontFamily}`);
        const isItalic = /italic|oblique/i.test(`${fontKey} ${fontFamily}`);

        if (detectGarbledPdfEncoding(item.str).isGarbled) garbledCount++;
        const repaired = repairCorruptPdfTokenText(item.str);
        const cleaned = cleanPdfTokenText(repaired.text);
        if (!cleaned) continue;
        totalChars += cleaned.length;

        pageTokens.push({
          pageNumber,
          str: cleaned,
          x,
          y,
          width: w,
          height: h,
          fontSizePt: fontH,
          fontName: fontKey || 'Unknown',
          fontFamily,
          isBold,
          isItalic,
        });
      }

      // Extract horizontal & vertical ruling lines from PDF vector paths when present
      const pageRulings: PdfRulingSegment[] = [];
      try {
        const opList = await page.getOperatorList();
        const OPS = pdfjsLib.OPS;
        const ctmStack: number[][] = [];
        let ctm = [1, 0, 0, 1, 0, 0];
        const mul = (m1: number[], m2: number[]): number[] => [
          m1[0] * m2[0] + m1[2] * m2[1],
          m1[1] * m2[0] + m1[3] * m2[1],
          m1[0] * m2[2] + m1[2] * m2[3],
          m1[1] * m2[2] + m1[3] * m2[3],
          m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
          m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
        ];
        const mapPt = (px: number, py: number): [number, number] => {
          const full = pdfjsLib.Util.transform(viewport.transform, ctm);
          const vx = full[0] * px + full[2] * py + full[4];
          const vy = full[1] * px + full[3] * py + full[5];
          return [vx / Math.max(1, viewport.width), vy / Math.max(1, viewport.height)];
        };

        for (let i = 0; i < opList.fnArray.length; i++) {
          const fn = opList.fnArray[i];
          const args = opList.argsArray[i];
          if (fn === OPS.save) {
            ctmStack.push([...ctm]);
          } else if (fn === OPS.restore) {
            ctm = ctmStack.pop() ?? [1, 0, 0, 1, 0, 0];
          } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
            ctm = mul(ctm, args as number[]);
          } else if (fn === OPS.constructPath && Array.isArray(args) && Array.isArray(args[1])) {
            const coords = args[1] as number[];
            const ops = args[0] as number[];
            let ci = 0;
            let cx = 0;
            let cy = 0;
            for (const subOp of ops) {
              if (subOp === OPS.moveTo && ci + 1 < coords.length) {
                cx = coords[ci++];
                cy = coords[ci++];
              } else if (subOp === OPS.lineTo && ci + 1 < coords.length) {
                const nx = coords[ci++];
                const ny = coords[ci++];
                const [x1, y1] = mapPt(cx, cy);
                const [x2, y2] = mapPt(nx, ny);
                if (Math.abs(y1 - y2) <= 0.005 && Math.abs(x2 - x1) >= 0.05) {
                  pageRulings.push({ pageNumber, orientation: 'h', x1: Math.min(x1, x2), y1, x2: Math.max(x1, x2), y2 });
                } else if (Math.abs(x1 - x2) <= 0.005 && Math.abs(y2 - y1) >= 0.03) {
                  pageRulings.push({ pageNumber, orientation: 'v', x1, y1: Math.min(y1, y2), x2, y2: Math.max(y1, y2) });
                }
                cx = nx;
                cy = ny;
              } else if (subOp === OPS.rectangle && ci + 3 < coords.length) {
                const rx = coords[ci++];
                const ry = coords[ci++];
                const rw = coords[ci++];
                const rh = coords[ci++];
                const [ax, ay] = mapPt(rx, ry);
                const [bx, by] = mapPt(rx + rw, ry + rh);
                const minX = Math.min(ax, bx);
                const maxX = Math.max(ax, bx);
                const minY = Math.min(ay, by);
                const maxY = Math.max(ay, by);
                if (maxX - minX >= 0.05 && maxY - minY <= 0.015) {
                  pageRulings.push({ pageNumber, orientation: 'h', x1: minX, y1: minY, x2: maxX, y2: minY });
                } else if (maxY - minY >= 0.03 && maxX - minX <= 0.015) {
                  pageRulings.push({ pageNumber, orientation: 'v', x1: minX, y1: minY, x2: minX, y2: maxY });
                } else if (maxX - minX >= 0.06 && maxY - minY >= 0.03 && (maxX - minX) < 0.92) {
                  pageRulings.push({ pageNumber, orientation: 'h', x1: minX, y1: minY, x2: maxX, y2: minY });
                  pageRulings.push({ pageNumber, orientation: 'h', x1: minX, y1: maxY, x2: maxX, y2: maxY });
                  pageRulings.push({ pageNumber, orientation: 'v', x1: minX, y1: minY, x2: minX, y2: maxY });
                  pageRulings.push({ pageNumber, orientation: 'v', x1: maxX, y1: minY, x2: maxX, y2: maxY });
                }
              }
            }
          }
        }
      } catch {
        // Non-fatal: continue gracefully without vector lines if operator list fails
      }

      tokensByPage[pageNumber] = pageTokens;
      rulingsByPage[pageNumber] = pageRulings;

      if (garbledCount >= 2) garbledPageNumbers.add(pageNumber);
      if (totalChars < 18 || garbledCount >= 2) {
        scannedPageNumbers.push(pageNumber);
      }

      page.cleanup();
    }
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }

  return {
    pageCount: pdfDoc.numPages,
    tokensByPage,
    rulingsByPage,
    imagesByPage,
    pageDimensionsPt,
    garbledPageNumbers,
    scannedPageNumbers,
  };
}

/**
 * Full Pro PDF -> DOCX pipeline:
 * - Parses rich tokens + font styles + ruling tables + embedded images
 * - Runs per-page local OCR fallback (`ara`/`eng`/`urd`) with word confidence
 * - Reconstructs layout + generates `.docx`, `.md`, `.txt` inside a Web Worker with cancel
 * - Renders original PDF page previews + live DOCX HTML previews for Split View
 */
export async function convertPdfToDocxProBrowser(
  pdfBytes: Uint8Array,
  options: {
    baseFileName: string;
    fidelityMode: WordPdfFidelityMode;
    runOcrIfScanned: boolean;
    ocrLang: WordPdfOcrLangOption;
    forceRtl?: boolean;
    signal?: AbortSignal;
    onProgress?: (percent: number, stageLabel: string) => void;
  }
): Promise<WordPdfProConversionResult> {
  options.onProgress?.(10, 'Inspecting PDF layout, fonts & tables...');
  const inspected = await inspectRichPdfForWordPro(pdfBytes, options.signal);

  const ocrConfidenceByPage: Record<number, number | null> = {};
  const usedOcrByPage: Record<number, boolean> = {};
  let ocrNote: string | null = null;

  if (options.runOcrIfScanned && inspected.scannedPageNumbers.length > 0) {
    const avail = await probeLocalTesseractAssets();
    const { langs, missingNote } = chooseOcrLangs(options.ocrLang, avail);
    ocrNote = missingNote;

    if (avail.hasWorker && (!missingNote || langs.length > 0)) {
      ensureWordPdfPdfJsWorker();
      const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
      const pdfDoc = await loadingTask.promise;
      let ocrWorker: Awaited<ReturnType<typeof createWorker>> | null = null;

      try {
        ocrWorker = await createWorker(langs, 1, {
          workerPath: '/tesseract/worker.min.js',
          corePath: '/tesseract/core',
          langPath: '/tesseract/lang',
          gzip: true,
          cacheMethod: 'write',
        });
        await ocrWorker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });

        const targets = inspected.scannedPageNumbers;
        for (let idx = 0; idx < targets.length; idx++) {
          if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
          const pNum = targets[idx];
          options.onProgress?.(
            20 + Math.round((idx / targets.length) * 40),
            `Running local OCR (${langs.join('+')}) on page ${pNum}/${targets.length}...`
          );

          const page = await pdfDoc.getPage(pNum);
          const vp = page.getViewport({ scale: 2.8 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));

          try {
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

            const rec = await ocrWorker.recognize(canvas, {}, { blocks: true, text: true });
            const data = rec.data as {
              words?: Array<{ text?: string; confidence?: number; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
              confidence?: number;
            };
            const words = data.words ?? [];
            const ocrTokens: PdfRichTextToken[] = [];
            const safeW = Math.max(1, canvas.width);
            const safeH = Math.max(1, canvas.height);

            words.forEach((w) => {
              const txt = cleanPdfTokenText(w.text ?? '');
              if (!txt || !w.bbox) return;
              const x = Math.max(0, Math.min(0.99, w.bbox.x0 / safeW));
              const y = Math.max(0, Math.min(0.99, w.bbox.y0 / safeH));
              const width = Math.max(0.008, Math.min(1 - x, (w.bbox.x1 - w.bbox.x0) / safeW));
              const height = Math.max(0.008, Math.min(1 - y, (w.bbox.y1 - w.bbox.y0) / safeH));
              const estPt = Math.max(8, Math.min(28, ((w.bbox.y1 - w.bbox.y0) / 2.8) * 0.8));
              ocrTokens.push({
                pageNumber: pNum,
                str: txt,
                x,
                y,
                width,
                height,
                fontSizePt: estPt,
                fontName: 'OCR Layer',
                fontFamily: containsArabicText(txt) ? 'IBM Plex Sans Arabic' : 'Calibri',
                isBold: false,
                isItalic: false,
                fromOcr: true,
                confidence: typeof w.confidence === 'number' ? Math.round(w.confidence) : undefined,
              });
            });

            if (ocrTokens.length > 0) {
              inspected.tokensByPage[pNum] = ocrTokens;
              usedOcrByPage[pNum] = true;
              const confs = ocrTokens
                .map((t) => t.confidence)
                .filter((c): c is number => typeof c === 'number');
              ocrConfidenceByPage[pNum] =
                confs.length > 0
                  ? Math.round(confs.reduce((s, v) => s + v, 0) / confs.length)
                  : typeof data.confidence === 'number'
                  ? Math.round(data.confidence)
                  : null;
            }
          } finally {
            canvas.width = 0;
            canvas.height = 0;
            page.cleanup();
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        ocrNote =
          ocrNote ||
          (err instanceof Error ? err.message : 'Local OCR assets could not be loaded.');
      } finally {
        if (ocrWorker) await ocrWorker.terminate().catch(() => {});
        await pdfDoc.cleanup().catch(() => {});
        await loadingTask.destroy().catch(() => {});
      }
    }
  }

  options.onProgress?.(68, 'Reconstructing paragraphs, tables & building DOCX...');
  const stem = options.baseFileName.replace(/\.pdf$/i, '') || 'converted-document';
  const workerOut = await runWordPdfWorkerTask(
    {
      pageCount: inspected.pageCount,
      tokensByPage: inspected.tokensByPage,
      rulingsByPage: inspected.rulingsByPage,
      imagesByPage: inspected.imagesByPage,
      pageDimensionsPt: inspected.pageDimensionsPt,
      fidelityMode: options.fidelityMode,
      docTitle: stem,
      forceRtl: options.forceRtl,
    },
    options.signal,
    (pct) => options.onProgress?.(Math.min(92, 65 + Math.round(pct * 0.25)), 'Packaging OOXML (.docx)...')
  );

  // Render crisp thumbnails for original pages (capped at first 12 pages for responsive memory)
  options.onProgress?.(94, 'Preparing side-by-side split view...');
  const originalPageDataUrls: Record<number, string> = {};
  const previewPagesCap = Math.min(inspected.pageCount, 12);
  for (let p = 1; p <= previewPagesCap; p++) {
    if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    try {
      const rendered = await renderPdfPageForEditor(pdfBytes.slice(), p, 900);
      originalPageDataUrls[p] = rendered.imageDataUrl;
    } catch {
      // ignore non-critical thumbnail failure
    }
  }

  const imageDataUrls: Record<string, string> = {};
  workerOut.reconstructed.images.forEach((im) => {
    if (im.dataUrl) imageDataUrls[im.id] = im.dataUrl;
  });

  const previewPageHtml: Record<number, string> = {};
  for (let p = 1; p <= inspected.pageCount; p++) {
    previewPageHtml[p] = buildPagePreviewHtml(workerOut.reconstructed, p, {
      forceRtl: options.forceRtl,
      imageDataUrls,
    });
  }

  const extractedPages = buildExtractedPagesSummary(workerOut.reconstructed);
  const pageStats: PageConversionQualityStats[] = [];
  for (let p = 1; p <= inspected.pageCount; p++) {
    const blocks = workerOut.reconstructed.blocksByPage[p] ?? [];
    const pgText = extractedPages.find((ep) => ep.pageNumber === p)?.text ?? '';
    const hasAr = containsArabicText(pgText);
    const hasUr = containsUrduChars(pgText);
    const hasLat = /[A-Za-z]/.test(pgText);
    const detectedLanguage: PageConversionQualityStats['detectedLanguage'] =
      hasUr ? 'ur' : hasAr && hasLat ? 'mixed' : hasAr ? 'ar' : 'en';

    pageStats.push({
      pageNumber: p,
      textChars: pgText.length,
      blockCount: blocks.length,
      headingCount: blocks.filter((b) => b.kind === 'heading').length,
      listCount: blocks.filter((b) => b.kind === 'list-item').length,
      tableCount: blocks.filter((b) => b.kind === 'table').length,
      imageCount: blocks.filter((b) => b.kind === 'image').length,
      columnCount: workerOut.reconstructed.columnCountByPage[p] ?? 1,
      usedOcr: Boolean(usedOcrByPage[p]),
      avgConfidence: ocrConfidenceByPage[p] ?? null,
      detectedLanguage,
    });
  }

  const ocrConfs = pageStats
    .map((ps) => ps.avgConfidence)
    .filter((c): c is number => typeof c === 'number');
  const overallUsedOcr = pageStats.some((ps) => ps.usedOcr);
  const avgOcrConfidence =
    ocrConfs.length > 0 ? Math.round(ocrConfs.reduce((s, v) => s + v, 0) / ocrConfs.length) : null;

  const detectedTablesCount = pageStats.reduce((s, ps) => s + ps.tableCount, 0);
  const embeddedImagesCount = workerOut.reconstructed.images.length;
  const columnPagesCount = pageStats.filter((ps) => ps.columnCount > 1).length;

  const warnings: OfficeConversionWarning[] = buildPdfToOfficeWarnings({
    targetFormat: 'word',
    isLikelyScanned: inspected.scannedPageNumbers.length > 0 && !overallUsedOcr,
    hasGarbledEncoding: inspected.garbledPageNumbers.size > 0 && !overallUsedOcr,
    detectedTablesCount,
  });

  if (workerOut.reconstructed.unmatchedFonts.length > 0) {
    warnings.push({
      severity: 'warning',
      code: 'FONT_SUBSTITUTION',
      messageAr: `تعذر مطابقة ${workerOut.reconstructed.unmatchedFonts.length} خط (${workerOut.reconstructed.unmatchedFonts.slice(0, 3).join(', ')}) وتم استبدالها بخطوط عربية/عالمية متوافقة.`,
      messageEn: `${workerOut.reconstructed.unmatchedFonts.length} PDF font(s) (${workerOut.reconstructed.unmatchedFonts.slice(0, 3).join(', ')}) could not be matched locally and were substituted safely.`,
    });
  }

  if (ocrNote) {
    warnings.push({
      severity: 'warning',
      code: 'SCANNED_OCR_NEEDED',
      messageAr: ocrNote,
      messageEn: ocrNote,
    });
  }

  const report: WordPdfConversionReport = {
    fileName: options.baseFileName,
    direction: 'pdf-to-docx',
    fidelityMode: options.fidelityMode,
    generatedAtIso: new Date().toISOString(),
    pageCount: inspected.pageCount,
    overallUsedOcr,
    avgOcrConfidence,
    columnPagesCount,
    detectedTablesCount,
    embeddedImagesCount,
    headerText: workerOut.reconstructed.headerText,
    footerText: workerOut.reconstructed.footerText,
    fontMappings: workerOut.reconstructed.fontMappings,
    unmatchedFonts: workerOut.reconstructed.unmatchedFonts,
    pageStats,
    warnings,
  };

  options.onProgress?.(100, 'Conversion ready.');
  return {
    outputFileName: `${stem}.docx`,
    docxBytes: workerOut.docxBytes,
    markdownText: workerOut.markdownText,
    plainText: workerOut.plainText,
    pageCount: inspected.pageCount,
    fidelityMode: options.fidelityMode,
    reconstructed: workerOut.reconstructed,
    extractedPages,
    originalPageDataUrls,
    previewPageHtml,
    imageDataUrls,
    report,
    warnings,
    ocrNote,
  };
}

/**
 * Batch processes up to 20 Word (.docx) or PDF files sequentially inside the browser
 * with live progress, AbortSignal cancellation, and clean ZIP packaging.
 */
export async function convertWordPdfBatchBrowser(params: {
  files: Array<{ name: string; bytes: Uint8Array }>;
  direction: 'office-to-pdf' | 'pdf-to-office';
  docxToPdfOptions: DocxToPdfProOptions;
  pdfToDocxOptions: {
    fidelityMode: WordPdfFidelityMode;
    runOcrIfScanned: boolean;
    ocrLang: WordPdfOcrLangOption;
    forceRtl?: boolean;
  };
  signal?: AbortSignal;
  onFileProgress?: (index: number, total: number, fileName: string) => void;
}): Promise<WordPdfBatchResult> {
  const capped = params.files.slice(0, 20);
  const zip = new JSZip();
  const items: WordPdfBatchItemResult[] = [];
  let completedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < capped.length; i++) {
    if (params.signal?.aborted) {
      throw new DOMException('Batch cancelled', 'AbortError');
    }
    const f = capped[i];
    const stem = f.name.replace(/\.[^.]+$/, '') || `file-${i + 1}`;
    params.onFileProgress?.(i + 1, capped.length, f.name);

    try {
      if (params.direction === 'office-to-pdf') {
        const parsed = await parseDocxToStructuredHtml(f.bytes);
        const meta = await extractDocxMetaForPdf(f.bytes);
        const bundle = await renderHtmlToPaginatedPdfBrowser(parsed.html, {
          isRtl: params.docxToPdfOptions.isRtl || parsed.isRtl,
          documentTitle: stem,
          pageSize: params.docxToPdfOptions.pageSize || meta.detectedPageSize,
          margins: params.docxToPdfOptions.margins,
          includeHeader: params.docxToPdfOptions.includeHeader,
          headerText: params.docxToPdfOptions.headerText || meta.headerText || stem,
          includeFooter: params.docxToPdfOptions.includeFooter,
          footerText: params.docxToPdfOptions.footerText || meta.footerText || '',
          includePageNumbers: params.docxToPdfOptions.includePageNumbers,
          pdfAMetadata: params.docxToPdfOptions.pdfAMetadata,
        });
        const outName = `${stem}.pdf`;
        zip.file(outName, bundle.pdfBytes);
        items.push({
          sourceName: f.name,
          outputName: outName,
          status: 'success',
          pageCount: bundle.pageCount,
        });
        completedCount++;
      } else {
        const res = await convertPdfToDocxProBrowser(f.bytes, {
          baseFileName: f.name,
          fidelityMode: params.pdfToDocxOptions.fidelityMode,
          runOcrIfScanned: params.pdfToDocxOptions.runOcrIfScanned,
          ocrLang: params.pdfToDocxOptions.ocrLang,
          forceRtl: params.pdfToDocxOptions.forceRtl,
          signal: params.signal,
        });
        zip.file(res.outputFileName, res.docxBytes);
        items.push({
          sourceName: f.name,
          outputName: res.outputFileName,
          status: 'success',
          pageCount: res.pageCount,
          usedOcr: res.report.overallUsedOcr,
          avgConfidence: res.report.avgOcrConfidence,
        });
        completedCount++;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      failedCount++;
      items.push({
        sourceName: f.name,
        outputName: '',
        status: 'error',
        pageCount: 0,
        errorMessage: err instanceof Error ? err.message : 'Conversion failed',
      });
    }
  }

  const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const zipFileName =
    params.direction === 'office-to-pdf' ? 'word-to-pdf-batch.zip' : 'pdf-to-docx-batch.zip';

  return {
    zipBytes,
    zipFileName,
    items,
    completedCount,
    failedCount,
  };
}


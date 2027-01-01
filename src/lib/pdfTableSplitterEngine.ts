import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { containsArabicText, repairCorruptPdfTokenText } from './pdfExtractEngine.ts';
import {
  computeTableColumnTotals,
  groupTokensToRows,
  splitRowIntoCells,
  type ExtractedPdfPageTable,
  type ExtractTableOptions,
  type PositionedTableToken,
} from './pdfTableSplitterPure.ts';

export {
  buildCsvFromPdfTables,
  buildExcelFromPdfTables,
  buildExtractedTablesFromTokens,
  computeTableColumnTotals,
  groupTokensToRows,
  matrixHasGarbledOrGreekEncoding,
  normalizeDigitsForMath,
  parseSmartNumber,
  splitRowIntoCells,
  type ExtractedPdfPageTable,
  type ExtractTableOptions,
  type PositionedTableToken,
} from './pdfTableSplitterPure.ts';

let workerConfigured = false;

function ensurePdfWorker() {
  if (!workerConfigured && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

/**
 * Extracts structured tabular rows from text-based PDFs per page with CMap repair,
 * RTL Arabic cell/column ordering, and automatic numeric column totals.
 */
export async function extractPdfTablesByPage(
  bytes: Uint8Array,
  options: ExtractTableOptions = {}
): Promise<ExtractedPdfPageTable[]> {
  ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const doc = await loadingTask.promise;
  const xGap = options.xGapThreshold ?? 14;
  const yTol = options.yTolerance ?? 4.5;
  const firstRowHeader = options.firstRowHeader ?? true;
  const pages: ExtractedPdfPageTable[] = [];

  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const tokens: PositionedTableToken[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const raw = item.str.trim();
        if (!raw) continue;
        const repaired = repairCorruptPdfTokenText(raw).text;
        const tx = item.transform;
        tokens.push({
          str: repaired,
          x: tx[4],
          y: tx[5],
          w: Math.max(item.width || 0, repaired.length * 4),
        });
      }

      const pageText = tokens.map((t) => t.str).join(' ');
      const pageIsRtl =
        options.direction === 'rtl'
          ? true
          : options.direction === 'ltr'
            ? false
            : containsArabicText(pageText);

      const rowGroups = groupTokensToRows(tokens, yTol);
      const rawMatrix = rowGroups
        .map((rg) => splitRowIntoCells(rg, xGap, pageIsRtl))
        .filter((r) => r.length > 0);

      const multiCellCount = rawMatrix.filter((r) => r.length >= 2).length;
      const filtered = multiCellCount >= 2 ? rawMatrix.filter((r) => r.length >= 2) : rawMatrix;

      if (!filtered.length) {
        page.cleanup();
        continue;
      }
      const maxCols = Math.max(...filtered.map((r) => r.length));
      const normalized = filtered.map((r) => Array.from({ length: maxCols }, (_, i) => r[i] ?? ''));

      const headers = firstRowHeader
        ? normalized[0].map((h, i) => h || `Col ${i + 1}`)
        : Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);
      const dataRows = firstRowHeader ? normalized.slice(1) : normalized;
      const { numericColumns, columnTotals } = computeTableColumnTotals(dataRows, maxCols);

      pages.push({
        pageNumber: p,
        headers,
        rows: dataRows,
        numericColumns,
        columnTotals,
        isRtl: pageIsRtl,
      });
      page.cleanup();
    }
  } finally {
    await doc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }

  return pages;
}

export async function generateSampleMultiPageTablePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);

  const drawTablePage = (title: string, headers: string[], rows: string[][]) => {
    const page = doc.addPage([595, 842]);
    page.drawText(title, { x: 48, y: 780, size: 18, font: bold, color: rgb(0.24, 0.08, 0.45) });
    const colsX = [48, 220, 320, 420, 505];
    let y = 735;
    headers.forEach((h, i) => {
      page.drawText(h, { x: colsX[i], y, size: 11, font: bold, color: rgb(0.1, 0.1, 0.15) });
    });
    y -= 26;
    rows.forEach((r) => {
      r.forEach((cell, i) => {
        page.drawText(cell, { x: colsX[i], y, size: 10.5, font: reg, color: rgb(0.2, 0.2, 0.25) });
      });
      y -= 22;
    });
  };

  drawTablePage(
    'Q1 Sales Ledger - Page 1',
    ['Product', 'Units', 'Price', 'Discount', 'Total'],
    [
      ['Cloud Backup Pro', '12', '49.00', '0.00', '588.00'],
      ['Design Kit Bundle', '8', '75.00', '20.00', '580.00'],
      ['PDF Studio License', '25', '29.00', '15.00', '710.00'],
      ['OCR Engine Pack', '10', '60.00', '0.00', '600.00'],
    ]
  );

  drawTablePage(
    'Q2 Sales Ledger - Page 2',
    ['Product', 'Units', 'Price', 'Discount', 'Total'],
    [
      ['Excel Charts Suite', '18', '55.00', '10.00', '980.00'],
      ['Font Inspector Tool', '14', '39.00', '0.00', '546.00'],
      ['Analytics Addon', '9', '110.00', '30.00', '960.00'],
      ['Enterprise Pack', '4', '250.00', '50.00', '950.00'],
    ]
  );

  return doc.save();
}

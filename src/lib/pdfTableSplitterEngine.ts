import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import ExcelJS from 'exceljs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

let workerConfigured = false;

function ensurePdfWorker() {
  if (!workerConfigured && typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

export interface ExtractedPdfPageTable {
  pageNumber: number;
  headers: string[];
  rows: string[][];
  numericColumns: number[];
  columnTotals: Array<number | null>;
}

interface PositionedToken {
  str: string;
  x: number;
  y: number;
  w: number;
}

export function parseSmartNumber(raw: string): number | null {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[$€£¥SARUSD\s]/gi, '')
    .replace(/,/g, '');
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function computeTableColumnTotals(rows: string[][], colCount: number): {
  numericColumns: number[];
  columnTotals: Array<number | null>;
} {
  const numericColumns: number[] = [];
  const columnTotals: Array<number | null> = [];
  for (let c = 0; c < colCount; c++) {
    let sum = 0;
    let numCount = 0;
    let nonEmpty = 0;
    for (const r of rows) {
      const val = r[c] ?? '';
      if (!val.trim()) continue;
      nonEmpty += 1;
      const n = parseSmartNumber(val);
      if (n !== null) {
        sum += n;
        numCount += 1;
      }
    }
    if (nonEmpty > 0 && numCount / nonEmpty >= 0.65) {
      numericColumns.push(c);
      columnTotals.push(Number(sum.toFixed(2)));
    } else {
      columnTotals.push(null);
    }
  }
  return { numericColumns, columnTotals };
}

function groupTokensToRows(tokens: PositionedToken[], yTolerance = 4.5): PositionedToken[][] {
  const sorted = [...tokens].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PositionedToken[][] = [];
  for (const tok of sorted) {
    const existing = rows.find((r) => Math.abs(r[0].y - tok.y) <= yTolerance);
    if (existing) {
      existing.push(tok);
    } else {
      rows.push([tok]);
    }
  }
  rows.forEach((r) => r.sort((a, b) => a.x - b.x));
  return rows;
}

function splitRowIntoCells(row: PositionedToken[], xGapThreshold = 14): string[] {
  if (!row.length) return [];
  const cells: string[] = [row[0].str];
  let prevEnd = row[0].x + row[0].w;
  for (let i = 1; i < row.length; i++) {
    const tok = row[i];
    const gap = tok.x - prevEnd;
    if (gap > xGapThreshold) {
      cells.push(tok.str);
    } else {
      cells[cells.length - 1] = `${cells[cells.length - 1]} ${tok.str}`.replace(/\s+/g, ' ').trim();
    }
    prevEnd = Math.max(prevEnd, tok.x + tok.w);
  }
  return cells;
}

/**
 * Extracts structured tabular rows from text-based PDFs per page with automatic numeric column totals.
 */
export async function extractPdfTablesByPage(
  bytes: Uint8Array,
  options: { xGapThreshold?: number; yTolerance?: number; firstRowHeader?: boolean } = {}
): Promise<ExtractedPdfPageTable[]> {
  ensurePdfWorker();
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const xGap = options.xGapThreshold ?? 14;
  const yTol = options.yTolerance ?? 4.5;
  const firstRowHeader = options.firstRowHeader ?? true;
  const pages: ExtractedPdfPageTable[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const tokens: PositionedToken[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const text = item.str.trim();
      if (!text) continue;
      const tx = item.transform;
      tokens.push({
        str: text,
        x: tx[4],
        y: tx[5],
        w: Math.max(item.width || 0, text.length * 4),
      });
    }

    const rowGroups = groupTokensToRows(tokens, yTol);
    const rawMatrix = rowGroups
      .map((rg) => splitRowIntoCells(rg, xGap))
      .filter((r) => r.length > 0);

    // Filter to rows that look tabular (>=2 cells) when most rows have >=2 cells
    const multiCellCount = rawMatrix.filter((r) => r.length >= 2).length;
    const filtered = multiCellCount >= 2 ? rawMatrix.filter((r) => r.length >= 2) : rawMatrix;

    if (!filtered.length) continue;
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
    });
  }

  return pages;
}

export async function buildExcelFromPdfTables(
  pages: ExtractedPdfPageTable[],
  options: { splitByPage: boolean; includeTotalsRow: boolean }
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Image Solutions';
  wb.created = new Date();

  const styleHeader = (row: ExcelJS.Row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5B21B6' } };
  };

  if (options.splitByPage) {
    pages.forEach((p) => {
      const ws = wb.addWorksheet(`Page_${p.pageNumber}`);
      styleHeader(ws.addRow(p.headers));
      p.rows.forEach((r) => {
        ws.addRow(r.map((val) => parseSmartNumber(val) ?? val));
      });
      if (options.includeTotalsRow && p.numericColumns.length > 0) {
        const totalsRow = p.headers.map((_, idx) =>
          idx === 0 && p.columnTotals[idx] === null ? 'TOTAL' : p.columnTotals[idx] ?? ''
        );
        const tr = ws.addRow(totalsRow);
        tr.font = { bold: true };
        tr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3E8FF' } };
      }
      ws.columns.forEach((col) => {
        col.width = 18;
      });
    });
  } else {
    const ws = wb.addWorksheet('All_Extracted_Tables');
    const maxCols = Math.max(1, ...pages.map((p) => p.headers.length));
    const baseHeaders = pages[0]?.headers ?? Array.from({ length: maxCols }, (_, i) => `Col ${i + 1}`);
    const fullHeaders = ['Source Page', ...baseHeaders.slice(0, maxCols)];
    while (fullHeaders.length < maxCols + 1) fullHeaders.push(`Col ${fullHeaders.length}`);
    styleHeader(ws.addRow(fullHeaders));
    const combinedRows: string[][] = [];
    pages.forEach((p) => {
      p.rows.forEach((r) => {
        const padded = Array.from({ length: maxCols }, (_, i) => r[i] ?? '');
        combinedRows.push(padded);
        ws.addRow([`Page ${p.pageNumber}`, ...padded.map((v) => parseSmartNumber(v) ?? v)]);
      });
    });
    if (options.includeTotalsRow) {
      const { columnTotals, numericColumns } = computeTableColumnTotals(combinedRows, maxCols);
      if (numericColumns.length > 0) {
        const tr = ws.addRow(['TOTAL', ...columnTotals.map((t) => t ?? '')]);
        tr.font = { bold: true };
        tr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3E8FF' } };
      }
    }
    ws.columns.forEach((col) => {
      col.width = 18;
    });
  }

  const out = await wb.xlsx.writeBuffer();
  return new Uint8Array(out as ArrayBuffer);
}

export function buildCsvFromPdfTables(pages: ExtractedPdfPageTable[]): string {
  const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines: string[] = [];
  pages.forEach((p) => {
    lines.push(['Page', ...p.headers].map(esc).join(','));
    p.rows.forEach((r) => {
      lines.push([String(p.pageNumber), ...r].map(esc).join(','));
    });
  });
  return lines.join('\n');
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

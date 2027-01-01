import ExcelJS from 'exceljs';
import {
  containsArabicText,
  detectGarbledPdfEncoding,
  detectTablesFromTokens,
  type PdfPositionedTextToken,
} from './pdfExtractEngine.ts';

export interface ExtractedPdfPageTable {
  pageNumber: number;
  headers: string[];
  rows: string[][];
  numericColumns: number[];
  columnTotals: Array<number | null>;
  isRtl?: boolean;
}

export interface ExtractTableOptions {
  xGapThreshold?: number;
  yTolerance?: number;
  firstRowHeader?: boolean;
  direction?: 'auto' | 'rtl' | 'ltr';
}

export interface PositionedTableToken {
  str: string;
  x: number;
  y: number;
  w: number;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function normalizeDigitsForMath(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const aIdx = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (aIdx >= 0) {
      out += String(aIdx);
      continue;
    }
    const pIdx = PERSIAN_URDU_DIGITS.indexOf(ch);
    if (pIdx >= 0) {
      out += String(pIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

export function parseSmartNumber(raw: string): number | null {
  const normalizedDigits = normalizeDigitsForMath(String(raw ?? ''))
    .replace(/٫/g, '.')
    .replace(/[,٬]/g, '');
  const cleaned = normalizedDigits
    .trim()
    .replace(
      /(?:[$€£¥]|SAR|AED|EGP|KWD|QAR|OMR|BHD|USD|EUR|ر\.?\s*س|د\.?\s*إ|ج\.?\s*م|ريال|درهم|جنيه|\s)/gi,
      ''
    );
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function computeTableColumnTotals(
  rows: string[][],
  colCount: number
): {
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

export function groupTokensToRows(
  tokens: PositionedTableToken[],
  yTolerance = 4.5
): PositionedTableToken[][] {
  const sorted = [...tokens].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PositionedTableToken[][] = [];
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

export function splitRowIntoCells(
  row: PositionedTableToken[],
  xGapThreshold = 14,
  pageIsRtl = false
): string[] {
  if (!row.length) return [];
  const groups: PositionedTableToken[][] = [[row[0]]];
  let prevEnd = row[0].x + row[0].w;
  for (let i = 1; i < row.length; i++) {
    const tok = row[i];
    const gap = tok.x - prevEnd;
    if (gap > xGapThreshold) {
      groups.push([tok]);
    } else {
      groups[groups.length - 1].push(tok);
    }
    prevEnd = Math.max(prevEnd, tok.x + tok.w);
  }

  const orderedGroups = pageIsRtl ? [...groups].reverse() : groups;
  return orderedGroups.map((grp) => {
    const sample = grp.map((t) => t.str).join(' ');
    const cellRtl = containsArabicText(sample) || (pageIsRtl && !/[A-Za-z]/.test(sample));
    const orderedWords = [...grp].sort((a, b) => (cellRtl ? b.x - a.x : a.x - b.x));
    return orderedWords
      .map((t) => t.str.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  });
}

export function matrixHasGarbledOrGreekEncoding(pages: ExtractedPdfPageTable[]): boolean {
  const sample = pages
    .flatMap((p) => [...p.headers, ...p.rows.flat()])
    .join(' ');
  if (!sample.trim()) return false;
  if (detectGarbledPdfEncoding(sample).isGarbled) return true;

  // Detect heavy Greek character presence (common symptom of broken Arabic font ToUnicode CMaps)
  const nonSpace = sample.replace(/\s+/g, '');
  if (!nonSpace) return false;
  const greekMatches = nonSpace.match(/[\u0370-\u03FF]/g)?.length ?? 0;
  return greekMatches >= 3 && greekMatches / nonSpace.length >= 0.08;
}

/**
 * Converts normalized positioned PDF/OCR tokens into ExtractedPdfPageTable entries
 * with RTL Arabic column/word ordering and automatic numeric totals.
 */
export function buildExtractedTablesFromTokens(
  tokens: PdfPositionedTextToken[],
  options: ExtractTableOptions = {}
): ExtractedPdfPageTable[] {
  if (tokens.length === 0) return [];
  const firstRowHeader = options.firstRowHeader ?? true;
  const xGapPt = options.xGapThreshold ?? 14;
  const colGapNorm = Math.max(0.008, Math.min(0.09, xGapPt / 595));

  const detected = detectTablesFromTokens(tokens, {
    direction: options.direction ?? 'auto',
    rowToleranceNorm: 0.014,
    colGapNorm,
  });

  if (detected.length > 0) {
    return detected.map((tbl) => {
      const maxCols = Math.max(1, ...tbl.rows.map((r) => r.length));
      const padded = tbl.rows.map((r) => Array.from({ length: maxCols }, (_, i) => r[i] ?? ''));
      const headers = firstRowHeader
        ? padded[0].map((h, i) => h || `Col ${i + 1}`)
        : Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);
      const dataRows = firstRowHeader ? padded.slice(1) : padded;
      const { numericColumns, columnTotals } = computeTableColumnTotals(dataRows, maxCols);
      return {
        pageNumber: tbl.pageNumber,
        headers,
        rows: dataRows,
        numericColumns,
        columnTotals,
        isRtl: tbl.isRtl,
      };
    });
  }

  // Fallback per-page grouping when rows have uneven cell counts
  const byPage = new Map<number, PdfPositionedTextToken[]>();
  for (const tok of tokens) {
    const arr = byPage.get(tok.pageNumber) ?? [];
    arr.push(tok);
    byPage.set(tok.pageNumber, arr);
  }

  const out: ExtractedPdfPageTable[] = [];
  for (const [pageNumber, pageTokens] of Array.from(byPage.entries()).sort((a, b) => a[0] - b[0])) {
    const pageIsRtl =
      options.direction === 'rtl'
        ? true
        : options.direction === 'ltr'
          ? false
          : containsArabicText(pageTokens.map((t) => t.str).join(' '));

    const ptTokens: PositionedTableToken[] = pageTokens.map((t) => ({
      str: t.str,
      x: t.x * 595,
      y: (1 - t.y) * 842,
      w: Math.max(2, t.width * 595),
    }));
    const rowGroups = groupTokensToRows(ptTokens, options.yTolerance ?? 5);
    const rawMatrix = rowGroups
      .map((rg) => splitRowIntoCells(rg, xGapPt, pageIsRtl))
      .filter((r) => r.length > 0);
    if (rawMatrix.length === 0) continue;

    const maxCols = Math.max(...rawMatrix.map((r) => r.length));
    const normalized = rawMatrix.map((r) => Array.from({ length: maxCols }, (_, i) => r[i] ?? ''));
    const headers = firstRowHeader
      ? normalized[0].map((h, i) => h || `Col ${i + 1}`)
      : Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);
    const dataRows = firstRowHeader ? normalized.slice(1) : normalized;
    const { numericColumns, columnTotals } = computeTableColumnTotals(dataRows, maxCols);

    out.push({
      pageNumber,
      headers,
      rows: dataRows,
      numericColumns,
      columnTotals,
      isRtl: pageIsRtl,
    });
  }

  return out;
}

export async function buildExcelFromPdfTables(
  pages: ExtractedPdfPageTable[],
  options: { splitByPage: boolean; includeTotalsRow: boolean; totalsLabel?: string }
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Image Solutions';
  wb.created = new Date();
  const totalsText = options.totalsLabel?.trim() || 'TOTAL';

  const styleHeader = (row: ExcelJS.Row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5B21B6' } };
  };

  const hasRtlInPages = pages.some(
    (p) =>
      p.isRtl ||
      p.headers.some((h) => containsArabicText(h)) ||
      p.rows.some((r) => r.some((c) => containsArabicText(c)))
  );

  if (options.splitByPage) {
    const usedNames = new Map<string, number>();
    pages.forEach((p) => {
      const baseName = `Page_${p.pageNumber}`;
      const seen = (usedNames.get(baseName) ?? 0) + 1;
      usedNames.set(baseName, seen);
      const sheetName = (seen === 1 ? baseName : `${baseName}_${seen}`).slice(0, 31);

      const ws = wb.addWorksheet(sheetName);
      const sheetRtl =
        Boolean(p.isRtl) ||
        p.headers.some((h) => containsArabicText(h)) ||
        p.rows.some((r) => r.some((c) => containsArabicText(c)));
      if (sheetRtl) {
        ws.views = [{ rightToLeft: true }];
      }

      styleHeader(ws.addRow(p.headers));
      p.rows.forEach((r) => {
        ws.addRow(r.map((val) => parseSmartNumber(val) ?? val));
      });
      if (options.includeTotalsRow && p.numericColumns.length > 0) {
        const totalsRow = p.headers.map((_, idx) =>
          idx === 0 && p.columnTotals[idx] === null ? totalsText : p.columnTotals[idx] ?? ''
        );
        const tr = ws.addRow(totalsRow);
        tr.font = { bold: true };
        tr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3E8FF' } };
      }
      ws.columns.forEach((col) => {
        col.width = 20;
      });
    });
  } else {
    const ws = wb.addWorksheet('All_Extracted_Tables');
    if (hasRtlInPages) {
      ws.views = [{ rightToLeft: true }];
    }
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
        const tr = ws.addRow([totalsText, ...columnTotals.map((t) => t ?? '')]);
        tr.font = { bold: true };
        tr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3E8FF' } };
      }
    }
    ws.columns.forEach((col) => {
      col.width = 20;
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
  return `\uFEFF${lines.join('\r\n')}`;
}

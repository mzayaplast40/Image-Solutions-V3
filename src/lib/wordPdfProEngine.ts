import JSZip from 'jszip';
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { containsArabicText, type PdfExtractedPageText } from './pdfExtractEngine.ts';
import type { OfficeConversionWarning } from './pdfOfficeEngine.ts';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export type WordPdfFidelityMode = 'flowing' | 'balanced' | 'exact-layout';
export type WordPdfOcrLangOption = 'auto' | 'ara+eng' | 'ara' | 'eng' | 'urd' | 'ara+eng+urd';
export type PdfPageSizePreset = 'A4' | 'Letter';
export type PageMarginsPreset = 'normal' | 'narrow' | 'wide';

export interface DocxToPdfProOptions {
  isRtl: boolean;
  documentTitle?: string;
  pageSize: PdfPageSizePreset;
  margins: PageMarginsPreset;
  includeHeader: boolean;
  headerText?: string;
  includeFooter: boolean;
  footerText?: string;
  includePageNumbers: boolean;
  pdfAMetadata: boolean;
}

export interface PdfRichTextToken {
  pageNumber: number;
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSizePt: number;
  fontName: string;
  fontFamily: string;
  isBold: boolean;
  isItalic: boolean;
  colorHex?: string;
  fromOcr?: boolean;
  confidence?: number;
}

export interface PdfRulingSegment {
  pageNumber: number;
  orientation: 'h' | 'v';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PdfExtractedImageAsset {
  id: string;
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  mimeType: 'image/png' | 'image/jpeg';
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  dataUrl?: string;
}

export interface FontMappingEntry {
  pdfFontName: string;
  mappedFont: string;
  matched: boolean;
  isArabicCompatible: boolean;
  reasonAr: string;
  reasonEn: string;
}

export type LayoutBlock =
  | {
      kind: 'heading';
      pageNumber: number;
      level: 1 | 2 | 3;
      text: string;
      isRtl: boolean;
      isUrdu: boolean;
      fontName: string;
      mappedFont: string;
      fontSizePt: number;
      x: number;
      y: number;
      width: number;
      height: number;
      columnIndex: number;
    }
  | {
      kind: 'paragraph';
      pageNumber: number;
      text: string;
      isRtl: boolean;
      isUrdu: boolean;
      fontName: string;
      mappedFont: string;
      fontSizePt: number;
      isBold: boolean;
      isItalic: boolean;
      x: number;
      y: number;
      width: number;
      height: number;
      columnIndex: number;
    }
  | {
      kind: 'list-item';
      pageNumber: number;
      ordered: boolean;
      marker: string;
      text: string;
      isRtl: boolean;
      isUrdu: boolean;
      fontName: string;
      mappedFont: string;
      fontSizePt: number;
      x: number;
      y: number;
      width: number;
      height: number;
      columnIndex: number;
    }
  | {
      kind: 'table';
      pageNumber: number;
      rows: string[][];
      isRtl: boolean;
      fromRulingLines: boolean;
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      kind: 'image';
      pageNumber: number;
      imageId: string;
      mimeType: 'image/png' | 'image/jpeg';
      widthPx: number;
      heightPx: number;
      x: number;
      y: number;
      width: number;
      height: number;
    };

export interface PageConversionQualityStats {
  pageNumber: number;
  textChars: number;
  blockCount: number;
  headingCount: number;
  listCount: number;
  tableCount: number;
  imageCount: number;
  columnCount: number;
  usedOcr: boolean;
  avgConfidence: number | null;
  detectedLanguage: 'ar' | 'ur' | 'en' | 'mixed';
}

export interface WordPdfConversionReport {
  fileName: string;
  direction: 'pdf-to-docx' | 'docx-to-pdf';
  fidelityMode?: WordPdfFidelityMode;
  generatedAtIso: string;
  pageCount: number;
  overallUsedOcr: boolean;
  avgOcrConfidence: number | null;
  columnPagesCount: number;
  detectedTablesCount: number;
  embeddedImagesCount: number;
  headerText: string | null;
  footerText: string | null;
  fontMappings: FontMappingEntry[];
  unmatchedFonts: string[];
  pageStats: PageConversionQualityStats[];
  warnings: OfficeConversionWarning[];
}

export interface ReconstructedDocument {
  pageCount: number;
  headerText: string | null;
  footerText: string | null;
  blocksByPage: Record<number, LayoutBlock[]>;
  allBlocks: LayoutBlock[];
  pageDimensionsPt: Record<number, { widthPt: number; heightPt: number }>;
  columnCountByPage: Record<number, number>;
  fontMappings: FontMappingEntry[];
  unmatchedFonts: string[];
  images: PdfExtractedImageAsset[];
}

const URDU_SPECIFIC_REGEX = /[\u0679\u067E\u0686\u0688\u0691\u0698\u06A9\u06AF\u06BA\u06BE\u06C1\u06C3\u06CC\u06D2]/;
const ARABIC_PRESENTATION_REGEX = /[\uFB50-\uFDFF\uFE70-\uFEFF]+/g;
const BULLET_PREFIX_REGEX = /^(?:[•●◦▪▫–—\-*]|\d+[.)]|[\u0660-\u0669]+[.)-]|[\u06F0-\u06F9]+[.)-])\s+/;
const ORDERED_PREFIX_REGEX = /^(?:\d+[\u002E\u0029]|[\u0660-\u0669]+[.\-)]|[\u06F0-\u06F9]+[.\-)])\s+/;

export function containsUrduChars(text: string): boolean {
  return URDU_SPECIFIC_REGEX.test(text);
}

/**
 * Converts legacy Arabic Presentation Forms A/B glyphs emitted by some PDFs into standard
 * logical Unicode Arabic characters so edited Word text connects and searches properly.
 */
export function normalizeArabicPresentationForms(text: string): string {
  if (!text) return '';
  return text.replace(ARABIC_PRESENTATION_REGEX, (seq) => seq.normalize('NFKC'));
}

export function cleanPdfTokenText(raw: string): string {
  return normalizeArabicPresentationForms(raw)
    .replace(/\u200F|\u200E|\u202A|\u202B|\u202C|\u202D|\u202E/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const KNOWN_FONT_MAPPINGS: Array<{
  pattern: RegExp;
  mappedFont: string;
  isArabicCompatible: boolean;
}> = [
  { pattern: /ibm[\s_-]*plex[\s_-]*sans[\s_-]*arabic|ibm[\s_-]*plex.*arabic/i, mappedFont: 'IBM Plex Sans Arabic', isArabicCompatible: true },
  { pattern: /amiri/i, mappedFont: 'Amiri', isArabicCompatible: true },
  { pattern: /cairo/i, mappedFont: 'Cairo', isArabicCompatible: true },
  { pattern: /noto[\s_-]*naskh/i, mappedFont: 'Noto Naskh Arabic', isArabicCompatible: true },
  { pattern: /noto[\s_-]*sans[\s_-]*arabic/i, mappedFont: 'Noto Sans Arabic', isArabicCompatible: true },
  { pattern: /jameel[\s_-]*noori|nastaliq|nafees/i, mappedFont: 'IBM Plex Sans Arabic', isArabicCompatible: true },
  { pattern: /tahoma/i, mappedFont: 'Tahoma', isArabicCompatible: true },
  { pattern: /traditional[\s_-]*arabic|simplified[\s_-]*arabic|arabic[\s_-]*typesetting|sakkal|majalla/i, mappedFont: 'IBM Plex Sans Arabic', isArabicCompatible: true },
  { pattern: /arial|helvetica|nimbus[\s_-]*sans/i, mappedFont: 'Liberation Sans', isArabicCompatible: true },
  { pattern: /calibri|carlito|segoe|inter|roboto|open[\s_-]*sans|noto[\s_-]*sans/i, mappedFont: 'Calibri', isArabicCompatible: true },
  { pattern: /times|georgia|cambria|garamond|serif/i, mappedFont: 'Liberation Serif', isArabicCompatible: false },
  { pattern: /courier|consolas|monaco|mono/i, mappedFont: 'Courier New', isArabicCompatible: false },
];

export function stripPdfFontSubsetPrefix(rawFontName: string): string {
  const cleaned = rawFontName.trim().replace(/^\/+/, '');
  return cleaned.replace(/^[A-Z]{6}\+/, '');
}

export function resolveFontMapping(
  rawPdfFontName: string,
  hasArabicOrUrdu: boolean
): FontMappingEntry {
  const cleanName = stripPdfFontSubsetPrefix(rawPdfFontName || 'Unknown');
  if (!cleanName || cleanName === 'Unknown' || /^g_d\d+_f\d+$/i.test(cleanName)) {
    const fallback = hasArabicOrUrdu ? 'IBM Plex Sans Arabic' : 'Calibri';
    return {
      pdfFontName: cleanName || 'Internal PDF Font',
      mappedFont: fallback,
      matched: false,
      isArabicCompatible: true,
      reasonAr: `اسم الخط الداخلي (${cleanName || 'غير مسمى'}) غير مضمّن كخط نظام، تم تعيين «${fallback}» كبديل متوافق.`,
      reasonEn: `Internal PDF font (${cleanName || 'unnamed'}) could not be matched directly; substituted with "${fallback}".`,
    };
  }

  for (const rule of KNOWN_FONT_MAPPINGS) {
    if (rule.pattern.test(cleanName)) {
      const mapped = hasArabicOrUrdu && !rule.isArabicCompatible ? 'IBM Plex Sans Arabic' : rule.mappedFont;
      return {
        pdfFontName: cleanName,
        mappedFont: mapped,
        matched: true,
        isArabicCompatible: true,
        reasonAr: `تطابق مباشر مع عائلة «${mapped}».`,
        reasonEn: `Direct family match mapped to "${mapped}".`,
      };
    }
  }

  const fallback = hasArabicOrUrdu ? 'IBM Plex Sans Arabic' : 'Calibri';
  return {
    pdfFontName: cleanName,
    mappedFont: fallback,
    matched: false,
    isArabicCompatible: true,
    reasonAr: `الخط «${cleanName}» غير متوفر محليًا؛ تم استبداله بـ «${fallback}».`,
    reasonEn: `Font "${cleanName}" is not bundled locally; substituted with "${fallback}".`,
  };
}

interface LineCluster {
  pageNumber: number;
  avgY: number;
  minY: number;
  maxY: number;
  minX: number;
  maxX: number;
  fontSizePt: number;
  isBold: boolean;
  isItalic: boolean;
  fontName: string;
  text: string;
  isRtl: boolean;
  isUrdu: boolean;
  tokens: PdfRichTextToken[];
}

function buildLineFromTokens(pageNumber: number, items: PdfRichTextToken[]): LineCluster {
  const sampleText = items.map((t) => cleanPdfTokenText(t.str)).join(' ');
  const isRtl = containsArabicText(sampleText);
  const isUrdu = containsUrduChars(sampleText);
  const ordered = [...items].sort((a, b) => (isRtl ? b.x - a.x : a.x - b.x));

  const joinedParts: string[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const cur = ordered[i];
    const clean = cleanPdfTokenText(cur.str);
    if (!clean) continue;
    joinedParts.push(clean);
  }
  const text = joinedParts.join(' ').replace(/\s+/g, ' ').trim();

  const avgY = items.reduce((s, it) => s + it.y, 0) / Math.max(1, items.length);
  const minY = Math.min(...items.map((it) => it.y));
  const maxY = Math.max(...items.map((it) => it.y + it.height));
  const minX = Math.min(...items.map((it) => it.x));
  const maxX = Math.max(...items.map((it) => it.x + it.width));
  const fontSizePt =
    items.reduce((s, it) => s + it.fontSizePt, 0) / Math.max(1, items.length);
  const boldChars = items
    .filter((i) => i.isBold)
    .reduce((s, i) => s + i.str.trim().length, 0);
  const totalChars = items.reduce((s, i) => s + i.str.trim().length, 0);
  const isBold = boldChars > totalChars * 0.45;
  const isItalic = items.some((i) => i.isItalic);
  const fontName = items[0]?.fontFamily || items[0]?.fontName || 'Unknown';

  return {
    pageNumber,
    avgY,
    minY,
    maxY,
    minX,
    maxX,
    fontSizePt,
    isBold,
    isItalic,
    fontName,
    text,
    isRtl,
    isUrdu,
    tokens: ordered,
  };
}

function detectTableFromRulings(
  pageNumber: number,
  pageTokens: PdfRichTextToken[],
  rulings: PdfRulingSegment[]
): Array<{ rows: string[][]; isRtl: boolean; x: number; y: number; width: number; height: number; tokenSet: Set<PdfRichTextToken> }> {
  if (rulings.length < 4 || pageTokens.length === 0) return [];
  const horiz = rulings
    .filter((r) => r.orientation === 'h' && Math.abs(r.x2 - r.x1) >= 0.08)
    .sort((a, b) => a.y1 - b.y1);
  const vert = rulings
    .filter((r) => r.orientation === 'v' && Math.abs(r.y2 - r.y1) >= 0.05)
    .sort((a, b) => a.x1 - b.x1);

  if (horiz.length < 3 || vert.length < 3) return [];

  // Cluster unique Y positions of horizontal lines and X positions of vertical lines
  const clusterScalar = (vals: number[], tol: number): number[] => {
    const out: number[] = [];
    for (const v of vals) {
      const existing = out.find((u) => Math.abs(u - v) <= tol);
      if (existing === undefined) out.push(v);
    }
    return out.sort((a, b) => a - b);
  };

  const yEdges = clusterScalar(horiz.map((h) => h.y1), 0.008);
  const xEdges = clusterScalar(vert.map((v) => v.x1), 0.008);

  if (yEdges.length < 3 || xEdges.length < 3) return [];

  const minX = xEdges[0];
  const maxX = xEdges[xEdges.length - 1];
  const minY = yEdges[0];
  const maxY = yEdges[yEdges.length - 1];

  const tokenSet = new Set<PdfRichTextToken>();
  const rows: string[][] = [];

  for (let r = 0; r < yEdges.length - 1; r++) {
    const ry0 = yEdges[r];
    const ry1 = yEdges[r + 1];
    if (ry1 - ry0 < 0.008) continue;
    const rowCells: string[] = [];
    for (let c = 0; c < xEdges.length - 1; c++) {
      const cx0 = xEdges[c];
      const cx1 = xEdges[c + 1];
      const cellTokens = pageTokens.filter((t) => {
        const mx = t.x + t.width * 0.5;
        const my = t.y + t.height * 0.5;
        return mx >= cx0 - 0.004 && mx <= cx1 + 0.004 && my >= ry0 - 0.004 && my <= ry1 + 0.004;
      });
      cellTokens.forEach((t) => tokenSet.add(t));
      const line = buildLineFromTokens(pageNumber, cellTokens);
      rowCells.push(line.text);
    }
    if (rowCells.some((c) => c.length > 0)) {
      rows.push(rowCells);
    }
  }

  if (rows.length < 2 || tokenSet.size === 0) return [];
  const sampleAll = rows.flat().join(' ');
  const isRtl = containsArabicText(sampleAll);
  const normalizedRows = isRtl ? rows.map((r) => [...r].reverse()) : rows;

  return [
    {
      rows: normalizedRows,
      isRtl,
      x: minX,
      y: minY,
      width: Math.max(0.1, maxX - minX),
      height: Math.max(0.04, maxY - minY),
      tokenSet,
    },
  ];
}

function detectClusterTablesOnPage(
  pageNumber: number,
  remainingTokens: PdfRichTextToken[]
): Array<{ rows: string[][]; isRtl: boolean; x: number; y: number; width: number; height: number; tokenSet: Set<PdfRichTextToken> }> {
  if (remainingTokens.length < 6) return [];

  const rowTol = 0.013;
  const colGapTol = 0.032;
  const sorted = [...remainingTokens].sort((a, b) => a.y - b.y || a.x - b.x);
  const rowGroups: Array<{ avgY: number; items: PdfRichTextToken[] }> = [];

  for (const tok of sorted) {
    const existing = rowGroups.find((r) => Math.abs(r.avgY - tok.y) <= rowTol);
    if (existing) {
      existing.items.push(tok);
      existing.avgY = existing.items.reduce((s, i) => s + i.y, 0) / existing.items.length;
    } else {
      rowGroups.push({ avgY: tok.y, items: [tok] });
    }
  }

  const splitRowIntoCells = (items: PdfRichTextToken[]): Array<{ x0: number; x1: number; text: string }> => {
    const xs = [...items].sort((a, b) => a.x - b.x);
    const cells: PdfRichTextToken[][] = [];
    for (const item of xs) {
      const last = cells[cells.length - 1];
      if (!last) {
        cells.push([item]);
        continue;
      }
      const prevEnd = Math.max(...last.map((k) => k.x + k.width));
      if (item.x - prevEnd > colGapTol) {
        cells.push([item]);
      } else {
        last.push(item);
      }
    }
    return cells.map((c) => {
      const line = buildLineFromTokens(pageNumber, c);
      return {
        x0: Math.min(...c.map((i) => i.x)),
        x1: Math.max(...c.map((i) => i.x + i.width)),
        text: line.text,
      };
    });
  };

  // Find contiguous runs of rows that each split into >= 2 well-separated columns (max colCount <= 8)
  const out: Array<{ rows: string[][]; isRtl: boolean; x: number; y: number; width: number; height: number; tokenSet: Set<PdfRichTextToken> }> = [];
  let runStart = -1;
  let runRows: Array<{ group: { avgY: number; items: PdfRichTextToken[] }; cells: Array<{ x0: number; x1: number; text: string }> }> = [];

  const flushRun = () => {
    if (runRows.length >= 2) {
      const targetCols = runRows.reduce((mx, r) => Math.max(mx, r.cells.length), 0);
      // Verify aligned multi-column structure (not just 2-column prose blocks with super long cells)
      const avgCellLen =
        runRows.flatMap((r) => r.cells).reduce((s, c) => s + c.text.length, 0) /
        Math.max(1, runRows.flatMap((r) => r.cells).length);
      const hasListMarkers = runRows.some((r) =>
        r.cells.some((c) => BULLET_PREFIX_REGEX.test(c.text))
      );
      const maxColSpanWidth = Math.max(
        0,
        ...runRows.flatMap((r) => r.cells.map((c) => c.x1 - c.x0))
      );
      const looksLikeTable =
        targetCols >= 2 &&
        targetCols <= 9 &&
        !hasListMarkers &&
        (targetCols >= 3 || (avgCellLen <= 26 && maxColSpanWidth <= 0.32));

      if (looksLikeTable) {
        const tokenSet = new Set<PdfRichTextToken>();
        runRows.forEach((r) => r.group.items.forEach((i) => tokenSet.add(i)));
        const allItems = Array.from(tokenSet);
        const sampleAll = runRows.flatMap((r) => r.cells.map((c) => c.text)).join(' ');
        const isRtl = containsArabicText(sampleAll);
        const paddedRows = runRows.map((r) => {
          const arr = r.cells.map((c) => c.text);
          while (arr.length < targetCols) arr.push('');
          return isRtl ? [...arr].reverse() : arr;
        });
        const x0 = Math.min(...allItems.map((i) => i.x));
        const y0 = Math.min(...allItems.map((i) => i.y));
        const x1 = Math.max(...allItems.map((i) => i.x + i.width));
        const y1 = Math.max(...allItems.map((i) => i.y + i.height));
        out.push({
          rows: paddedRows,
          isRtl,
          x: x0,
          y: y0,
          width: Math.max(0.1, x1 - x0),
          height: Math.max(0.03, y1 - y0),
          tokenSet,
        });
      }
    }
    runStart = -1;
    runRows = [];
  };

  rowGroups.forEach((grp, idx) => {
    const cells = splitRowIntoCells(grp.items);
    const prevY = runRows.length > 0 ? runRows[runRows.length - 1].group.avgY : grp.avgY;
    const verticalOk = grp.avgY - prevY <= 0.065;
    if (cells.length >= 2 && verticalOk) {
      if (runStart === -1) runStart = idx;
      runRows.push({ group: grp, cells });
    } else {
      flushRun();
    }
  });
  flushRun();

  return out;
}

function detectTwoColumnSplit(lines: LineCluster[]): number | null {
  if (lines.length < 6) return null;
  const candidateMidpoints = [0.45, 0.48, 0.5, 0.52, 0.55];
  for (const splitX of candidateMidpoints) {
    let leftOnly = 0;
    let rightOnly = 0;
    let spanning = 0;
    for (const ln of lines) {
      if (ln.maxX <= splitX - 0.012) leftOnly += 1;
      else if (ln.minX >= splitX + 0.012) rightOnly += 1;
      else spanning += 1;
    }
    if (leftOnly >= 3 && rightOnly >= 3 && spanning <= Math.floor(lines.length * 0.28)) {
      return splitX;
    }
  }
  return null;
}

/**
 * Full layout-aware reconstruction engine converting raw PDF tokens, ruling segments,
 * and extracted page images into structured semantic blocks (headings, paragraphs, lists,
 * multi-column flows, tables, headers/footers, and font mappings).
 */
export function reconstructPdfLayout(params: {
  pageCount: number;
  tokensByPage: Record<number, PdfRichTextToken[]>;
  rulingsByPage?: Record<number, PdfRulingSegment[]>;
  imagesByPage?: Record<number, PdfExtractedImageAsset[]>;
  pageDimensionsPt?: Record<number, { widthPt: number; heightPt: number }>;
  forceRtl?: boolean;
}): ReconstructedDocument {
  const pageCount = Math.max(1, params.pageCount);
  const blocksByPage: Record<number, LayoutBlock[]> = {};
  const allBlocks: LayoutBlock[] = [];
  const columnCountByPage: Record<number, number> = {};
  const pageDimensionsPt = params.pageDimensionsPt ?? {};
  const fontMapCache = new Map<string, FontMappingEntry>();

  const recordFont = (fontName: string, isArabic: boolean): FontMappingEntry => {
    const clean = stripPdfFontSubsetPrefix(fontName || 'Unknown') || 'Unknown';
    const key = `${clean}::${isArabic ? 'ar' : 'en'}`;
    const cached = fontMapCache.get(key);
    if (cached) return cached;
    const entry = resolveFontMapping(fontName, isArabic);
    fontMapCache.set(key, entry);
    return entry;
  };

  // Detect repeating headers/footers when >= 2 pages exist
  let headerText: string | null = null;
  let footerText: string | null = null;
  const headerBandSignatures = new Map<string, number>();
  const footerBandSignatures = new Map<string, number>();

  if (pageCount >= 2) {
    for (let p = 1; p <= pageCount; p++) {
      const toks = params.tokensByPage[p] ?? [];
      const topToks = toks.filter((t) => t.y < 0.085);
      const botToks = toks.filter((t) => t.y > 0.905);
      if (topToks.length > 0) {
        const sig = buildLineFromTokens(p, topToks).text.replace(/\d+/g, '#');
        if (sig.length >= 3 && sig.length <= 120) {
          headerBandSignatures.set(sig, (headerBandSignatures.get(sig) ?? 0) + 1);
        }
      }
      if (botToks.length > 0) {
        const sig = buildLineFromTokens(p, botToks).text.replace(/\d+/g, '#');
        if (sig.length >= 1 && sig.length <= 120) {
          footerBandSignatures.set(sig, (footerBandSignatures.get(sig) ?? 0) + 1);
        }
      }
    }
    const topMatch = Array.from(headerBandSignatures.entries()).find(([, cnt]) => cnt >= 2);
    if (topMatch) headerText = topMatch[0].replace(/#/g, '').trim() || topMatch[0];
    const botMatch = Array.from(footerBandSignatures.entries()).find(([, cnt]) => cnt >= 2);
    if (botMatch) footerText = botMatch[0].replace(/#/g, '').trim() || 'Page';
  }

  // Estimate document median body font size across all tokens
  const allFontSizes = Object.values(params.tokensByPage)
    .flat()
    .map((t) => t.fontSizePt)
    .filter((s) => s >= 6 && s <= 60)
    .sort((a, b) => a - b);
  const bodyFontPt =
    allFontSizes.length > 0
      ? allFontSizes[Math.floor(allFontSizes.length * 0.5)]
      : 11;

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    const rawPageTokens = (params.tokensByPage[pageNumber] ?? []).filter(
      (t) => cleanPdfTokenText(t.str).length > 0
    );

    // Exclude repeating header/footer bands if detected across multiple pages
    const pageTokens = rawPageTokens.filter((t) => {
      if (headerText && t.y < 0.085) return false;
      if (footerText && t.y > 0.905) return false;
      return true;
    });

    const rulings = params.rulingsByPage?.[pageNumber] ?? [];
    const consumed = new Set<PdfRichTextToken>();
    const pageBlocks: LayoutBlock[] = [];

    // 1. Ruling-line tables first
    const rulingTables = detectTableFromRulings(pageNumber, pageTokens, rulings);
    for (const rt of rulingTables) {
      rt.tokenSet.forEach((t) => consumed.add(t));
      pageBlocks.push({
        kind: 'table',
        pageNumber,
        rows: rt.rows,
        isRtl: Boolean(params.forceRtl || rt.isRtl),
        fromRulingLines: true,
        x: rt.x,
        y: rt.y,
        width: rt.width,
        height: rt.height,
      });
    }

    // 2. Aligned cluster tables on remaining tokens
    const nonRulingTokens = pageTokens.filter((t) => !consumed.has(t));
    const clusterTables = detectClusterTablesOnPage(pageNumber, nonRulingTokens);
    for (const ct of clusterTables) {
      ct.tokenSet.forEach((t) => consumed.add(t));
      pageBlocks.push({
        kind: 'table',
        pageNumber,
        rows: ct.rows,
        isRtl: Boolean(params.forceRtl || ct.isRtl),
        fromRulingLines: false,
        x: ct.x,
        y: ct.y,
        width: ct.width,
        height: ct.height,
      });
    }

    // 3. Remaining prose tokens -> line clusters split across wide column gutters
    const proseTokens = pageTokens.filter((t) => !consumed.has(t));
    const lineGroups: Array<{ avgY: number; items: PdfRichTextToken[] }> = [];
    for (const tok of [...proseTokens].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const target = lineGroups.find((lg) => Math.abs(lg.avgY - tok.y) <= 0.011);
      if (target) {
        target.items.push(tok);
        target.avgY = target.items.reduce((s, it) => s + it.y, 0) / target.items.length;
      } else {
        lineGroups.push({ avgY: tok.y, items: [tok] });
      }
    }

    const splitLineByGutter = (items: PdfRichTextToken[]): PdfRichTextToken[][] => {
      const xs = [...items].sort((a, b) => a.x - b.x);
      const segments: PdfRichTextToken[][] = [];
      for (const item of xs) {
        const curSeg = segments[segments.length - 1];
        if (!curSeg) {
          segments.push([item]);
          continue;
        }
        const prevEnd = Math.max(...curSeg.map((k) => k.x + k.width));
        if (item.x - prevEnd > 0.045) {
          segments.push([item]);
        } else {
          curSeg.push(item);
        }
      }
      return segments;
    };

    const lines = lineGroups
      .flatMap((lg) => splitLineByGutter(lg.items))
      .map((seg) => buildLineFromTokens(pageNumber, seg))
      .filter((ln) => ln.text.length > 0);

    // 4. Multi-column detection & reading-order sort
    const colSplitX = detectTwoColumnSplit(lines);
    const pageHasRtl = Boolean(params.forceRtl || lines.some((l) => l.isRtl));
    columnCountByPage[pageNumber] = colSplitX !== null ? 2 : 1;

    const bucketedLines: Array<{ colIdx: number; items: LineCluster[] }> = [];
    if (colSplitX !== null) {
      const fullWidthTop = lines.filter(
        (ln) => ln.minX < colSplitX - 0.01 && ln.maxX > colSplitX + 0.01 && ln.avgY < 0.3
      );
      const colLeft = lines.filter(
        (ln) => !fullWidthTop.includes(ln) && (ln.minX + ln.maxX) * 0.5 < colSplitX
      );
      const colRight = lines.filter(
        (ln) => !fullWidthTop.includes(ln) && (ln.minX + ln.maxX) * 0.5 >= colSplitX
      );
      if (fullWidthTop.length > 0) bucketedLines.push({ colIdx: 0, items: fullWidthTop });
      if (pageHasRtl) {
        if (colRight.length > 0) bucketedLines.push({ colIdx: 0, items: colRight });
        if (colLeft.length > 0) bucketedLines.push({ colIdx: 1, items: colLeft });
      } else {
        if (colLeft.length > 0) bucketedLines.push({ colIdx: 0, items: colLeft });
        if (colRight.length > 0) bucketedLines.push({ colIdx: 1, items: colRight });
      }
    } else {
      bucketedLines.push({ colIdx: 0, items: lines });
    }

    // 5. Group consecutive lines into headings, lists, and paragraphs
    for (const bucket of bucketedLines) {
      let currentParaLines: LineCluster[] = [];

      const flushPara = () => {
        if (currentParaLines.length === 0) return;
        const first = currentParaLines[0];
        const joinedText = currentParaLines.map((l) => l.text).join(' ').replace(/\s+/g, ' ').trim();
        const isRtl = Boolean(params.forceRtl || containsArabicText(joinedText));
        const isUrdu = containsUrduChars(joinedText);
        const avgFontSize =
          currentParaLines.reduce((s, l) => s + l.fontSizePt, 0) / currentParaLines.length;
        const isBold = currentParaLines.every((l) => l.isBold);
        const isItalic = currentParaLines.some((l) => l.isItalic);
        const mapping = recordFont(first.fontName, isRtl || isUrdu);

        const minX = Math.min(...currentParaLines.map((l) => l.minX));
        const maxX = Math.max(...currentParaLines.map((l) => l.maxX));
        const minY = Math.min(...currentParaLines.map((l) => l.minY));
        const maxY = Math.max(...currentParaLines.map((l) => l.maxY));

        const isHeadingSize = avgFontSize >= bodyFontPt * 1.22;
        const isHeadingBoldShort =
          isBold && avgFontSize >= bodyFontPt * 1.04 && joinedText.length <= 110 && currentParaLines.length <= 2;

        if (isHeadingSize || isHeadingBoldShort) {
          const level: 1 | 2 | 3 =
            avgFontSize >= bodyFontPt * 1.48 ? 1 : avgFontSize >= bodyFontPt * 1.22 ? 2 : 3;
          pageBlocks.push({
            kind: 'heading',
            pageNumber,
            level,
            text: joinedText,
            isRtl,
            isUrdu,
            fontName: mapping.pdfFontName,
            mappedFont: mapping.mappedFont,
            fontSizePt: avgFontSize,
            x: minX,
            y: minY,
            width: Math.max(0.08, maxX - minX),
            height: Math.max(0.02, maxY - minY),
            columnIndex: bucket.colIdx,
          });
        } else {
          pageBlocks.push({
            kind: 'paragraph',
            pageNumber,
            text: joinedText,
            isRtl,
            isUrdu,
            fontName: mapping.pdfFontName,
            mappedFont: mapping.mappedFont,
            fontSizePt: avgFontSize,
            isBold,
            isItalic,
            x: minX,
            y: minY,
            width: Math.max(0.08, maxX - minX),
            height: Math.max(0.02, maxY - minY),
            columnIndex: bucket.colIdx,
          });
        }
        currentParaLines = [];
      };

      for (const ln of bucket.items) {
        const listMatch = BULLET_PREFIX_REGEX.exec(ln.text);
        if (listMatch) {
          flushPara();
          const ordered = ORDERED_PREFIX_REGEX.test(ln.text);
          const marker = listMatch[0].trim();
          const cleanBody = ln.text.slice(listMatch[0].length).trim();
          const isRtl = Boolean(params.forceRtl || ln.isRtl);
          const mapping = recordFont(ln.fontName, isRtl || ln.isUrdu);
          pageBlocks.push({
            kind: 'list-item',
            pageNumber,
            ordered,
            marker,
            text: cleanBody || ln.text,
            isRtl,
            isUrdu: ln.isUrdu,
            fontName: mapping.pdfFontName,
            mappedFont: mapping.mappedFont,
            fontSizePt: ln.fontSizePt,
            x: ln.minX,
            y: ln.minY,
            width: Math.max(0.08, ln.maxX - ln.minX),
            height: Math.max(0.02, ln.maxY - ln.minY),
            columnIndex: bucket.colIdx,
          });
          continue;
        }

        if (currentParaLines.length === 0) {
          currentParaLines.push(ln);
          continue;
        }

        const prev = currentParaLines[currentParaLines.length - 1];
        const yGap = ln.minY - prev.maxY;
        const avgH = Math.max(0.012, prev.maxY - prev.minY);
        const fontShift = Math.abs(ln.fontSizePt - prev.fontSizePt) > 1.8;
        const headingBoundary =
          (prev.isBold !== ln.isBold && prev.fontSizePt >= bodyFontPt * 1.1) ||
          ln.fontSizePt >= bodyFontPt * 1.22;

        if (yGap > avgH * 1.45 || yGap < -0.02 || fontShift || headingBoundary) {
          flushPara();
        }
        currentParaLines.push(ln);
      }
      flushPara();
    }

    // 6. Interleave extracted page images
    const pageImages = params.imagesByPage?.[pageNumber] ?? [];
    for (const img of pageImages) {
      pageBlocks.push({
        kind: 'image',
        pageNumber,
        imageId: img.id,
        mimeType: img.mimeType,
        widthPx: img.widthPx,
        heightPx: img.heightPx,
        x: img.x,
        y: img.y,
        width: img.width,
        height: img.height,
      });
    }

    // Sort page blocks cleanly by column order (for 2-column prose), else vertical reading order
    pageBlocks.sort((a, b) => {
      const colA = 'columnIndex' in a ? a.columnIndex : 0;
      const colB = 'columnIndex' in b ? b.columnIndex : 0;
      if (colSplitX !== null && colA !== colB) return colA - colB;
      return a.y - b.y || a.x - b.x;
    });

    blocksByPage[pageNumber] = pageBlocks;
    allBlocks.push(...pageBlocks);
  }

  const fontMappings = Array.from(fontMapCache.values());
  const unmatchedFonts = Array.from(
    new Set(fontMappings.filter((f) => !f.matched).map((f) => f.pdfFontName))
  );
  const allImages = Object.values(params.imagesByPage ?? {}).flat();

  return {
    pageCount,
    headerText,
    footerText,
    blocksByPage,
    allBlocks,
    pageDimensionsPt,
    columnCountByPage,
    fontMappings,
    unmatchedFonts,
    images: allImages,
  };
}

/**
 * Generates an editable OOXML (.docx) package using JSZip across 3 fidelity modes:
 * - `flowing`: semantic headings, paragraphs, lists & tables (optimal for editing)
 * - `balanced`: preserves columns, spacing, headers/footers & inline images
 * - `exact-layout`: adds `<w:framePr>` positioned page frames from original coordinates
 */
export async function buildLayoutAwareDocx(params: {
  reconstructed: ReconstructedDocument;
  fidelityMode: WordPdfFidelityMode;
  docTitle?: string;
  forceRtl?: boolean;
}): Promise<Uint8Array> {
  const { reconstructed, fidelityMode } = params;
  const zip = new JSZip();
  const relsEntries: string[] = [];
  let nextRelNum = 1;

  const allocRel = (typeUri: string, target: string): string => {
    const id = `rId${nextRelNum++}`;
    relsEntries.push(`<Relationship Id="${id}" Type="${typeUri}" Target="${escapeXml(target)}"/>`);
    return id;
  };

  // Fixed style/header/footer relationships
  allocRel(
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles',
    'styles.xml'
  );

  let headerRelId: string | null = null;
  let footerRelId: string | null = null;
  const includeHeaderFooter = fidelityMode !== 'flowing';

  if (includeHeaderFooter && reconstructed.headerText) {
    headerRelId = allocRel(
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header',
      'header1.xml'
    );
  }
  if (includeHeaderFooter) {
    footerRelId = allocRel(
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer',
      'footer1.xml'
    );
  }

  // Embed extracted images in word/media/*
  const imageRelMap = new Map<string, string>();
  const usedExtensions = new Set<string>();
  let imgCounter = 1;

  for (const img of reconstructed.images) {
    const ext = img.mimeType === 'image/jpeg' ? 'jpg' : 'png';
    usedExtensions.add(ext);
    const mediaPath = `media/image${imgCounter++}.${ext}`;
    zip.file(`word/${mediaPath}`, img.bytes);
    const rId = allocRel(
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
      mediaPath
    );
    imageRelMap.set(img.id, rId);
  }

  const buildDrawingParagraph = (
    block: Extract<LayoutBlock, { kind: 'image' }>,
    relId: string,
    pageWTwips: number,
    pageHTwips: number
  ): string => {
    const targetWPt = Math.max(72, Math.min(440, block.width * 595));
    const aspect = block.heightPx > 0 ? block.widthPx / block.heightPx : block.width / Math.max(0.05, block.height);
    const targetHPt = Math.max(48, Math.min(540, targetWPt / Math.max(0.2, aspect)));
    const cx = Math.round(targetWPt * 12700);
    const cy = Math.round(targetHPt * 12700);
    const frameXml =
      fidelityMode === 'exact-layout'
        ? `<w:framePr w:w="${Math.max(1200, Math.round(block.width * pageWTwips))}" w:h="${Math.max(900, Math.round(block.height * pageHTwips))}" w:wrap="around" w:hAnchor="page" w:vAnchor="page" w:x="${Math.round(block.x * pageWTwips)}" w:y="${Math.round(block.y * pageHTwips)}"/>`
        : '';

    return `<w:p><w:pPr>${frameXml}<w:jc w:val="center"/><w:spacing w:before="120" w:after="120"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${imgCounter++}" name="Picture"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="Image"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };

  const makeRunProps = (opts: {
    fontName: string;
    sizeHalfPt: number;
    bold?: boolean;
    italic?: boolean;
    isRtl: boolean;
    isUrdu?: boolean;
    colorHex?: string;
  }): string => {
    const langCode = opts.isUrdu ? 'ur-PK' : opts.isRtl ? 'ar-SA' : 'en-US';
    const fontEsc = escapeXml(opts.fontName);
    return `<w:rPr><w:rFonts w:ascii="${fontEsc}" w:hAnsi="${fontEsc}" w:cs="${fontEsc}"/>${
      opts.bold ? '<w:b/><w:bCs/>' : ''
    }${opts.italic ? '<w:i/><w:iCs/>' : ''}${opts.isRtl ? '<w:rtl/>' : ''}<w:sz w:val="${Math.round(
      opts.sizeHalfPt
    )}"/><w:szCs w:val="${Math.round(opts.sizeHalfPt)}"/>${
      opts.colorHex ? `<w:color w:val="${opts.colorHex}"/>` : ''
    }<w:lang w:val="en-US" w:bidi="${langCode}"/></w:rPr>`;
  };

  const makeFramePr = (
    b: { x: number; y: number; width: number; height: number },
    pageWTwips: number,
    pageHTwips: number
  ): string => {
    if (fidelityMode !== 'exact-layout') return '';
    const xTw = Math.max(360, Math.round(b.x * pageWTwips));
    const yTw = Math.max(360, Math.round(b.y * pageHTwips));
    const wTw = Math.max(1440, Math.round(Math.min(0.9, Math.max(0.15, b.width + 0.04)) * pageWTwips));
    return `<w:framePr w:w="${wTw}" w:hRule="auto" w:wrap="around" w:hAnchor="page" w:vAnchor="page" w:x="${xTw}" w:y="${yTw}"/>`;
  };

  const bodyElements: string[] = [];

  for (let p = 1; p <= reconstructed.pageCount; p++) {
    const dims = reconstructed.pageDimensionsPt[p] ?? { widthPt: 595.28, heightPt: 841.89 };
    const pageWTwips = Math.round(dims.widthPt * 20);
    const pageHTwips = Math.round(dims.heightPt * 20);
    const blocks = reconstructed.blocksByPage[p] ?? [];
    const pageColCount = reconstructed.columnCountByPage[p] ?? 1;

    for (const block of blocks) {
      if (block.kind === 'heading') {
        const rtl = Boolean(params.forceRtl || block.isRtl);
        const halfPt = Math.max(24, Math.min(44, Math.round(block.fontSizePt * 2)));
        const styleId = `Heading${block.level}`;
        const pPr = `<w:pPr><w:pStyle w:val="${styleId}"/>${makeFramePr(
          block,
          pageWTwips,
          pageHTwips
        )}${rtl ? '<w:bidi/><w:jc w:val="right"/>' : ''}<w:keepNext/><w:spacing w:before="180" w:after="100"/></w:pPr>`;
        const rPr = makeRunProps({
          fontName: block.mappedFont,
          sizeHalfPt: halfPt,
          bold: true,
          isRtl: rtl,
          isUrdu: block.isUrdu,
          colorHex: '1E1B4B',
        });
        bodyElements.push(
          `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(block.text)}</w:t></w:r></w:p>`
        );
      } else if (block.kind === 'list-item') {
        const rtl = Boolean(params.forceRtl || block.isRtl);
        const halfPt = Math.max(18, Math.min(32, Math.round(block.fontSizePt * 2)));
        const prefix = block.ordered ? `${block.marker} ` : '• ';
        const indXml = rtl
          ? '<w:ind w:right="420" w:hanging="240"/>'
          : '<w:ind w:left="420" w:hanging="240"/>';
        const pPr = `<w:pPr><w:pStyle w:val="ListParagraph"/>${makeFramePr(
          block,
          pageWTwips,
          pageHTwips
        )}${rtl ? '<w:bidi/><w:jc w:val="right"/>' : ''}${fidelityMode !== 'flowing' ? indXml : ''}<w:spacing w:after="80"/></w:pPr>`;
        const rPr = makeRunProps({
          fontName: block.mappedFont,
          sizeHalfPt: halfPt,
          isRtl: rtl,
          isUrdu: block.isUrdu,
        });
        bodyElements.push(
          `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(prefix + block.text)}</w:t></w:r></w:p>`
        );
      } else if (block.kind === 'paragraph') {
        const rtl = Boolean(params.forceRtl || block.isRtl);
        const halfPt = Math.max(18, Math.min(36, Math.round(block.fontSizePt * 2)));
        const pPr = `<w:pPr>${makeFramePr(block, pageWTwips, pageHTwips)}${
          rtl ? '<w:bidi/><w:jc w:val="right"/>' : ''
        }<w:spacing w:after="110" w:line="276" w:lineRule="auto"/></w:pPr>`;
        const rPr = makeRunProps({
          fontName: block.mappedFont,
          sizeHalfPt: halfPt,
          bold: block.isBold,
          italic: block.isItalic,
          isRtl: rtl,
          isUrdu: block.isUrdu,
        });
        bodyElements.push(
          `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(block.text)}</w:t></w:r></w:p>`
        );
      } else if (block.kind === 'table') {
        const colsCount = Math.max(1, ...block.rows.map((r) => r.length));
        const usableTwips = Math.max(4000, pageWTwips - 1800);
        const colW = Math.floor(usableTwips / colsCount);
        const gridCols = Array.from({ length: colsCount }, () => `<w:gridCol w:w="${colW}"/>`).join('');

        const rowsXml = block.rows
          .map((row, rIdx) => {
            const cellsXml = Array.from({ length: colsCount }, (_, cIdx) => {
              const rawCell = row[cIdx] ?? '';
              const cellRtl = Boolean(params.forceRtl || block.isRtl || containsArabicText(rawCell));
              const cellUrdu = containsUrduChars(rawCell);
              const shd = rIdx === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="EDE9FE"/>' : '';
              const rPr = makeRunProps({
                fontName: cellRtl ? 'IBM Plex Sans Arabic' : 'Calibri',
                sizeHalfPt: 20,
                bold: rIdx === 0,
                isRtl: cellRtl,
                isUrdu: cellUrdu,
              });
              return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${shd}</w:tcPr><w:p><w:pPr>${
                cellRtl ? '<w:bidi/><w:jc w:val="right"/>' : ''
              }<w:spacing w:before="40" w:after="40"/></w:pPr><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(
                rawCell
              )}</w:t></w:r></w:p></w:tc>`;
            }).join('');
            return `<w:tr>${cellsXml}</w:tr>`;
          })
          .join('');

        bodyElements.push(
          `<w:tbl><w:tblPr><w:tblW w:w="${usableTwips}" w:type="dxa"/>${
            block.isRtl ? '<w:bidiVisual/>' : ''
          }<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders></w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml}</w:tbl><w:p><w:pPr><w:spacing w:after="80"/></w:pPr></w:p>`
        );
      } else if (block.kind === 'image') {
        const relId = imageRelMap.get(block.imageId);
        if (relId) {
          bodyElements.push(buildDrawingParagraph(block, relId, pageWTwips, pageHTwips));
        }
      }
    }

    if (p < reconstructed.pageCount && fidelityMode !== 'flowing') {
      // Section break when columns change, otherwise explicit page break
      const colsXml =
        fidelityMode === 'balanced' && pageColCount > 1
          ? `<w:cols w:num="${pageColCount}" w:space="480"/>`
          : '';
      bodyElements.push(
        `<w:p><w:pPr><w:sectPr><w:pgSz w:w="${pageWTwips}" w:h="${pageHTwips}"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="540" w:footer="540"/>${colsXml}</w:sectPr></w:pPr></w:p>`
      );
    }
  }

  if (bodyElements.length === 0) {
    bodyElements.push('<w:p><w:r><w:t>(Empty PDF document)</w:t></w:r></w:p>');
  }

  const lastDims = reconstructed.pageDimensionsPt[reconstructed.pageCount] ?? {
    widthPt: 595.28,
    heightPt: 841.89,
  };
  const lastWTwips = Math.round(lastDims.widthPt * 20);
  const lastHTwips = Math.round(lastDims.heightPt * 20);
  const lastCols = reconstructed.columnCountByPage[reconstructed.pageCount] ?? 1;
  const headerRefXml = headerRelId
    ? `<w:headerReference w:type="default" r:id="${headerRelId}"/>`
    : '';
  const footerRefXml = footerRelId
    ? `<w:footerReference w:type="default" r:id="${footerRelId}"/>`
    : '';
  const finalColsXml =
    fidelityMode === 'balanced' && lastCols > 1
      ? `<w:cols w:num="${lastCols}" w:space="480"/>`
      : '';

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${bodyElements.join('\n    ')}
    <w:sectPr>
      ${headerRefXml}
      ${footerRefXml}
      <w:pgSz w:w="${lastWTwips}" w:h="${lastHTwips}"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="540" w:footer="540"/>
      ${finalColsXml}
    </w:sectPr>
  </w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="IBM Plex Sans Arabic" w:hAnsi="IBM Plex Sans Arabic" w:cs="IBM Plex Sans Arabic"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:pPr><w:spacing w:after="80"/></w:pPr></w:style>
</w:styles>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relsEntries.join('\n  ')}
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const overrides: string[] = [
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.styles+xml"/>',
  ];

  if (headerRelId && reconstructed.headerText) {
    const hdrRtl = Boolean(params.forceRtl || containsArabicText(reconstructed.headerText));
    const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:pPr>${hdrRtl ? '<w:bidi/><w:jc w:val="right"/>' : ''}</w:pPr><w:r>${makeRunProps({
      fontName: hdrRtl ? 'IBM Plex Sans Arabic' : 'Calibri',
      sizeHalfPt: 18,
      isRtl: hdrRtl,
      colorHex: '64748B',
    })}<w:t xml:space="preserve">${escapeXml(reconstructed.headerText)}</w:t></w:r></w:p>
</w:hdr>`;
    zip.file('word/header1.xml', headerXml);
    overrides.push(
      '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
    );
  }

  if (footerRelId) {
    const ftrLabel = reconstructed.footerText ? `${escapeXml(reconstructed.footerText)} · ` : '';
    const ftrRtl = Boolean(params.forceRtl || (reconstructed.footerText && containsArabicText(reconstructed.footerText)));
    const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:pPr>${ftrRtl ? '<w:bidi/>' : ''}<w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="18"/><w:color w:val="64748B"/></w:rPr><w:t xml:space="preserve">${ftrLabel}</w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>
</w:ftr>`;
    zip.file('word/footer1.xml', footerXml);
    overrides.push(
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
    );
  }

  const imageDefaults: string[] = [];
  if (usedExtensions.has('png')) imageDefaults.push('<Default Extension="png" ContentType="image/png"/>');
  if (usedExtensions.has('jpg')) imageDefaults.push('<Default Extension="jpg" ContentType="image/jpeg"/>');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${imageDefaults.join('\n  ')}
  ${overrides.join('\n  ')}
</Types>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/_rels/document.xml.rels', docRelsXml);

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export function buildMarkdownFromLayout(reconstructed: ReconstructedDocument): string {
  const parts: string[] = [];
  for (let p = 1; p <= reconstructed.pageCount; p++) {
    const blocks = reconstructed.blocksByPage[p] ?? [];
    if (reconstructed.pageCount > 1) {
      parts.push(`<!-- Page ${p} -->`);
    }
    for (const block of blocks) {
      if (block.kind === 'heading') {
        parts.push(`${'#'.repeat(block.level)} ${block.text}`);
      } else if (block.kind === 'list-item') {
        parts.push(`${block.ordered ? block.marker : '-'} ${block.text}`);
      } else if (block.kind === 'paragraph') {
        parts.push(block.text);
      } else if (block.kind === 'table' && block.rows.length > 0) {
        const cols = Math.max(1, ...block.rows.map((r) => r.length));
        const norm = (row: string[]) =>
          `| ${Array.from({ length: cols }, (_, i) => (row[i] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
        parts.push(norm(block.rows[0]));
        parts.push(`| ${Array.from({ length: cols }, () => '---').join(' | ')} |`);
        block.rows.slice(1).forEach((r) => parts.push(norm(r)));
      } else if (block.kind === 'image') {
        parts.push(`![Embedded Figure (${block.widthPx}x${block.heightPx})](${block.imageId})`);
      }
    }
  }
  return parts.join('\n\n');
}

export function buildPlainTextFromLayout(reconstructed: ReconstructedDocument): string {
  const pages: string[] = [];
  for (let p = 1; p <= reconstructed.pageCount; p++) {
    const blocks = reconstructed.blocksByPage[p] ?? [];
    const lines: string[] = [];
    for (const block of blocks) {
      if (block.kind === 'heading' || block.kind === 'paragraph') {
        lines.push(block.text);
      } else if (block.kind === 'list-item') {
        lines.push(`${block.ordered ? block.marker : '•'} ${block.text}`);
      } else if (block.kind === 'table') {
        block.rows.forEach((r) => lines.push(r.join('\t')));
      }
    }
    pages.push(lines.join('\n\n'));
  }
  return pages.filter(Boolean).join('\n\n--- Page Break ---\n\n');
}

export function buildExtractedPagesSummary(
  reconstructed: ReconstructedDocument
): PdfExtractedPageText[] {
  const out: PdfExtractedPageText[] = [];
  for (let p = 1; p <= reconstructed.pageCount; p++) {
    const blocks = reconstructed.blocksByPage[p] ?? [];
    const text = blocks
      .map((b) => {
        if (b.kind === 'heading' || b.kind === 'paragraph') return b.text;
        if (b.kind === 'list-item') return `${b.ordered ? b.marker : '•'} ${b.text}`;
        if (b.kind === 'table') return b.rows.map((r) => r.join(' | ')).join('\n');
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
    out.push({
      pageNumber: p,
      text,
      tokens: [],
      hasArabic: containsArabicText(text),
    });
  }
  return out;
}

export function buildPagePreviewHtml(
  reconstructed: ReconstructedDocument,
  pageNumber: number,
  options: { forceRtl?: boolean; imageDataUrls?: Record<string, string> } = {}
): string {
  const blocks = reconstructed.blocksByPage[pageNumber] ?? [];
  const hasRtl = Boolean(
    options.forceRtl ||
      blocks.some((b) => 'isRtl' in b && b.isRtl)
  );
  const cols = reconstructed.columnCountByPage[pageNumber] ?? 1;

  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const bodyParts = blocks
    .map((b) => {
      if (b.kind === 'heading') {
        const sizePx = b.level === 1 ? '18px' : b.level === 2 ? '15px' : '13px';
        return `<h${b.level} dir="${b.isRtl ? 'rtl' : 'ltr'}" style="font-size:${sizePx};font-weight:700;color:#1e1b4b;margin:8px 0 4px;">${esc(
          b.text
        )}</h${b.level}>`;
      }
      if (b.kind === 'list-item') {
        const prefix = b.ordered ? `${esc(b.marker)} ` : '• ';
        return `<div dir="${b.isRtl ? 'rtl' : 'ltr'}" style="font-size:12.5px;margin:3px 0;padding-inline-start:12px;">${prefix}${esc(
          b.text
        )}</div>`;
      }
      if (b.kind === 'paragraph') {
        return `<p dir="${b.isRtl ? 'rtl' : 'ltr'}" style="font-size:12.5px;line-height:1.65;margin:6px 0;font-weight:${
          b.isBold ? 700 : 400
        };">${esc(b.text)}</p>`;
      }
      if (b.kind === 'table') {
        const trs = b.rows
          .map((row, ri) => {
            const cells = row
              .map(
                (c) =>
                  `<td style="border:1px solid #cbd5e1;padding:4px 6px;${
                    ri === 0 ? 'background:#ede9fe;font-weight:700;' : ''
                  }">${esc(c)}</td>`
              )
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('');
        return `<table dir="${b.isRtl ? 'rtl' : 'ltr'}" style="width:100%;border-collapse:collapse;font-size:11.5px;margin:8px 0;">${trs}</table>`;
      }
      const dataUrl = options.imageDataUrls?.[b.imageId];
      if (dataUrl) {
        return `<div style="margin:8px 0;text-align:center;"><img src="${dataUrl}" alt="Embedded figure" style="max-width:100%;max-height:180px;border-radius:6px;border:1px solid #e2e8f0;"/></div>`;
      }
      return '';
    })
    .join('');

  return `<div dir="${hasRtl ? 'rtl' : 'ltr'}" class="space-y-1 text-slate-900">${
    cols > 1
      ? `<div style="font-size:10px;color:#6d28d9;font-weight:700;margin-bottom:6px;">${cols}-Column Layout Detected</div>`
      : ''
  }${reconstructed.headerText ? `<div style="font-size:10px;color:#64748b;border-bottom:1px dashed #cbd5e1;padding-bottom:4px;margin-bottom:6px;">${esc(reconstructed.headerText)}</div>` : ''}${bodyParts || '<p style="color:#64748b;">(No text blocks detected on this page)</p>'}${reconstructed.footerText ? `<div style="font-size:10px;color:#64748b;border-top:1px dashed #cbd5e1;padding-top:4px;margin-top:8px;text-align:center;">${esc(reconstructed.footerText)} · ${pageNumber}</div>` : ''}</div>`;
}

export function buildConversionReportJson(report: WordPdfConversionReport): string {
  return JSON.stringify(report, null, 2);
}

export function buildConversionReportHtml(report: WordPdfConversionReport): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const pageRows = report.pageStats
    .map(
      (p) =>
        `<tr><td>${p.pageNumber}</td><td>${p.detectedLanguage.toUpperCase()}</td><td>${p.textChars}</td><td>${p.headingCount}</td><td>${p.tableCount}</td><td>${p.imageCount}</td><td>${p.columnCount}</td><td>${p.usedOcr ? `Yes (${p.avgConfidence ?? 0}%)` : 'No'}</td></tr>`
    )
    .join('');
  const fontRows = report.fontMappings
    .map(
      (f) =>
        `<tr><td>${esc(f.pdfFontName)}</td><td>${esc(f.mappedFont)}</td><td>${f.matched ? 'Matched' : 'Fallback Substitution'}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Conversion Report — ${esc(report.fileName)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:920px;margin:24px auto;padding:0 16px;color:#0f172a}table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}</style>
</head>
<body>
<h1>Conversion Report: ${esc(report.fileName)}</h1>
<p><strong>Direction:</strong> ${report.direction} | <strong>Fidelity:</strong> ${report.fidelityMode ?? 'N/A'} | <strong>Pages:</strong> ${report.pageCount} | <strong>OCR Used:</strong> ${report.overallUsedOcr ? 'Yes' : 'No'}${report.avgOcrConfidence !== null ? ` (${report.avgOcrConfidence}% avg confidence)` : ''}</p>
<h2>Per-Page Structure &amp; Quality</h2>
<table><thead><tr><th>Page</th><th>Lang</th><th>Chars</th><th>Headings</th><th>Tables</th><th>Images</th><th>Columns</th><th>OCR</th></tr></thead><tbody>${pageRows}</tbody></table>
<h2>Font Mapping &amp; Substitutions</h2>
<table><thead><tr><th>Source PDF Font</th><th>Mapped Word Font</th><th>Status</th></tr></thead><tbody>${fontRows || '<tr><td colspan="3">No custom font records</td></tr>'}</tbody></table>
</body></html>`;
}

export interface DocxHeaderFooterAndPageMeta {
  headerText: string | null;
  footerText: string | null;
  detectedPageSize: PdfPageSizePreset;
}

/**
 * Reads optional header/footer XML and page size presets from an input `.docx` archive
 * so DOCX -> PDF honours original page geometry and running headers/footers.
 */
export async function extractDocxMetaForPdf(docxBytes: Uint8Array): Promise<DocxHeaderFooterAndPageMeta> {
  try {
    const zip = await JSZip.loadAsync(docxBytes);
    let headerText: string | null = null;
    let footerText: string | null = null;
    let detectedPageSize: PdfPageSizePreset = 'A4';

    const stripXmlText = (xml: string): string =>
      xml
        .replace(/<w:p[^>]*>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim();

    for (const fileName of Object.keys(zip.files)) {
      if (/^word\/header\d*\.xml$/i.test(fileName) && !headerText) {
        const xml = await zip.files[fileName].async('text');
        const txt = stripXmlText(xml);
        if (txt) headerText = txt;
      } else if (/^word\/footer\d*\.xml$/i.test(fileName) && !footerText) {
        const xml = await zip.files[fileName].async('text');
        const txt = stripXmlText(xml);
        if (txt) footerText = txt;
      }
    }

    const docFile = zip.files['word/document.xml'];
    if (docFile) {
      const docXml = await docFile.async('text');
      const pgSzMatch = /<w:pgSz[^>]*w:w="(\d+)"[^>]*w:h="(\d+)"/i.exec(docXml);
      if (pgSzMatch) {
        const wTwips = Number(pgSzMatch[1]);
        // Letter is 12240 x 15840 twips; A4 is 11906 x 16838 twips
        if (Math.abs(wTwips - 12240) < 120) {
          detectedPageSize = 'Letter';
        }
      }
    }

    return { headerText, footerText, detectedPageSize };
  } catch {
    return { headerText: null, footerText: null, detectedPageSize: 'A4' };
  }
}

/**
 * Writes archival PDF/A-1b style XMP metadata stream & deterministic `/Info` dictionary
 * fields cleanly using `@cantoo/pdf-lib`.
 */
export async function applyPdfAMetadataToPdf(
  pdfBytes: Uint8Array,
  title: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  const now = new Date();
  const iso = now.toISOString();
  const safeTitle = escapeXml(title || 'Converted Document');

  doc.setTitle(title || 'Converted Document');
  doc.setCreator('Word <-> PDF Local Converter');
  doc.setProducer('Local Browser PDF/A-Metadata Engine');
  doc.setSubject('Archival PDF output with XMP PDF/A-1b declaration');
  doc.setCreationDate(now);
  doc.setModificationDate(now);

  const xmpXml = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
      <pdfaid:part>1</pdfaid:part>
      <pdfaid:conformance>B</pdfaid:conformance>
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${safeTitle}</rdf:li></rdf:Alt></dc:title>
      <xmp:CreateDate>${iso}</xmp:CreateDate>
      <xmp:ModifyDate>${iso}</xmp:ModifyDate>
      <pdf:Producer>Local Browser PDF/A-Metadata Engine</pdf:Producer>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const xmpBytes = new TextEncoder().encode(xmpXml);
  const xmpStream = doc.context.stream(xmpBytes, {
    Type: 'Metadata',
    Subtype: 'XML',
    Length: xmpBytes.length,
  });
  const xmpRef = doc.context.register(xmpStream);
  doc.catalog.set(PDFName.of('Metadata'), xmpRef);

  return doc.save({ useObjectStreams: false });
}

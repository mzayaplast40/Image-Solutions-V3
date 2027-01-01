import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFObject,
  PDFRawStream,
  PDFStream,
  StandardFonts,
  decodePDFRawStream,
  rgb,
} from '@cantoo/pdf-lib';
import type { PdfExtractedPageText, PdfPositionedTextToken } from './pdfExtractEngine.ts';
import type { PdfRedactionBox } from './pdfSecurityEngine.ts';

export type SensitiveFindingType =
  | 'email'
  | 'phone'
  | 'iban'
  | 'card'
  | 'national-id'
  | 'api-key'
  | 'dob'
  | 'custom';

export type RedactionStyleMode = 'black' | 'white' | 'label' | 'pattern';

export type HygienePresetId = 'safe-to-share' | 'legal' | 'anonymize-author-date';

export interface BatesStampConfig {
  enabled: boolean;
  prefix: string;
  startNumber: number;
  digits: number;
  position: 'bottom-right' | 'bottom-left' | 'top-right';
}

export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SensitiveFindingItem {
  id: string;
  type: SensitiveFindingType;
  pageNumber: number;
  matchedText: string;
  normalizedText: string;
  detailLabel: string;
  box: NormalizedBox;
  checked: boolean;
}

export interface SensitiveScanOptions {
  enabledTypes: Record<SensitiveFindingType, boolean>;
  customWordsText?: string;
  customRegexText?: string;
}

export interface PdfDeepStructureInspection {
  pageCount: number;
  annotationsCount: number;
  formFieldsCount: number;
  bookmarksCount: number;
  attachmentsCount: number;
  metadataKeysCount: number;
  xmpPresent: boolean;
  pieceInfoPresent: boolean;
  javascriptPresent: boolean;
  hiddenLayersCount: number;
  thumbnailsCount: number;
}

export interface RedactionVerificationChecks {
  textLayerClean: boolean;
  remainingCharsOnRedactedPages: number;
  residualTextLayerHits: number;
  contentStreamsClean: boolean;
  residualContentStreamHits: number;
  annotationsCount: number;
  formFieldsCount: number;
  bookmarksCount: number;
  attachmentsCount: number;
  metadataKeysCount: number;
  xmpPresent: boolean;
  javascriptPresent: boolean;
  hiddenLayersCount: number;
  thumbnailsCount: number;
}

export interface RedactionVerificationReport {
  passed: boolean;
  checkedAtIso: string;
  fileName: string;
  pageCount: number;
  redactedPages: number[];
  redactionBoxCount: number;
  redactionStyle: RedactionStyleMode;
  rasterizedAllPages: boolean;
  hygienePreset?: HygienePresetId | null;
  batesStampedPages: number;
  countsOnlyLog: boolean;
  countsByCategory: Partial<Record<SensitiveFindingType | 'manual', number>>;
  checks: RedactionVerificationChecks;
}

export interface HygieneApplyOptions {
  preset?: HygienePresetId | null;
  stripMetadata?: boolean;
  stripXmp?: boolean;
  stripAttachments?: boolean;
  stripJavaScript?: boolean;
  stripHiddenLayers?: boolean;
  stripComments?: boolean;
  stripThumbnails?: boolean;
  stripBookmarks?: boolean;
  anonymizeAuthorDateOnly?: boolean;
  bates?: BatesStampConfig;
  password?: string;
}

export interface HygieneApplyResult {
  pdfBytes: Uint8Array;
  removedCounts: {
    metadataKeys: number;
    xmp: number;
    attachments: number;
    javascript: number;
    hiddenLayers: number;
    comments: number;
    thumbnails: number;
    pieceInfo: number;
  };
  batesAppliedPages: number;
}

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_URDU = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Normalizes Arabic-Indic (`٠-٩`) and Persian/Urdu (`۰-۹`) digits into ASCII `0-9`
 * strictly 1-to-1 so character indices remain identical for bounding box alignment.
 */
export function normalizeDigitsForMatching(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const aIdx = ARABIC_INDIC.indexOf(ch);
    if (aIdx >= 0) {
      out += String(aIdx);
      continue;
    }
    const pIdx = PERSIAN_URDU.indexOf(ch);
    if (pIdx >= 0) {
      out += String(pIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

export function normalizeArabicLetters(input: string): string {
  return normalizeDigitsForMatching(input)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

export function isValidLuhn(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (!Number.isFinite(n)) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum > 0 && sum % 10 === 0;
}

export function isValidIbanMod97(rawIban: string): boolean {
  const compact = rawIban.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (compact.length < 15 || compact.length > 34) return false;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(compact)) return false;

  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      const val = code - 55;
      remainder = (remainder * 100 + val) % 97;
    } else {
      return false;
    }
  }
  return remainder === 1;
}

const VALID_EGYPT_GOV_CODES = new Set([
  '01', '02', '03', '04', '11', '12', '13', '14', '15', '16', '17', '18', '19',
  '21', '22', '23', '24', '25', '26', '27', '28', '29', '31', '32', '33', '34',
  '35', '88',
]);

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Validates Egyptian 14-digit National ID with embedded century + DOB calendar check
 * and governorate code check.
 */
export function validateEgyptianNationalId(raw: string): {
  valid: boolean;
  birthDate?: string;
} {
  const clean = normalizeDigitsForMatching(raw).replace(/\D/g, '');
  if (!/^[23]\d{13}$/.test(clean)) return { valid: false };

  const centuryBase = clean[0] === '2' ? 1900 : 2000;
  const yy = Number(clean.slice(1, 3));
  const mm = Number(clean.slice(3, 5));
  const dd = Number(clean.slice(5, 7));
  const gov = clean.slice(7, 9);
  const fullYear = centuryBase + yy;

  if (fullYear < 1910 || fullYear > 2026) return { valid: false };
  if (!isValidCalendarDate(fullYear, mm, dd)) return { valid: false };
  if (!VALID_EGYPT_GOV_CODES.has(gov)) return { valid: false };

  const birthDate = `${fullYear}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  return { valid: true, birthDate };
}

export function validateSaudiOrUaeId(raw: string): {
  valid: boolean;
  kind?: 'SA-NID' | 'UAE-EID';
} {
  const norm = normalizeDigitsForMatching(raw).trim();
  const digits = norm.replace(/\D/g, '');

  // UAE Emirates ID: 784-YYYY-NNNNNNN-C (15 digits starting with 784 + plausible year)
  if (/^784(?:19\d{2}|20\d{2})\d{8}$/.test(digits)) {
    return { valid: true, kind: 'UAE-EID' };
  }

  // Saudi 10-digit National ID (1xxxxxxxxx) or Iqama (2xxxxxxxxx)
  if (/^[12]\d{9}$/.test(norm)) {
    return { valid: true, kind: 'SA-NID' };
  }

  return { valid: false };
}

export function maskDisplayValue(raw: string): string {
  const s = raw.trim();
  if (s.length <= 4) return '••••';
  if (s.includes('@')) {
    const [u, domain] = s.split('@');
    const head = u.slice(0, Math.min(2, u.length));
    return `${head}•••@${domain}`;
  }
  return `${s.slice(0, 2)}${'•'.repeat(Math.min(8, Math.max(2, s.length - 4)))}${s.slice(-2)}`;
}

interface RowRunSegment {
  token: PdfPositionedTextToken;
  charStart: number;
  charEnd: number;
}

interface PageRowLine {
  pageNumber: number;
  text: string;
  normalizedText: string;
  segments: RowRunSegment[];
}

function buildVisualLinesForPage(page: PdfExtractedPageText): PageRowLine[] {
  const tokens = [...page.tokens].filter((t) => t.str.trim().length > 0);
  if (tokens.length === 0) return [];

  const rowTol = 0.012;
  const rows: Array<{ avgY: number; items: PdfPositionedTextToken[] }> = [];
  for (const tok of [...tokens].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r.avgY - tok.y) <= rowTol);
    if (row) {
      row.items.push(tok);
      row.avgY = row.items.reduce((acc, cur) => acc + cur.y, 0) / row.items.length;
    } else {
      rows.push({ avgY: tok.y, items: [tok] });
    }
  }

  const lines: PageRowLine[] = [];
  for (const row of rows) {
    // Visual left-to-right token order mirrors PDF coordinate spacing consistently across chunks
    const ordered = [...row.items].sort((a, b) => a.x - b.x);
    let joined = '';
    const segments: RowRunSegment[] = [];

    for (let i = 0; i < ordered.length; i += 1) {
      const tok = ordered[i];
      if (i > 0) {
        joined += ' ';
      }
      const start = joined.length;
      const chunk = tok.str.trim();
      joined += chunk;
      const end = joined.length;
      segments.push({ token: tok, charStart: start, charEnd: end });
    }

    lines.push({
      pageNumber: page.pageNumber,
      text: joined,
      normalizedText: normalizeDigitsForMatching(joined),
      segments,
    });
  }

  return lines;
}

function mapSpanToBoundingBox(
  line: PageRowLine,
  matchStart: number,
  matchEnd: number
): NormalizedBox {
  const overlapped = line.segments.filter(
    (seg) => seg.charEnd > matchStart && seg.charStart < matchEnd
  );

  if (overlapped.length === 0) {
    return { x: 0.05, y: 0.05, width: 0.2, height: 0.025 };
  }

  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;

  for (const seg of overlapped) {
    const segLen = Math.max(1, seg.charEnd - seg.charStart);
    const clipStart = Math.max(0, matchStart - seg.charStart);
    const clipEnd = Math.min(segLen, matchEnd - seg.charStart);
    const startRatio = clipStart / segLen;
    const endRatio = clipEnd / segLen;

    const segLeft = seg.token.x + seg.token.width * startRatio;
    const segRight = seg.token.x + seg.token.width * endRatio;
    const segTop = seg.token.y;
    const segBottom = seg.token.y + seg.token.height;

    minX = Math.min(minX, segLeft);
    minY = Math.min(minY, segTop);
    maxX = Math.max(maxX, segRight);
    maxY = Math.max(maxY, segBottom);
  }

  const padX = 0.004;
  const padY = 0.003;
  const x = Math.max(0, minX - padX);
  const y = Math.max(0, minY - padY);
  const width = Math.min(1 - x, Math.max(0.012, maxX - minX + padX * 2));
  const height = Math.min(1 - y, Math.max(0.01, maxY - minY + padY * 2));
  return { x, y, width, height };
}

function boxesOverlapStrongly(a: NormalizedBox, b: NormalizedBox): boolean {
  const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const inter = ix * iy;
  if (inter <= 0) return false;
  const minArea = Math.max(1e-7, Math.min(a.width * a.height, b.width * b.height));
  return inter / minArea >= 0.55;
}

const FINDING_PRIORITY: Record<SensitiveFindingType, number> = {
  custom: 9,
  iban: 8,
  card: 7,
  'national-id': 6,
  'api-key': 5,
  email: 4,
  dob: 3,
  phone: 2,
};

/**
 * Scans extracted PDF/OCR pages for sensitive entities across 8 categories
 * with Arabic-Indic digit normalization, Luhn card check, IBAN Mod-97, Egyptian 14-digit
 * National ID DOB calendar check, Saudi/UAE IDs, API secrets, DOBs, and user words/regexes.
 */
export function scanPagesForSensitiveData(
  pages: PdfExtractedPageText[],
  options: SensitiveScanOptions
): SensitiveFindingItem[] {
  const rawFindings: SensitiveFindingItem[] = [];
  let seq = 0;

  const pushFinding = (
    type: SensitiveFindingType,
    line: PageRowLine,
    start: number,
    end: number,
    detailLabel: string
  ) => {
    const matchedText = line.text.slice(start, end).trim();
    if (!matchedText) return;
    seq += 1;
    rawFindings.push({
      id: `pii-${type}-${line.pageNumber}-${seq}`,
      type,
      pageNumber: line.pageNumber,
      matchedText,
      normalizedText: normalizeDigitsForMatching(matchedText),
      detailLabel,
      box: mapSpanToBoundingBox(line, start, end),
      checked: true,
    });
  };

  // Parse custom words & custom regex safely
  const customWords = (options.customWordsText ?? '')
    .split(/[\n,;]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  let customRegex: RegExp | null = null;
  const rawRegexInput = (options.customRegexText ?? '').trim();
  if (rawRegexInput && options.enabledTypes.custom) {
    try {
      const slashForm = rawRegexInput.match(/^\/(.+)\/([gimsuy]*)$/);
      if (slashForm) {
        const flags = slashForm[2].includes('g') ? slashForm[2] : `${slashForm[2]}g`;
        customRegex = new RegExp(slashForm[1], flags);
      } else {
        customRegex = new RegExp(rawRegexInput, 'gi');
      }
    } catch {
      customRegex = null;
    }
  }

  for (const page of pages) {
    const lines = buildVisualLinesForPage(page);

    for (const line of lines) {
      const hay = line.normalizedText;

      // 1. Emails
      if (options.enabledTypes.email) {
        const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
        for (const m of hay.matchAll(emailRe)) {
          if (typeof m.index === 'number') {
            pushFinding('email', line, m.index, m.index + m[0].length, 'EMAIL');
          }
        }
      }

      // 2. IBAN (ISO 13616 Mod-97)
      if (options.enabledTypes.iban) {
        const ibanRe = /\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]{2,4}){3,8}\b/gi;
        for (const m of hay.matchAll(ibanRe)) {
          if (typeof m.index === 'number' && isValidIbanMod97(m[0])) {
            pushFinding('iban', line, m.index, m.index + m[0].length, 'IBAN MOD-97');
          }
        }
      }

      // 3. Payment cards (Luhn verified, 13-19 digits, bounded against IBANs/longer numeric sequences)
      if (options.enabledTypes.card) {
        const cardRe = /(?<![A-Za-z0-9])(?:\d[\s-]?){13,19}(?![\s-]?\d)/g;
        for (const m of hay.matchAll(cardRe)) {
          if (typeof m.index !== 'number') continue;
          const trimmed = m[0].trim();
          const digits = trimmed.replace(/\D/g, '');
          if (digits.length >= 13 && digits.length <= 19 && isValidLuhn(digits)) {
            pushFinding('card', line, m.index, m.index + trimmed.length, 'CARD LUHN');
          }
        }
      }

      // 4. National IDs (Egypt 14-digit DOB-validated, Saudi 10-digit, UAE 784-YYYY-...)
      if (options.enabledTypes['national-id']) {
        // Egyptian 14-digit
        const egRe = /(?<!\d)[23]\d{13}(?!\d)/g;
        for (const m of hay.matchAll(egRe)) {
          if (typeof m.index === 'number') {
            const check = validateEgyptianNationalId(m[0]);
            if (check.valid) {
              pushFinding(
                'national-id',
                line,
                m.index,
                m.index + m[0].length,
                `EGY NID (${check.birthDate})`
              );
            }
          }
        }

        // UAE Emirates ID
        const uaeRe = /(?<!\d)784[\s-]?(?:19\d{2}|20\d{2})[\s-]?\d{7}[\s-]?\d(?!\d)/g;
        for (const m of hay.matchAll(uaeRe)) {
          if (typeof m.index === 'number' && validateSaudiOrUaeId(m[0]).valid) {
            pushFinding('national-id', line, m.index, m.index + m[0].length, 'UAE EID');
          }
        }

        // Saudi National ID / Iqama (10 digits starting with 1 or 2)
        const saRe = /(?<!\d)[12]\d{9}(?!\d)/g;
        for (const m of hay.matchAll(saRe)) {
          if (typeof m.index === 'number' && validateSaudiOrUaeId(m[0]).valid) {
            pushFinding('national-id', line, m.index, m.index + m[0].length, 'SA ID/IQAMA');
          }
        }
      }

      // 5. API Keys & Secrets
      if (options.enabledTypes['api-key']) {
        const keyPatterns: Array<[RegExp, string]> = [
          [/\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g, 'STRIPE KEY'],
          [/\bsk-[A-Za-z0-9_-]{20,}\b/g, 'SECRET KEY'],
          [/\bAIza[0-9A-Za-z_-]{20,}\b/g, 'GOOGLE API KEY'],
          [/\bAKIA[0-9A-Z]{16}\b/g, 'AWS KEY'],
          [/\bghp_[A-Za-z0-9]{20,}\b/g, 'GITHUB TOKEN'],
          [/\bxox[baprs]-[0-9A-Za-z-]{12,}\b/g, 'SLACK TOKEN'],
          [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\b/g, 'JWT'],
        ];
        for (const [re, label] of keyPatterns) {
          for (const m of line.text.matchAll(re)) {
            if (typeof m.index === 'number') {
              pushFinding('api-key', line, m.index, m.index + m[0].length, label);
            }
          }
        }
      }

      // 6. Dates of birth (DD/MM/YYYY or YYYY-MM-DD with valid birth years 1920..2025)
      if (options.enabledTypes.dob) {
        const dobYmd = /(?<!\d)(19[2-9]\d|20[0-2]\d)[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])(?!\d)/g;
        for (const m of hay.matchAll(dobYmd)) {
          if (typeof m.index === 'number') {
            const yr = Number(m[1]);
            const mo = Number(m[2]);
            const dy = Number(m[3]);
            if (isValidCalendarDate(yr, mo, dy)) {
              pushFinding('dob', line, m.index, m.index + m[0].length, 'DOB');
            }
          }
        }
        const dobDmy = /(?<!\d)(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](19[2-9]\d|20[0-2]\d)(?!\d)/g;
        for (const m of hay.matchAll(dobDmy)) {
          if (typeof m.index === 'number') {
            const dy = Number(m[1]);
            const mo = Number(m[2]);
            const yr = Number(m[3]);
            if (isValidCalendarDate(yr, mo, dy)) {
              pushFinding('dob', line, m.index, m.index + m[0].length, 'DOB');
            }
          }
        }
      }

      // 7. Phone numbers (7-15 digits with international prefix/separators, skipping plain small ints)
      if (options.enabledTypes.phone) {
        const phoneRe = /(?<!\d)(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]+)?\d{3,4}[\s.-]?\d{3,4}[\s.-]?\d{2,4}(?!\d)/g;
        for (const m of hay.matchAll(phoneRe)) {
          if (typeof m.index !== 'number') continue;
          const rawMatch = m[0].trim();
          const digits = rawMatch.replace(/\D/g, '');
          if (digits.length < 8 || digits.length > 15) continue;
          // Exclude pure unformatted 14-digit NIDs or pure decimals
          if (/^\d{10,}$/.test(rawMatch) && !rawMatch.startsWith('0') && !rawMatch.startsWith('+')) {
            continue;
          }
          if (!rawMatch.startsWith('+') && !rawMatch.startsWith('0') && !/[\s()-]/.test(rawMatch)) {
            continue;
          }
          pushFinding('phone', line, m.index, m.index + m[0].length, 'PHONE');
        }
      }

      // 8. Custom phrases & custom regex
      if (options.enabledTypes.custom) {
        for (const phrase of customWords) {
          const normPhrase = normalizeArabicLetters(phrase).toLowerCase();
          const normLine = normalizeArabicLetters(line.text).toLowerCase();
          if (!normPhrase) continue;
          let idx = 0;
          while (idx < normLine.length) {
            const hit = normLine.indexOf(normPhrase, idx);
            if (hit === -1) break;
            pushFinding('custom', line, hit, Math.min(line.text.length, hit + normPhrase.length), 'WORD');
            idx = hit + Math.max(1, normPhrase.length);
          }
        }

        if (customRegex) {
          customRegex.lastIndex = 0;
          let guard = 0;
          for (const m of hay.matchAll(customRegex)) {
            if (++guard > 100 || typeof m.index !== 'number') break;
            if (m[0].length === 0) break;
            pushFinding('custom', line, m.index, m.index + m[0].length, 'REGEX');
          }
        }
      }
    }
  }

  // Deduplicate overlapping detections per page, keeping higher-specificity category
  rawFindings.sort((a, b) => FINDING_PRIORITY[b.type] - FINDING_PRIORITY[a.type]);
  const deduped: SensitiveFindingItem[] = [];
  for (const item of rawFindings) {
    const duplicate = deduped.some(
      (kept) =>
        kept.pageNumber === item.pageNumber &&
        boxesOverlapStrongly(kept.box, item.box) &&
        (kept.type === item.type || FINDING_PRIORITY[kept.type] >= FINDING_PRIORITY[item.type])
    );
    if (!duplicate) {
      deduped.push(item);
    }
  }

  deduped.sort((a, b) => a.pageNumber - b.pageNumber || a.box.y - b.box.y || a.box.x - b.box.x);
  return deduped;
}

export function findingToRedactionBox(
  finding: SensitiveFindingItem,
  customLabel?: string
): PdfRedactionBox {
  return {
    id: `auto-${finding.id}`,
    pageNumber: finding.pageNumber,
    x: finding.box.x,
    y: finding.box.y,
    width: finding.box.width,
    height: finding.box.height,
    label: customLabel || finding.detailLabel,
  };
}

function safeDecodePdfStreamBytes(rawObj: unknown): string {
  try {
    if (rawObj instanceof PDFRawStream) {
      const decoded = decodePDFRawStream(rawObj).decode();
      return new TextDecoder('latin1').decode(decoded);
    }
    if (rawObj instanceof PDFStream) {
      return new TextDecoder('latin1').decode(rawObj.getContents());
    }
  } catch {
    return '';
  }
  return '';
}

function countOutlinesRecursive(
  doc: PDFDocument,
  firstRef: PDFObject | undefined,
  visited = new Set<string>()
): number {
  if (!firstRef) return 0;
  let count = 0;
  let curr: PDFObject | undefined = firstRef;
  while (curr && count < 2000) {
    const key = curr.toString();
    if (visited.has(key)) break;
    visited.add(key);
    const dict: PDFDict | undefined = doc.context.lookupMaybe(curr, PDFDict);
    if (!dict) break;
    count += 1;
    const childFirst = dict.get(PDFName.of('First'));
    if (childFirst) {
      count += countOutlinesRecursive(doc, childFirst, visited);
    }
    curr = dict.get(PDFName.of('Next'));
  }
  return count;
}

/**
 * Inspects PDF internal structural objects: annotations, form fields, bookmarks (/Outlines),
 * attachments (/EmbeddedFiles, /FileAttachment), metadata keys, XMP, JS, hidden OCG layers, thumbnails.
 */
export async function inspectPdfDeepStructure(
  bytes: Uint8Array,
  password?: string
): Promise<PdfDeepStructureInspection> {
  const doc = await PDFDocument.load(bytes, {
    password: password || undefined,
    updateMetadata: false,
  });

  let annotationsCount = 0;
  let thumbnailsCount = 0;
  let pieceInfoPresent = doc.catalog.has(PDFName.of('PieceInfo'));
  let fileAttachmentAnnots = 0;

  for (const page of doc.getPages()) {
    if (page.node.has(PDFName.of('Thumb'))) {
      thumbnailsCount += 1;
    }
    if (!pieceInfoPresent && page.node.has(PDFName.of('PieceInfo'))) {
      pieceInfoPresent = true;
    }
    const annots = page.node.Annots();
    if (annots) {
      annotationsCount += annots.size();
      for (let i = 0; i < annots.size(); i += 1) {
        const annotDict = doc.context.lookupMaybe(annots.get(i), PDFDict);
        if (annotDict?.get(PDFName.of('Subtype'))?.toString() === '/FileAttachment') {
          fileAttachmentAnnots += 1;
        }
      }
    }
  }

  let formFieldsCount = 0;
  if (doc.catalog.AcroForm()) {
    try {
      formFieldsCount = doc.getForm().getFields().length;
    } catch {
      formFieldsCount = 0;
    }
  }

  let bookmarksCount = 0;
  const outlinesDict = doc.catalog.lookupMaybe(PDFName.of('Outlines'), PDFDict);
  if (outlinesDict) {
    bookmarksCount = countOutlinesRecursive(doc, outlinesDict.get(PDFName.of('First')));
  }

  let attachmentsCount = fileAttachmentAnnots;
  const namesDict = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  if (namesDict) {
    const embDict = namesDict.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
    if (embDict) {
      const namesArr = embDict.lookupMaybe(PDFName.of('Names'), PDFArray);
      attachmentsCount += namesArr ? Math.floor(namesArr.size() / 2) : 1;
    }
  }
  if (doc.catalog.has(PDFName.of('Collection'))) {
    attachmentsCount += 1;
  }

  let metadataKeysCount = 0;
  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const infoDict = doc.context.lookupMaybe(infoRef, PDFDict);
    if (infoDict) {
      metadataKeysCount = infoDict.keys().length;
    }
  }

  const xmpPresent = doc.catalog.has(PDFName.of('Metadata'));

  let javascriptPresent =
    doc.catalog.has(PDFName.of('OpenAction')) || doc.catalog.has(PDFName.of('AA'));
  if (namesDict && namesDict.has(PDFName.of('JavaScript'))) {
    javascriptPresent = true;
  }

  let hiddenLayersCount = 0;
  const ocProps = doc.catalog.lookupMaybe(PDFName.of('OCProperties'), PDFDict);
  if (ocProps) {
    const ocgs = ocProps.lookupMaybe(PDFName.of('OCGs'), PDFArray);
    hiddenLayersCount = ocgs ? ocgs.size() : 1;
  }

  return {
    pageCount: doc.getPageCount(),
    annotationsCount,
    formFieldsCount,
    bookmarksCount,
    attachmentsCount,
    metadataKeysCount,
    xmpPresent,
    pieceInfoPresent,
    javascriptPresent,
    hiddenLayersCount,
    thumbnailsCount,
  };
}

function extractReadableTextFromContentStream(rawStreamText: string): string {
  // Join TJ kerning fragments like (foo) -12 (bar) -> (foobar) and > -12 < -> ><
  const deKerned = rawStreamText
    .replace(/\)\s*-?\d+(?:\.\d+)?\s*\(/g, '')
    .replace(/>\s*-?\d+(?:\.\d+)?\s*</g, '');

  let decodedHexChunks = '';
  const hexRe = /<([0-9A-Fa-f\s]{4,})>/g;
  for (const m of deKerned.matchAll(hexRe)) {
    const hex = m[1].replace(/\s+/g, '');
    if (hex.length < 4 || hex.length % 2 !== 0) continue;
    let ascii = '';
    for (let i = 0; i < hex.length; i += 2) {
      const code = parseInt(hex.slice(i, i + 2), 16);
      if (code >= 32 && code <= 126) {
        ascii += String.fromCharCode(code);
      }
    }
    if (ascii.length >= 2) {
      decodedHexChunks += ` ${ascii}`;
    }
  }

  return `${deKerned}\n${decodedHexChunks}`;
}

/**
 * Scans inflated page `/Contents` streams inside a PDF for any sensitive target strings
 * (supporting both literal parenthesized strings, TJ kerning splits, and hex-encoded Tj operands).
 */
export async function scanPdfContentStreamsForStrings(
  bytes: Uint8Array,
  targetStrings: string[],
  password?: string
): Promise<number> {
  const cleanTargets = targetStrings
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
  if (cleanTargets.length === 0) return 0;

  const doc = await PDFDocument.load(bytes, {
    password: password || undefined,
    updateMetadata: false,
  });

  let hits = 0;
  for (const page of doc.getPages()) {
    const contents = page.node.get(PDFName.of('Contents'));
    if (!contents) continue;
    let combinedStreamText = '';
    const resolved = doc.context.lookup(contents);
    if (resolved instanceof PDFArray) {
      for (let i = 0; i < resolved.size(); i += 1) {
        const part = doc.context.lookup(resolved.get(i));
        combinedStreamText += safeDecodePdfStreamBytes(part);
      }
    } else {
      combinedStreamText = safeDecodePdfStreamBytes(resolved);
    }
    if (!combinedStreamText) continue;

    const expanded = extractReadableTextFromContentStream(combinedStreamText);
    const hayLower = normalizeDigitsForMatching(expanded).toLowerCase();
    for (const target of cleanTargets) {
      const needle = normalizeDigitsForMatching(target).toLowerCase();
      if (needle && hayLower.includes(needle)) {
        hits += 1;
      }
    }
  }
  return hits;
}

/**
 * Applies Hygiene Presets ("Safe to share", "Legal" Bates numbering, "Anonymize author/date")
 * directly to PDF binary structure via `@cantoo/pdf-lib`.
 */
export async function applyHygieneAndBatesToPdf(
  bytes: Uint8Array,
  options: HygieneApplyOptions
): Promise<HygieneApplyResult> {
  const doc = await PDFDocument.load(bytes, {
    password: options.password || undefined,
    updateMetadata: false,
  });

  const isSafePreset = options.preset === 'safe-to-share';
  const isLegalPreset = options.preset === 'legal';
  const isAnonPreset = options.preset === 'anonymize-author-date';

  const stripMetadata = options.stripMetadata ?? isSafePreset;
  const stripXmp = options.stripXmp ?? (isSafePreset || isAnonPreset);
  const stripAttachments = options.stripAttachments ?? isSafePreset;
  const stripJavaScript = options.stripJavaScript ?? isSafePreset;
  const stripHiddenLayers = options.stripHiddenLayers ?? isSafePreset;
  const stripComments = options.stripComments ?? isSafePreset;
  const stripThumbnails = options.stripThumbnails ?? isSafePreset;
  const stripBookmarks = options.stripBookmarks ?? false;
  const anonymizeAuthorDateOnly = options.anonymizeAuthorDateOnly ?? isAnonPreset;

  const removedCounts = {
    metadataKeys: 0,
    xmp: 0,
    attachments: 0,
    javascript: 0,
    hiddenLayers: 0,
    comments: 0,
    thumbnails: 0,
    pieceInfo: 0,
  };

  const infoRef = doc.context.trailerInfo.Info;
  const infoDict = infoRef ? doc.context.lookupMaybe(infoRef, PDFDict) : undefined;

  if (stripMetadata) {
    if (infoDict) {
      removedCounts.metadataKeys += infoDict.keys().length;
    }
    delete doc.context.trailerInfo.Info;
  } else if (anonymizeAuthorDateOnly && infoDict) {
    for (const k of ['Author', 'Creator', 'Producer', 'CreationDate', 'ModDate']) {
      const n = PDFName.of(k);
      if (infoDict.has(n)) {
        infoDict.delete(n);
        removedCounts.metadataKeys += 1;
      }
    }
    if (infoDict.keys().length === 0) {
      delete doc.context.trailerInfo.Info;
    }
  }

  if (stripXmp && doc.catalog.has(PDFName.of('Metadata'))) {
    doc.catalog.delete(PDFName.of('Metadata'));
    removedCounts.xmp += 1;
  }

  if (stripMetadata || isSafePreset || isAnonPreset) {
    if (doc.catalog.has(PDFName.of('PieceInfo'))) {
      doc.catalog.delete(PDFName.of('PieceInfo'));
      removedCounts.pieceInfo += 1;
    }
    for (const page of doc.getPages()) {
      if (page.node.has(PDFName.of('PieceInfo'))) {
        page.node.delete(PDFName.of('PieceInfo'));
        removedCounts.pieceInfo += 1;
      }
    }
  }

  const namesDict = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  if (stripAttachments) {
    if (namesDict && namesDict.has(PDFName.of('EmbeddedFiles'))) {
      namesDict.delete(PDFName.of('EmbeddedFiles'));
      removedCounts.attachments += 1;
    }
    if (doc.catalog.has(PDFName.of('Collection'))) {
      doc.catalog.delete(PDFName.of('Collection'));
      removedCounts.attachments += 1;
    }
  }

  if (stripJavaScript) {
    if (doc.catalog.has(PDFName.of('OpenAction'))) {
      doc.catalog.delete(PDFName.of('OpenAction'));
      removedCounts.javascript += 1;
    }
    if (doc.catalog.has(PDFName.of('AA'))) {
      doc.catalog.delete(PDFName.of('AA'));
      removedCounts.javascript += 1;
    }
    if (namesDict && namesDict.has(PDFName.of('JavaScript'))) {
      namesDict.delete(PDFName.of('JavaScript'));
      removedCounts.javascript += 1;
    }
  }

  if (stripHiddenLayers && doc.catalog.has(PDFName.of('OCProperties'))) {
    const oc = doc.catalog.lookupMaybe(PDFName.of('OCProperties'), PDFDict);
    const ocgs = oc?.lookupMaybe(PDFName.of('OCGs'), PDFArray);
    removedCounts.hiddenLayers += ocgs ? ocgs.size() : 1;
    doc.catalog.delete(PDFName.of('OCProperties'));
  }

  if (stripBookmarks && doc.catalog.has(PDFName.of('Outlines'))) {
    doc.catalog.delete(PDFName.of('Outlines'));
  }

  for (const page of doc.getPages()) {
    if (stripThumbnails && page.node.has(PDFName.of('Thumb'))) {
      page.node.delete(PDFName.of('Thumb'));
      removedCounts.thumbnails += 1;
    }
    if (stripComments) {
      const annots = page.node.Annots();
      if (annots && annots.size() > 0) {
        removedCounts.comments += annots.size();
        page.node.delete(PDFName.of('Annots'));
      }
    } else if (stripAttachments) {
      const annots = page.node.Annots();
      if (annots && annots.size() > 0) {
        const keptRefs = [];
        for (let i = 0; i < annots.size(); i += 1) {
          const entry = annots.get(i);
          const dict = doc.context.lookupMaybe(entry, PDFDict);
          if (dict?.get(PDFName.of('Subtype'))?.toString() === '/FileAttachment') {
            removedCounts.attachments += 1;
          } else {
            keptRefs.push(entry);
          }
        }
        if (keptRefs.length === 0) {
          page.node.delete(PDFName.of('Annots'));
        } else if (keptRefs.length !== annots.size()) {
          const arr = PDFArray.withContext(doc.context);
          for (const r of keptRefs) arr.push(r);
          page.node.set(PDFName.of('Annots'), arr);
        }
      }
    }
  }

  // Legal Bates Stamp burning
  let batesAppliedPages = 0;
  const bates = options.bates;
  if (bates?.enabled || isLegalPreset) {
    const cfg: BatesStampConfig = bates ?? {
      enabled: true,
      prefix: 'CONF-',
      startNumber: 1,
      digits: 4,
      position: 'bottom-right',
    };
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    const digitsLen = Math.max(3, Math.min(8, cfg.digits || 4));
    const safePrefix = (cfg.prefix ?? 'BATES-').replace(/[^\x20-\x7E]/g, '') || 'BATES-';

    pages.forEach((page, idx) => {
      const numStr = String((cfg.startNumber || 1) + idx).padStart(digitsLen, '0');
      const stampText = `${safePrefix}${numStr}`;
      const { width, height } = page.getSize();
      const fontSize = 9.5;
      const textWidth = font.widthOfTextAtSize(stampText, fontSize);
      const boxW = textWidth + 14;
      const boxH = 16;
      const margin = 18;
      const x =
        cfg.position === 'bottom-left'
          ? margin
          : Math.max(margin, width - boxW - margin);
      const y =
        cfg.position === 'top-right'
          ? Math.max(margin, height - boxH - margin)
          : margin;

      page.drawRectangle({
        x,
        y,
        width: boxW,
        height: boxH,
        color: rgb(0.97, 0.98, 1),
        borderColor: rgb(0.35, 0.25, 0.7),
        borderWidth: 0.7,
        opacity: 0.92,
      });
      page.drawText(stampText, {
        x: x + 7,
        y: y + 4.5,
        size: fontSize,
        font,
        color: rgb(0.12, 0.12, 0.22),
      });
      batesAppliedPages += 1;
    });
  }

  const pdfBytes = await doc.save({ useObjectStreams: false });
  return { pdfBytes, removedCounts, batesAppliedPages };
}

export function buildVerificationReportJson(report: RedactionVerificationReport): string {
  // Strictly aggregate counts and pass/fail flags only — zero sensitive strings serialized
  return JSON.stringify(report, null, 2);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface VerificationReportHtmlLabels {
  title: string;
  statusPass: string;
  statusFail: string;
  fileLabel: string;
  dateLabel: string;
  pagesRedactedLabel: string;
  boxesAppliedLabel: string;
  styleLabel: string;
  checksHeading: string;
  countsHeading: string;
  checkTextLayer: string;
  checkContentStreams: string;
  checkAnnotations: string;
  checkFormFields: string;
  checkBookmarks: string;
  checkAttachments: string;
  checkMetadata: string;
  checkXmp: string;
  checkJs: string;
  checkHiddenLayers: string;
  checkThumbnails: string;
  noSensitiveFooter: string;
}

export function buildVerificationReportHtml(
  report: RedactionVerificationReport,
  isRtl: boolean,
  labels: VerificationReportHtmlLabels
): string {
  const c = report.checks;
  const rows: Array<[string, string, boolean]> = [
    [
      labels.checkTextLayer,
      `${c.remainingCharsOnRedactedPages} / ${c.residualTextLayerHits}`,
      c.textLayerClean,
    ],
    [labels.checkContentStreams, String(c.residualContentStreamHits), c.contentStreamsClean],
    [labels.checkAnnotations, String(c.annotationsCount), c.annotationsCount === 0],
    [labels.checkFormFields, String(c.formFieldsCount), c.formFieldsCount === 0],
    [labels.checkBookmarks, String(c.bookmarksCount), c.bookmarksCount === 0],
    [labels.checkAttachments, String(c.attachmentsCount), c.attachmentsCount === 0],
    [labels.checkMetadata, String(c.metadataKeysCount), c.metadataKeysCount === 0],
    [labels.checkXmp, c.xmpPresent ? 'YES' : 'NO', !c.xmpPresent],
    [labels.checkJs, c.javascriptPresent ? 'YES' : 'NO', !c.javascriptPresent],
    [labels.checkHiddenLayers, String(c.hiddenLayersCount), c.hiddenLayersCount === 0],
    [labels.checkThumbnails, String(c.thumbnailsCount), c.thumbnailsCount === 0],
  ];

  const categoryRows = Object.entries(report.countsByCategory)
    .map(
      ([cat, count]) =>
        `<tr><td>${escapeHtml(cat)}</td><td dir="ltr">${escapeHtml(String(count ?? 0))}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${isRtl ? 'ar' : 'en'}" dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(labels.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background:#0b1020; color:#e5e7eb; padding:24px; line-height:1.5; }
  .card { max-width:860px; margin:0 auto; background:#111827; border:1px solid #1f2937; border-radius:16px; padding:24px; }
  .badge { display:inline-block; padding:6px 14px; border-radius:8px; font-weight:700; font-size:13px; }
  .pass { background:#064e3b; color:#6ee7b7; border:1px solid #10b981; }
  .fail { background:#7f1d1d; color:#fca5a5; border:1px solid #ef4444; }
  table { width:100%; border-collapse:collapse; margin-top:12px; font-size:13px; }
  th, td { border:1px solid #1f2937; padding:9px 12px; text-align:start; }
  th { background:#1e1b4b; color:#c4b5fd; }
  .ok { color:#34d399; font-weight:700; }
  .warn { color:#fbbf24; font-weight:700; }
  .meta { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:12px; margin:16px 0; }
  .box { background:#0f172a; border:1px solid #1f2937; border-radius:10px; padding:10px 12px; font-size:12px; }
</style>
</head>
<body>
  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
      <h1 style="margin:0;font-size:20px;">${escapeHtml(labels.title)}</h1>
      <span class="badge ${report.passed ? 'pass' : 'fail'}">${escapeHtml(
        report.passed ? labels.statusPass : labels.statusFail
      )}</span>
    </div>
    <div class="meta">
      <div class="box"><strong>${escapeHtml(labels.fileLabel)}:</strong><div dir="ltr">${escapeHtml(
        report.fileName
      )}</div></div>
      <div class="box"><strong>${escapeHtml(labels.dateLabel)}:</strong><div dir="ltr">${escapeHtml(
        report.checkedAtIso
      )}</div></div>
      <div class="box"><strong>${escapeHtml(labels.pagesRedactedLabel)}:</strong><div dir="ltr">${escapeHtml(
        report.redactedPages.join(', ') || '0'
      )} (${report.pageCount})</div></div>
      <div class="box"><strong>${escapeHtml(labels.boxesAppliedLabel)}:</strong><div dir="ltr">${
        report.redactionBoxCount
      } (${escapeHtml(report.redactionStyle)})</div></div>
    </div>
    <h2 style="font-size:15px;margin-top:20px;">${escapeHtml(labels.checksHeading)}</h2>
    <table>
      <tbody>
        ${rows
          .map(
            ([name, val, ok]) =>
              `<tr><td>${escapeHtml(name)}</td><td dir="ltr" class="${
                ok ? 'ok' : 'warn'
              }">${escapeHtml(val)}</td></tr>`
          )
          .join('')}
      </tbody>
    </table>
    ${
      categoryRows
        ? `<h2 style="font-size:15px;margin-top:20px;">${escapeHtml(labels.countsHeading)}</h2>
           <table><tbody>${categoryRows}</tbody></table>`
        : ''
    }
    <p style="margin-top:18px;font-size:11px;color:#9ca3af;">${escapeHtml(
      labels.noSensitiveFooter
    )}</p>
  </div>
</body>
</html>`;
}

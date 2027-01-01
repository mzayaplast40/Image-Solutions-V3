import type {
  OcrPageResult,
  OcrWordBox,
  SmartSearchHit,
  SmartSearchHitBox,
  SmartSearchOptions,
} from './types.ts';

const ARABIC_DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EXT_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function hasRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

/**
 * Normalizes Arabic/Urdu characters for forgiving diacritic-insensitive search
 * (strips tashkeel/tatweel, unifies alef/hamza, ya/alif-maqsura, teh marbuta, and digits).
 */
export function normalizeForSmartSearch(
  input: string,
  options: Pick<SmartSearchOptions, 'normalizeArabic' | 'normalizeDigits' | 'caseSensitive'>
): string {
  let out = input;

  if (options.normalizeArabic) {
    out = out
      .replace(ARABIC_DIACRITICS_RE, '')
      .replace(/[أإآٱٲٳ]/g, 'ا')
      .replace(/[ىئيے]/g, 'ي')
      .replace(/[ؤ]/g, 'و')
      .replace(/ة/g, 'ه')
      .replace(/ک/g, 'ك')
      .replace(/گ/g, 'ك');
  }

  if (options.normalizeDigits) {
    let digits = '';
    for (let i = 0; i < out.length; i += 1) {
      const ch = out[i];
      const idx1 = ARABIC_INDIC_DIGITS.indexOf(ch);
      if (idx1 >= 0) {
        digits += String(idx1);
        continue;
      }
      const idx2 = EXT_ARABIC_DIGITS.indexOf(ch);
      if (idx2 >= 0) {
        digits += String(idx2);
        continue;
      }
      digits += ch;
    }
    out = digits;
  }

  if (!options.caseSensitive) {
    out = out.toLowerCase();
  }

  return out;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileTermRegex(
  term: string,
  options: SmartSearchOptions
): RegExp | null {
  const flags = options.caseSensitive ? 'g' : 'gi';
  const normalizedTerm = normalizeForSmartSearch(term, options);
  if (!normalizedTerm) return null;

  try {
    if (options.useRegex) {
      const src = options.wholeWord ? `(?:^|[^\\p{L}\\p{N}_])(${term})(?=$|[^\\p{L}\\p{N}_])` : term;
      return new RegExp(src, `${flags}u`);
    }
    const escaped = escapeRegExp(normalizedTerm);
    const src = options.wholeWord ? `(?:^|[^\\p{L}\\p{N}_])(${escaped})(?=$|[^\\p{L}\\p{N}_])` : escaped;
    return new RegExp(src, `${flags}u`);
  } catch {
    return null;
  }
}

export function validateSearchRegex(query: string): { valid: boolean; error?: string } {
  try {
    new RegExp(query, 'giu');
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : 'Invalid regex' };
  }
}

function splitSearchTerms(options: SmartSearchOptions): string[] {
  const raw = options.query.trim();
  if (!raw) return [];
  if (options.useRegex) return [raw];
  return raw.split(/\s+/).filter(Boolean);
}

function collectMatchingBoxes(
  words: OcrWordBox[],
  termNorm: string,
  options: SmartSearchOptions
): SmartSearchHitBox[] {
  const boxes: SmartSearchHitBox[] = [];
  const re = options.useRegex ? compileTermRegex(termNorm, options) : null;
  for (const w of words) {
    const wNorm = normalizeForSmartSearch(w.text, options);
    const matches = re ? re.test(options.useRegex ? w.text : wNorm) : wNorm.includes(termNorm);
    if (re) re.lastIndex = 0;
    if (matches) {
      boxes.push({ x: w.x, y: w.y, width: w.width, height: w.height });
    }
  }
  return boxes;
}

/**
 * Searches across a single PDF document's pages (native or OCR text) with Arabic-aware normalization,
 * regex, whole-word, multi-term AND/OR, snippet extraction, and normalized hit boxes.
 */
export function smartSearchPages(
  docName: string,
  pages: OcrPageResult[],
  options: SmartSearchOptions
): SmartSearchHit[] {
  const terms = splitSearchTerms(options);
  if (terms.length === 0) return [];

  const compiled = terms
    .map((term) => ({ raw: term, norm: normalizeForSmartSearch(term, options), regex: compileTermRegex(term, options) }))
    .filter((entry): entry is { raw: string; norm: string; regex: RegExp } => entry.regex !== null);

  if (compiled.length === 0) return [];

  const hits: SmartSearchHit[] = [];

  for (const page of pages) {
    const sourceText = page.fullText;
    if (!sourceText.trim()) continue;
    const normText = normalizeForSmartSearch(sourceText, options);
    const searchTarget = options.useRegex ? sourceText : normText;

    if (options.multiTerm === 'and' && compiled.length > 1) {
      const allMatched = compiled.every((c) => {
        c.regex.lastIndex = 0;
        return c.regex.test(searchTarget);
      });
      if (!allMatched) continue;
    }

    let matchIndex = 0;
    for (const c of compiled) {
      c.regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = c.regex.exec(searchTarget)) !== null && guard < 120) {
        guard += 1;
        const matchText = m[1] ?? m[0];
        if (matchText.length === 0) {
          c.regex.lastIndex += 1;
          continue;
        }
        const start = Math.max(0, m.index - 28);
        const end = Math.min(searchTarget.length, m.index + m[0].length + 36);
        const snippet = sourceText.slice(start, end).replace(/\s+/g, ' ').trim();
        const boxes = collectMatchingBoxes(page.words, options.useRegex ? c.raw : c.norm, options);

        hits.push({
          docName,
          pageNumber: page.pageNumber,
          term: c.raw,
          snippet: snippet || matchText,
          boxes,
          matchIndex: matchIndex++,
        });
      }
    }
  }

  return hits;
}

/**
 * Searches across multiple loaded PDF documents (multi-PDF batch search).
 */
export function smartSearchAcrossDocs(
  docs: Array<{ fileName: string; pages: OcrPageResult[] }>,
  options: SmartSearchOptions
): SmartSearchHit[] {
  const allHits: SmartSearchHit[] = [];
  for (const doc of docs) {
    allHits.push(...smartSearchPages(doc.fileName, doc.pages, options));
  }
  return allHits;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSearchHitsCsv(hits: SmartSearchHit[]): string {
  const header = ['Document', 'Page', 'Matched Term', 'Snippet', 'Hit Boxes'];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const h of hits) {
    lines.push(
      [h.docName, h.pageNumber, h.term, h.snippet, h.boxes.length].map(escapeCsvCell).join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds standard hOCR XHTML output with per-word bounding boxes and x_wconf confidence scores.
 */
export function buildHocrDocument(pages: OcrPageResult[], title = 'OCR Document'): string {
  const pageBlocks = pages.map((p) => {
    const pxW = Math.round((p.pageWidthPt / 72) * p.dpi);
    const pxH = Math.round((p.pageHeightPt / 72) * p.dpi);
    const wordSpans = p.words.map((w, idx) => {
      const x0 = Math.round(w.x * pxW);
      const y0 = Math.round(w.y * pxH);
      const x1 = Math.round((w.x + w.width) * pxW);
      const y1 = Math.round((w.y + w.height) * pxH);
      const conf = Math.round(Math.max(0, Math.min(100, w.confidence)));
      const dir = hasRtlScript(w.text) ? 'rtl' : 'ltr';
      return `      <span class="ocrx_word" id="word_${p.pageNumber}_${idx + 1}" dir="${dir}" title="bbox ${x0} ${y0} ${x1} ${y1}; x_wconf ${conf}">${escapeXml(w.text)}</span>`;
    });
    return `  <div class="ocr_page" id="page_${p.pageNumber}" title="bbox 0 0 ${pxW} ${pxH}; ppageno ${p.pageNumber - 1}">\n    <p class="ocr_par">\n${wordSpans.join('\n')}\n    </p>\n  </div>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="ar" lang="ar">
<head>
  <title>${escapeXml(title)}</title>
  <meta http-equiv="Content-Type" content="text/html;charset=utf-8" />
  <meta name="ocr-system" content="tesseract.js" />
</head>
<body>
${pageBlocks.join('\n')}
</body>
</html>`;
}

export function buildOcrJsonDocument(pages: OcrPageResult[], title = 'OCR Document'): string {
  return JSON.stringify(
    {
      schema: 'image-solutions-pdf-ocr-v1',
      title,
      exportedAt: new Date().toISOString(),
      pageCount: pages.length,
      pages: pages.map((p) => ({
        pageNumber: p.pageNumber,
        dpi: p.dpi,
        avgConfidence: p.avgConfidence,
        qualityGrade: p.qualityGrade,
        usedOcr: p.usedOcr,
        skewAngleDeg: p.skewAngleDeg,
        fullText: p.fullText,
        words: p.words,
      })),
    },
    null,
    2
  );
}

/**
 * Rebuilds clean RTL-aware plain text ordered line-by-line (ready for DOCX / TXT export).
 */
export function buildOrderedTextFromWords(words: OcrWordBox[]): string {
  if (words.length === 0) return '';
  const rows: Array<{ avgY: number; items: OcrWordBox[] }> = [];
  const lineTol = 0.016;

  for (const w of [...words].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r.avgY - w.y) <= lineTol);
    if (row) {
      row.items.push(w);
      row.avgY = row.items.reduce((acc, cur) => acc + cur.y, 0) / row.items.length;
    } else {
      rows.push({ avgY: w.y, items: [w] });
    }
  }

  return rows
    .map((row) => {
      const sample = row.items.map((i) => i.text).join(' ');
      const rtl = hasRtlScript(sample);
      const sorted = [...row.items].sort((a, b) => (rtl ? b.x - a.x : a.x - b.x));
      return sorted.map((i) => i.text.trim()).filter(Boolean).join(' ');
    })
    .filter(Boolean)
    .join('\n');
}

export function computeQualityGrade(avgConfidence: number): 'high' | 'medium' | 'low' {
  if (avgConfidence >= 80) return 'high';
  if (avgConfidence >= 55) return 'medium';
  return 'low';
}

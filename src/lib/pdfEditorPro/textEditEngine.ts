import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import { hasRtlText, matchPdfFontName } from './fontMatcher.ts';
import type {
  ExtractedTextRun,
  PdfBookmarkEdit,
  ProEditorApplyOptions,
  ProEditorApplyStats,
  TextReplacementEdit,
} from './types.ts';

function hexToRgbUnit(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function isWinAnsiSafe(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code > 0xff && code !== 0x20ac) return false;
  }
  return true;
}

/**
 * Pure helper for cross-document Find & Replace over extracted text runs.
 */
export function findAndReplaceRuns(
  runs: ExtractedTextRun[],
  findQuery: string,
  replaceWith: string,
  caseSensitive = false
): TextReplacementEdit[] {
  const q = findQuery.trim();
  if (!q) return [];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
  const edits: TextReplacementEdit[] = [];

  for (const run of runs) {
    re.lastIndex = 0;
    if (!re.test(run.str)) continue;
    re.lastIndex = 0;
    const nextText = run.str.replace(re, replaceWith);
    if (nextText === run.str) continue;

    edits.push({
      id: `rep-${run.pageNumber}-${run.id}`,
      pageNumber: run.pageNumber,
      originalText: run.str,
      newText: nextText,
      box: { ...run.box },
      fontSizePt: run.fontSizePt,
      originalFontName: run.fontName,
      matchedFontName: run.match.matchedLabel,
      fontMatched: run.match.exactMatch,
      colorHex: run.colorHex,
      backgroundHex: run.backgroundHex,
      isRtl: hasRtlText(nextText) || run.isRtl,
    });
  }

  return edits;
}

function attachOutlinesToPdf(doc: PDFDocument, bookmarks: PdfBookmarkEdit[]): number {
  const valid = bookmarks.filter((b) => b.title.trim().length > 0);
  if (valid.length === 0) return 0;
  const pages = doc.getPages();
  if (pages.length === 0) return 0;

  const outlineDictRef = doc.context.nextRef();
  const itemRefs: PDFRef[] = valid.map(() => doc.context.nextRef());

  valid.forEach((bm, idx) => {
    const pIdx = Math.max(0, Math.min(pages.length - 1, bm.targetPage - 1));
    const pageRef = pages[pIdx].ref;
    const itemDict = doc.context.obj({
      Title: PDFHexString.fromText(bm.title.trim()),
      Parent: outlineDictRef,
      Dest: [pageRef, PDFName.of('Fit')],
    });
    if (idx > 0) itemDict.set(PDFName.of('Prev'), itemRefs[idx - 1]);
    if (idx < itemRefs.length - 1) itemDict.set(PDFName.of('Next'), itemRefs[idx + 1]);
    doc.context.assign(itemRefs[idx], itemDict);
  });

  doc.context.assign(
    outlineDictRef,
    doc.context.obj({
      Type: PDFName.of('Outlines'),
      First: itemRefs[0],
      Last: itemRefs[itemRefs.length - 1],
      Count: PDFNumber.of(itemRefs.length),
    })
  );
  doc.catalog.set(PDFName.of('Outlines'), outlineDictRef);
  return valid.length;
}

/**
 * Applies Pro edits (whiteouts, text replacements, links, bookmarks, fillable fields, optional flatten)
 * strictly using pdf-lib in memory.
 */
export async function applyProEditsToPdf(
  sourcePdfBytes: Uint8Array,
  options: ProEditorApplyOptions
): Promise<{ bytes: Uint8Array; stats: ProEditorApplyStats }> {
  const doc = await PDFDocument.load(sourcePdfBytes, {
    ignoreEncryption: false,
    updateMetadata: false,
    throwOnInvalidObject: false,
  });

  const pages = doc.getPages();
  const form = doc.getForm();

  const fontCache = new Map<string, Awaited<ReturnType<typeof doc.embedFont>>>();
  const getStdFont = async (family: 'helvetica' | 'times' | 'courier', bold: boolean, italic: boolean) => {
    const key = `${family}-${bold ? 'b' : 'r'}-${italic ? 'i' : 'n'}`;
    const existing = fontCache.get(key);
    if (existing) return existing;

    let std = StandardFonts.Helvetica;
    if (family === 'helvetica') {
      std = bold && italic ? StandardFonts.HelveticaBoldOblique : bold ? StandardFonts.HelveticaBold : italic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica;
    } else if (family === 'times') {
      std = bold && italic ? StandardFonts.TimesRomanBoldItalic : bold ? StandardFonts.TimesRomanBold : italic ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman;
    } else {
      std = bold && italic ? StandardFonts.CourierBoldOblique : bold ? StandardFonts.CourierBold : italic ? StandardFonts.CourierOblique : StandardFonts.Courier;
    }
    const embedded = await doc.embedFont(std);
    fontCache.set(key, embedded);
    return embedded;
  };

  let whiteoutsApplied = 0;
  let textEditsApplied = 0;
  let unmatchedFontWarnings = 0;
  let linksAdded = 0;
  let formFieldsAdded = 0;

  // 1. Whiteouts
  for (const w of options.whiteouts) {
    const page = pages[w.pageNumber - 1];
    if (!page) continue;
    const { width: pw, height: ph } = page.getSize();
    const c = hexToRgbUnit(w.colorHex);
    page.drawRectangle({
      x: w.box.x * pw,
      y: (1 - w.box.y - w.box.height) * ph,
      width: w.box.width * pw,
      height: w.box.height * ph,
      color: rgb(c.r, c.g, c.b),
    });
    whiteoutsApplied += 1;
  }

  // 2. Inline text replacements (background-sampled patch + matched font / RTL Arabic PNG)
  for (const edit of options.textEdits) {
    const page = pages[edit.pageNumber - 1];
    if (!page) continue;
    const { width: pw, height: ph } = page.getSize();
    const xPt = edit.box.x * pw;
    const wPt = Math.max(8, edit.box.width * pw);
    const hPt = Math.max(8, edit.box.height * ph);
    const yPt = (1 - edit.box.y - edit.box.height) * ph;

    const bg = hexToRgbUnit(edit.backgroundHex);
    page.drawRectangle({
      x: Math.max(0, xPt - 1.5),
      y: Math.max(0, yPt - 1.5),
      width: wPt + 3,
      height: hPt + 3,
      color: rgb(bg.r, bg.g, bg.b),
    });

    if (!edit.fontMatched) unmatchedFontWarnings += 1;

    const fg = hexToRgbUnit(edit.colorHex);
    const prePng = options.unicodePatchPngs?.[edit.id];
    if (!isWinAnsiSafe(edit.newText) && prePng) {
      const img = await doc.embedPng(prePng.pngBytes);
      const drawH = hPt * 1.15;
      const drawW = (prePng.widthPx / Math.max(1, prePng.heightPx)) * drawH;
      const drawX = edit.isRtl ? Math.max(0, xPt + wPt - drawW) : xPt;
      page.drawImage(img, {
        x: drawX,
        y: yPt - (drawH - hPt) * 0.4,
        width: drawW,
        height: drawH,
      });
    } else if (isWinAnsiSafe(edit.newText)) {
      const m = matchPdfFontName(edit.originalFontName);
      const font = await getStdFont(m.family, m.bold, m.italic);
      page.drawText(edit.newText, {
        x: xPt,
        y: yPt + hPt * 0.18,
        size: Math.max(6, Math.min(72, edit.fontSizePt)),
        font,
        color: rgb(fg.r, fg.g, fg.b),
      });
    }
    textEditsApplied += 1;
  }

  // 3. Links (external URI or internal page jump)
  for (const link of options.links) {
    const page = pages[link.pageNumber - 1];
    if (!page) continue;
    const { width: pw, height: ph } = page.getSize();
    const x1 = link.box.x * pw;
    const y1 = (1 - link.box.y - link.box.height) * ph;
    const x2 = x1 + link.box.width * pw;
    const y2 = y1 + link.box.height * ph;

    const annotDict = doc.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Link'),
      Rect: [x1, y1, x2, y2],
      Border: [0, 0, 0],
    });

    if (link.kind === 'url' && /^https?:\/\//i.test(link.url.trim())) {
      annotDict.set(
        PDFName.of('A'),
        doc.context.obj({
          Type: PDFName.of('Action'),
          S: PDFName.of('URI'),
          URI: PDFHexString.fromText(link.url.trim()),
        })
      );
    } else {
      const targetIdx = Math.max(0, Math.min(pages.length - 1, link.targetPage - 1));
      annotDict.set(PDFName.of('Dest'), doc.context.obj([pages[targetIdx].ref, PDFName.of('Fit')]));
    }

    const annotRef = doc.context.register(annotDict);
    const existingAnnots = page.node.get(PDFName.of('Annots'));
    if (existingAnnots) {
      const looked = doc.context.lookup(existingAnnots);
      if (looked instanceof PDFArray) {
        looked.push(annotRef);
      } else {
        page.node.set(PDFName.of('Annots'), doc.context.obj([existingAnnots, annotRef]));
      }
    } else {
      page.node.set(PDFName.of('Annots'), doc.context.obj([annotRef]));
    }
    linksAdded += 1;
  }

  // 4. Bookmarks / Outlines
  const bookmarksAdded = attachOutlinesToPdf(doc, options.bookmarks);

  // 5. Fillable AcroForm fields (text, checkbox, radio, dropdown, date)
  for (const field of options.formFields) {
    const page = pages[field.pageNumber - 1];
    if (!page) continue;
    const { width: pw, height: ph } = page.getSize();
    const rect = {
      x: field.box.x * pw,
      y: (1 - field.box.y - field.box.height) * ph,
      width: Math.max(12, field.box.width * pw),
      height: Math.max(12, field.box.height * ph),
    };
    const uniqueName = `${field.name.replace(/[^\w.-]/g, '_') || 'field'}_${formFieldsAdded + 1}`;

    if (field.fieldType === 'checkbox') {
      const cb = form.createCheckBox(uniqueName);
      cb.addToPage(page, { ...rect, borderWidth: 1, borderColor: rgb(0.35, 0.35, 0.45) });
      if (field.checked) cb.check();
      formFieldsAdded += 1;
    } else if (field.fieldType === 'radio') {
      const opts = field.options.length >= 2 ? field.options : ['Option A', 'Option B'];
      const rg = form.createRadioGroup(uniqueName);
      const rowH = Math.max(12, rect.height / opts.length);
      opts.forEach((opt, idx) => {
        rg.addOptionToPage(opt, page, {
          x: rect.x,
          y: rect.y + (opts.length - 1 - idx) * rowH,
          width: Math.min(18, rowH),
          height: Math.min(18, rowH),
          borderWidth: 1,
          borderColor: rgb(0.35, 0.35, 0.45),
        });
      });
      if (field.defaultValue && opts.includes(field.defaultValue)) rg.select(field.defaultValue);
      formFieldsAdded += 1;
    } else if (field.fieldType === 'dropdown') {
      const dd = form.createDropdown(uniqueName);
      const opts = field.options.length > 0 ? field.options : ['Option 1', 'Option 2'];
      dd.setOptions(opts);
      dd.addToPage(page, {
        ...rect,
        borderWidth: 1,
        borderColor: rgb(0.42, 0.28, 0.85),
        backgroundColor: rgb(0.98, 0.98, 1),
      });
      if (field.defaultValue && opts.includes(field.defaultValue)) dd.select(field.defaultValue);
      formFieldsAdded += 1;
    } else {
      const tf = form.createTextField(uniqueName);
      tf.setText(field.defaultValue || (field.fieldType === 'date' ? new Date().toISOString().slice(0, 10) : ''));
      tf.addToPage(page, {
        ...rect,
        borderWidth: 1,
        borderColor: field.fieldType === 'date' ? rgb(0.05, 0.6, 0.55) : rgb(0.42, 0.28, 0.85),
        backgroundColor: rgb(0.98, 0.98, 1),
      });
      const widgets = tf.acroField.getWidgets();
      if (widgets[0] && field.fieldType === 'date') {
        const d = widgets[0].dict;
        if (d instanceof PDFDict) {
          d.set(PDFName.of('TU'), PDFHexString.fromText('YYYY-MM-DD'));
        }
      }
      formFieldsAdded += 1;
    }
  }

  let flattened = false;
  if (options.flattenForm) {
    try {
      form.flatten();
      flattened = true;
    } catch {
      flattened = false;
    }
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    stats: {
      textEditsApplied,
      unmatchedFontWarnings,
      linksAdded,
      bookmarksAdded,
      formFieldsAdded,
      whiteoutsApplied,
      flattened,
    },
  };
}

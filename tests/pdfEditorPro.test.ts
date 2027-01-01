import assert from 'node:assert/strict';
import { PDFDocument, PDFName } from 'pdf-lib';
import {
  buildEditorDocKey,
  deleteEditorDraft,
  loadEditorDraft,
  saveEditorDraft,
} from '../src/lib/pdfEditorPro/autosaveDb.ts';
import { hasRtlText, matchPdfFontName } from '../src/lib/pdfEditorPro/fontMatcher.ts';
import { detectFormFieldsOnImageData } from '../src/lib/pdfEditorPro/formDetector.ts';
import {
  applyProEditsToPdf,
  findAndReplaceRuns,
} from '../src/lib/pdfEditorPro/textEditEngine.ts';
import type { ExtractedTextRun } from '../src/lib/pdfEditorPro/types.ts';

// 1. Font matcher & RTL detection
{
  assert.equal(hasRtlText('مرحبا بالعالم'), true);
  assert.equal(hasRtlText('Hello World'), false);

  const arial = matchPdfFontName('BCDFEE+Arial-BoldMT');
  assert.equal(arial.family, 'helvetica');
  assert.equal(arial.bold, true);
  assert.equal(arial.exactMatch, true);

  const times = matchPdfFontName('TimesNewRomanPS-ItalicMT');
  assert.equal(times.family, 'times');
  assert.equal(times.italic, true);
  assert.equal(times.exactMatch, true);

  const customAr = matchPdfFontName('Cairo-Regular', 'sans-serif');
  assert.equal(customAr.isArabicHint, true);
  assert.equal(customAr.exactMatch, false);
}

// 2. Find & Replace across extracted runs
{
  const runs: ExtractedTextRun[] = [
    {
      id: 'r1',
      pageNumber: 1,
      str: 'Contract Draft 2025',
      box: { x: 0.1, y: 0.1, width: 0.3, height: 0.03 },
      fontSizePt: 12,
      fontName: 'Arial-Bold',
      fontFamily: 'sans-serif',
      colorHex: '#111111',
      backgroundHex: '#FFFFFF',
      isRtl: false,
      match: matchPdfFontName('Arial-Bold'),
    },
    {
      id: 'r2',
      pageNumber: 2,
      str: 'Year 2025 summary',
      box: { x: 0.1, y: 0.2, width: 0.25, height: 0.03 },
      fontSizePt: 11,
      fontName: 'CustomFont',
      fontFamily: '',
      colorHex: '#222222',
      backgroundHex: '#F9F9F9',
      isRtl: false,
      match: matchPdfFontName('CustomFont'),
    },
  ];
  const edits = findAndReplaceRuns(runs, '2025', '2026', false);
  assert.equal(edits.length, 2);
  assert.equal(edits[0].newText, 'Contract Draft 2026');
  assert.equal(edits[1].fontMatched, false);
}

// 3. Pure scanned form field detector (horizontal fill line + hollow checkbox)
{
  const w = 400;
  const h = 300;
  const buf = new Uint8ClampedArray(w * h * 4).fill(255);
  const paintDark = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const i = (y * w + x) * 4;
    buf[i] = 20;
    buf[i + 1] = 20;
    buf[i + 2] = 20;
    buf[i + 3] = 255;
  };
  // Horizontal blank line at y=90 from x=60..260
  for (let x = 60; x <= 260; x += 1) paintDark(x, 90);
  // Hollow checkbox 14x14 at (60, 150)
  for (let k = 0; k < 14; k += 1) {
    paintDark(60 + k, 150);
    paintDark(60 + k, 163);
    paintDark(60, 150 + k);
    paintDark(73, 150 + k);
  }
  const detected = detectFormFieldsOnImageData(buf, w, h, 1);
  assert.ok(detected.some((f) => f.fieldType === 'text'), 'Expected detected text line field');
  assert.ok(detected.some((f) => f.fieldType === 'checkbox'), 'Expected detected checkbox field');
}

// 4. Autosave store fallback (Node environment without IndexedDB)
async function testAutosave(): Promise<void> {
  const key = buildEditorDocKey('Demo.pdf', 12345);
  await saveEditorDraft({
    docKey: key,
    docName: 'Demo.pdf',
    savedAtIso: new Date().toISOString(),
    textEdits: [],
    links: [],
    bookmarks: [{ id: 'b1', title: 'Intro', targetPage: 1 }],
    formFields: [],
    whiteouts: [],
  });
  const loaded = await loadEditorDraft(key);
  assert.ok(loaded);
  assert.equal(loaded.bookmarks.length, 1);
  await deleteEditorDraft(key);
  assert.equal(await loadEditorDraft(key), null);
}

// 5. Full Pro PDF export: whiteout, text edit, links, bookmarks, 5 field types, flatten
async function testPdfApply(): Promise<void> {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  doc.addPage([595, 842]);
  const srcBytes = await doc.save();

  const { bytes, stats } = await applyProEditsToPdf(srcBytes, {
    whiteouts: [{ id: 'w1', pageNumber: 1, box: { x: 0.1, y: 0.1, width: 0.2, height: 0.05 }, colorHex: '#FFFFFF' }],
    textEdits: [
      {
        id: 't1',
        pageNumber: 1,
        originalText: 'Old',
        newText: 'Updated 2026',
        box: { x: 0.1, y: 0.2, width: 0.25, height: 0.04 },
        fontSizePt: 12,
        originalFontName: 'UnknownFont',
        matchedFontName: 'Helvetica',
        fontMatched: false,
        colorHex: '#111827',
        backgroundHex: '#FFFFFF',
        isRtl: false,
      },
    ],
    links: [
      { id: 'l1', pageNumber: 1, label: 'Web', kind: 'url', url: 'https://example.com', targetPage: 1, box: { x: 0.1, y: 0.3, width: 0.2, height: 0.04 } },
      { id: 'l2', pageNumber: 1, label: 'P2', kind: 'page', url: '', targetPage: 2, box: { x: 0.4, y: 0.3, width: 0.2, height: 0.04 } },
    ],
    bookmarks: [
      { id: 'bm1', title: 'Page One', targetPage: 1 },
      { id: 'bm2', title: 'Page Two', targetPage: 2 },
    ],
    formFields: [
      { id: 'f1', pageNumber: 1, fieldType: 'text', name: 'full_name', defaultValue: 'Ali', checked: false, options: [], box: { x: 0.1, y: 0.4, width: 0.3, height: 0.04 }, detected: false },
      { id: 'f2', pageNumber: 1, fieldType: 'checkbox', name: 'agree', defaultValue: '', checked: true, options: [], box: { x: 0.1, y: 0.5, width: 0.04, height: 0.03 }, detected: false },
      { id: 'f3', pageNumber: 1, fieldType: 'radio', name: 'choice', defaultValue: 'A', checked: false, options: ['A', 'B'], box: { x: 0.1, y: 0.56, width: 0.1, height: 0.08 }, detected: false },
      { id: 'f4', pageNumber: 1, fieldType: 'dropdown', name: 'dept', defaultValue: 'IT', checked: false, options: ['IT', 'HR'], box: { x: 0.3, y: 0.56, width: 0.25, height: 0.04 }, detected: false },
      { id: 'f5', pageNumber: 1, fieldType: 'date', name: 'signed_at', defaultValue: '2026-12-31', checked: false, options: [], box: { x: 0.1, y: 0.68, width: 0.25, height: 0.04 }, detected: false },
    ],
  });

  assert.equal(stats.whiteoutsApplied, 1);
  assert.equal(stats.textEditsApplied, 1);
  assert.equal(stats.unmatchedFontWarnings, 1);
  assert.equal(stats.linksAdded, 2);
  assert.equal(stats.bookmarksAdded, 2);
  assert.equal(stats.formFieldsAdded, 5);

  const loaded = await PDFDocument.load(bytes);
  assert.ok(loaded.catalog.has(PDFName.of('Outlines')), 'Expected PDF /Outlines bookmark dictionary');
  assert.equal(loaded.getForm().getFields().length, 5);

  // Also test flattened export copy
  const flatRes = await applyProEditsToPdf(bytes, {
    textEdits: [],
    links: [],
    bookmarks: [],
    formFields: [],
    whiteouts: [],
    flattenForm: true,
  });
  assert.equal(flatRes.stats.flattened, true);
}

await testAutosave();
await testPdfApply();
console.log('PDF_EDITOR_PRO_TESTS_PASSED: 5/5');

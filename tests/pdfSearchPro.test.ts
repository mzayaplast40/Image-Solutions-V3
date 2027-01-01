import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  buildHocrDocument,
  buildOcrJsonDocument,
  buildOrderedTextFromWords,
  buildSearchHitsCsv,
  normalizeForSmartSearch,
  smartSearchAcrossDocs,
  smartSearchPages,
  validateSearchRegex,
} from '../src/lib/pdfSearchPro/arabicSearch.ts';
import {
  computeOtsuThreshold,
  denoiseGrayscale3x3,
  estimateSkewAngleDeg,
} from '../src/lib/pdfSearchPro/imagePreprocess.ts';
import { embedInvisibleOcrTextLayer } from '../src/lib/pdfSearchPro/searchablePdfBuilder.ts';
import {
  DEFAULT_SMART_SEARCH_OPTIONS,
  type OcrPageResult,
} from '../src/lib/pdfSearchPro/types.ts';

function makeSamplePage(overrides?: Partial<OcrPageResult>): OcrPageResult {
  return {
    pageNumber: 1,
    pageWidthPt: 595,
    pageHeightPt: 842,
    dpi: 250,
    avgConfidence: 88,
    qualityGrade: 'high',
    hasExistingTextLayer: false,
    usedOcr: true,
    skewAngleDeg: 0.4,
    words: [
      { id: 'w1', pageNumber: 1, text: 'الفَاتُورَةُ', confidence: 92, x: 0.7, y: 0.1, width: 0.18, height: 0.03 },
      { id: 'w2', pageNumber: 1, text: 'رقم', confidence: 89, x: 0.58, y: 0.1, width: 0.08, height: 0.03 },
      { id: 'w3', pageNumber: 1, text: '٢٠٢٦', confidence: 86, x: 0.45, y: 0.1, width: 0.1, height: 0.03 },
      { id: 'w4', pageNumber: 1, text: 'Invoice', confidence: 94, x: 0.1, y: 0.2, width: 0.16, height: 0.03 },
      { id: 'w5', pageNumber: 1, text: 'Total', confidence: 78, x: 0.28, y: 0.2, width: 0.12, height: 0.03 },
    ],
    fullText: 'الفَاتُورَةُ رقم ٢٠٢٦\nInvoice Total',
    ...overrides,
  };
}

// 1. Arabic/Urdu/Digit normalization
{
  const normOpts = { normalizeArabic: true, normalizeDigits: true, caseSensitive: false };
  assert.equal(normalizeForSmartSearch('أَحْمَدُ إِبْرَاهِيم آيَةٌ', normOpts), 'احمد ابراهيم ايه');
  assert.equal(normalizeForSmartSearch('على ـ مدرسة', normOpts), 'علي  مدرسه');
  assert.equal(normalizeForSmartSearch('٢٠٢٦ / ۰۹', normOpts), '2026 / 09');
  assert.equal(normalizeForSmartSearch('كِتَابٌ ے ؤ ک گ', normOpts), 'كتاب ي و ك ك');
}

// 2. Smart search: diacritic-insensitive, digits, whole-word, regex, AND/OR, boxes
{
  const page = makeSamplePage();
  const hitsArabic = smartSearchPages('inv.pdf', [page], {
    ...DEFAULT_SMART_SEARCH_OPTIONS,
    query: 'الفاتوره 2026',
    multiTerm: 'and',
  });
  assert.ok(hitsArabic.length >= 2, 'Expected AND match across Arabic normalized text and digits');
  assert.ok(hitsArabic.some((h) => h.boxes.length >= 1), 'Expected normalized hit bounding boxes');

  const hitsMissAnd = smartSearchPages('inv.pdf', [page], {
    ...DEFAULT_SMART_SEARCH_OPTIONS,
    query: 'الفاتوره missing',
    multiTerm: 'and',
  });
  assert.equal(hitsMissAnd.length, 0);

  const hitsOr = smartSearchPages('inv.pdf', [page], {
    ...DEFAULT_SMART_SEARCH_OPTIONS,
    query: 'Invoice missing',
    multiTerm: 'or',
  });
  assert.equal(hitsOr.length, 1);

  const hitsWhole = smartSearchPages('inv.pdf', [page], {
    ...DEFAULT_SMART_SEARCH_OPTIONS,
    query: 'Inv',
    wholeWord: true,
  });
  assert.equal(hitsWhole.length, 0);

  const hitsRegex = smartSearchPages('inv.pdf', [page], {
    ...DEFAULT_SMART_SEARCH_OPTIONS,
    query: 'Total|Invoice',
    useRegex: true,
  });
  assert.equal(hitsRegex.length, 2);

  assert.equal(validateSearchRegex('[unclosed').valid, false);
  assert.equal(validateSearchRegex('\\d+').valid, true);
}

// 3. Multi-PDF search + CSV export (UTF-8 BOM + RFC 4180 escaping)
{
  const p1 = makeSamplePage();
  const p2 = makeSamplePage({
    pageNumber: 1,
    fullText: 'Contract, "2026" Invoice',
    words: [{ id: 'w1', pageNumber: 1, text: 'Invoice', confidence: 90, x: 0.1, y: 0.1, width: 0.2, height: 0.03 }],
  });
  const hits = smartSearchAcrossDocs(
    [
      { fileName: 'a.pdf', pages: [p1] },
      { fileName: 'b.pdf', pages: [p2] },
    ],
    { ...DEFAULT_SMART_SEARCH_OPTIONS, query: 'Invoice' }
  );
  assert.equal(hits.length, 2);

  const csv = buildSearchHitsCsv(hits);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM');
  assert.ok(csv.includes('"Contract, ""2026"" Invoice"'), 'CSV should RFC-4180 escape quotes and commas');
}

// 4. hOCR, JSON, and RTL ordered text rebuild
{
  const page = makeSamplePage();
  const hocr = buildHocrDocument([page], 'Sample');
  assert.ok(hocr.includes('class="ocrx_word"'));
  assert.ok(hocr.includes('bbox '));
  assert.ok(hocr.includes('x_wconf 92'));
  assert.ok(hocr.includes('dir="rtl"'));

  const json = JSON.parse(buildOcrJsonDocument([page], 'Sample')) as {
    schema: string;
    pageCount: number;
    pages: Array<{ words: unknown[] }>;
  };
  assert.equal(json.schema, 'image-solutions-pdf-ocr-v1');
  assert.equal(json.pageCount, 1);
  assert.equal(json.pages[0].words.length, 5);

  const ordered = buildOrderedTextFromWords(page.words);
  const firstLine = ordered.split('\n')[0];
  assert.ok(firstLine.startsWith('الفَاتُورَةُ'), `Expected RTL ordering first, got: ${firstLine}`);
}

// 5. Image preprocessing helpers (Otsu, 3x3 median denoise, skew estimate)
{
  const bimodal = new Uint8Array([
    20, 22, 25, 18, 240, 242, 238, 245,
    19, 21, 24, 23, 241, 239, 244, 243,
  ]);
  const threshold = computeOtsuThreshold(bimodal);
  assert.ok(threshold >= 20 && threshold <= 240, `Unexpected Otsu threshold: ${threshold}`);

  // Impulse salt pixel at center (2,2) in a 5x5 dark patch should be suppressed
  const noisy = new Uint8Array(25).fill(30);
  noisy[12] = 250;
  const denoised = denoiseGrayscale3x3(noisy, 5, 5);
  assert.equal(denoised[12], 30);

  // Horizontal black band across a binary buffer should report ~0 deg skew
  const w = 64;
  const h = 40;
  const binary = new Uint8Array(w * h).fill(255);
  for (let x = 4; x < w - 4; x += 1) {
    binary[19 * w + x] = 0;
    binary[20 * w + x] = 0;
  }
  const skew = estimateSkewAngleDeg(binary, w, h);
  assert.ok(Math.abs(skew) <= 1.5, `Expected near-zero skew angle, got ${skew}`);
}

// 6. Invisible text layer PDF embedding (3 Tr + /ToUnicode CMap)
async function testPdfEmbedding(): Promise<void> {
  const srcDoc = await PDFDocument.create();
  srcDoc.addPage([595, 842]);
  const srcBytes = await srcDoc.save();

  const page = makeSamplePage();
  const { bytes, stats } = await embedInvisibleOcrTextLayer(srcBytes, [page]);

  assert.equal(stats.pagesProcessed, 1);
  assert.equal(stats.pagesWithEmbeddedLayer, 1);
  assert.equal(stats.totalWordsEmbedded, 5);
  assert.equal(stats.arabicWordsEmbedded, 3);
  assert.equal(stats.latinWordsEmbedded, 2);

  // Save uncompressed to confirm /ToUnicode and Type3 markers exist inside the PDF structure
  const reloaded = await PDFDocument.load(bytes);
  assert.equal(reloaded.getPageCount(), 1);
  const rawPdf = new TextDecoder('latin1').decode(await reloaded.save({ useObjectStreams: false }));
  assert.ok(rawPdf.includes('/ToUnicode'), 'Expected /ToUnicode CMap in output PDF');
  assert.ok(rawPdf.includes('/Type3'), 'Expected invisible /Type3 font in output PDF');
}

await testPdfEmbedding();
console.log('PDF_SEARCH_PRO_TESTS_PASSED: 6/6');

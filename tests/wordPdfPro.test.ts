import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { PDFDocument } from '@cantoo/pdf-lib';
import {
  applyPdfAMetadataToPdf,
  buildConversionReportHtml,
  buildConversionReportJson,
  buildLayoutAwareDocx,
  buildMarkdownFromLayout,
  buildPlainTextFromLayout,
  cleanPdfTokenText,
  containsUrduChars,
  normalizeArabicPresentationForms,
  reconstructPdfLayout,
  resolveFontMapping,
  type PdfExtractedImageAsset,
  type PdfRichTextToken,
  type PdfRulingSegment,
} from '../src/lib/wordPdfProEngine.ts';
import { getWordPdfProStrings } from '../src/i18n/wordPdfProStrings.ts';
import type { Language } from '../src/types/tools.ts';

async function runTests() {
  // 1. Arabic Presentation Forms Normalization & Urdu Detection
  const norm = normalizeArabicPresentationForms('\uFE8D\uFEDF\uFECC\uFEAE\uFE91\uFEF2 \uFEFB');
  assert.ok(!/[\uFB50-\uFEFF]/.test(norm), 'Should normalize Arabic presentation forms');
  assert.equal(containsUrduChars('اردو زبان میں خوش آمدید'), true);
  assert.equal(containsUrduChars('English report only'), false);
  assert.equal(cleanPdfTokenText('\u200Fتقرير\u200E   مالي'), 'تقرير مالي');

  // 2. Font Mapping & Unmatched Substitution Warnings
  const matched = resolveFontMapping('ABCDEE+IBM-Plex-Sans-Arabic', true);
  assert.equal(matched.matched, true);
  assert.equal(matched.mappedFont, 'IBM Plex Sans Arabic');

  const unmatched = resolveFontMapping('XYZABC+ProprietaryCorporateFont', true);
  assert.equal(unmatched.matched, false);
  assert.equal(unmatched.mappedFont, 'IBM Plex Sans Arabic');

  // 3. Layout Reconstruction: Headings, Lists, Multi-Column, Tables, Header/Footer, Images
  const tokensP1: PdfRichTextToken[] = [
    { pageNumber: 1, str: 'Company Annual Report 2026', x: 0.1, y: 0.04, width: 0.35, height: 0.015, fontSizePt: 9, fontName: 'Helvetica', fontFamily: 'Helvetica', isBold: false, isItalic: false },
    { pageNumber: 1, str: 'التقرير السنوي الموحد', x: 0.25, y: 0.12, width: 0.5, height: 0.03, fontSizePt: 20, fontName: 'Amiri-Bold', fontFamily: 'Amiri', isBold: true, isItalic: false },
    // Left column (prose)
    { pageNumber: 1, str: 'Left column overview paragraph line one.', x: 0.08, y: 0.22, width: 0.36, height: 0.016, fontSizePt: 11, fontName: 'Calibri', fontFamily: 'Calibri', isBold: false, isItalic: false },
    { pageNumber: 1, str: 'Left column overview paragraph line two.', x: 0.08, y: 0.245, width: 0.36, height: 0.016, fontSizePt: 11, fontName: 'Calibri', fontFamily: 'Calibri', isBold: false, isItalic: false },
    { pageNumber: 1, str: '• Bullet point item alpha', x: 0.08, y: 0.285, width: 0.34, height: 0.016, fontSizePt: 11, fontName: 'Calibri', fontFamily: 'Calibri', isBold: false, isItalic: false },
    // Right column (prose)
    { pageNumber: 1, str: 'العمود الأيمن يشرح النتائج المالية بالتفصيل.', x: 0.56, y: 0.22, width: 0.36, height: 0.016, fontSizePt: 11, fontName: 'CustomUnknown', fontFamily: 'CustomUnknown', isBold: false, isItalic: false },
    { pageNumber: 1, str: '1. البند الأول من الخطة التنفيذية.', x: 0.56, y: 0.255, width: 0.36, height: 0.016, fontSizePt: 11, fontName: 'CustomUnknown', fontFamily: 'CustomUnknown', isBold: false, isItalic: false },
    { pageNumber: 1, str: '١- البند الثاني بالترقيم العربي.', x: 0.56, y: 0.29, width: 0.36, height: 0.016, fontSizePt: 11, fontName: 'CustomUnknown', fontFamily: 'CustomUnknown', isBold: false, isItalic: false },
    // Footer
    { pageNumber: 1, str: 'Confidential Footer 1', x: 0.4, y: 0.94, width: 0.2, height: 0.012, fontSizePt: 9, fontName: 'Helvetica', fontFamily: 'Helvetica', isBold: false, isItalic: false },
  ];

  // Page 2 with ruling-line 2x2 table + repeating header/footer
  const tokensP2: PdfRichTextToken[] = [
    { pageNumber: 2, str: 'Company Annual Report 2026', x: 0.1, y: 0.04, width: 0.35, height: 0.015, fontSizePt: 9, fontName: 'Helvetica', fontFamily: 'Helvetica', isBold: false, isItalic: false },
    { pageNumber: 2, str: 'البند', x: 0.62, y: 0.24, width: 0.12, height: 0.018, fontSizePt: 11, fontName: 'IBM Plex Sans Arabic', fontFamily: 'IBM Plex Sans Arabic', isBold: true, isItalic: false },
    { pageNumber: 2, str: 'القيمة', x: 0.22, y: 0.24, width: 0.12, height: 0.018, fontSizePt: 11, fontName: 'IBM Plex Sans Arabic', fontFamily: 'IBM Plex Sans Arabic', isBold: true, isItalic: false },
    { pageNumber: 2, str: 'الإيرادات', x: 0.62, y: 0.34, width: 0.14, height: 0.018, fontSizePt: 11, fontName: 'IBM Plex Sans Arabic', fontFamily: 'IBM Plex Sans Arabic', isBold: false, isItalic: false },
    { pageNumber: 2, str: '9500', x: 0.22, y: 0.34, width: 0.1, height: 0.018, fontSizePt: 11, fontName: 'IBM Plex Sans Arabic', fontFamily: 'IBM Plex Sans Arabic', isBold: false, isItalic: false },
    { pageNumber: 2, str: 'Confidential Footer 2', x: 0.4, y: 0.94, width: 0.2, height: 0.012, fontSizePt: 9, fontName: 'Helvetica', fontFamily: 'Helvetica', isBold: false, isItalic: false },
  ];

  const rulingsP2: PdfRulingSegment[] = [
    { pageNumber: 2, orientation: 'h', x1: 0.15, y1: 0.2, x2: 0.85, y2: 0.2 },
    { pageNumber: 2, orientation: 'h', x1: 0.15, y1: 0.3, x2: 0.85, y2: 0.3 },
    { pageNumber: 2, orientation: 'h', x1: 0.15, y1: 0.4, x2: 0.85, y2: 0.4 },
    { pageNumber: 2, orientation: 'v', x1: 0.15, y1: 0.2, x2: 0.15, y2: 0.4 },
    { pageNumber: 2, orientation: 'v', x1: 0.5, y1: 0.2, x2: 0.5, y2: 0.4 },
    { pageNumber: 2, orientation: 'v', x1: 0.85, y1: 0.2, x2: 0.85, y2: 0.4 },
  ];

  const dummyPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const imagesByPage: Record<number, PdfExtractedImageAsset[]> = {
    2: [{ id: 'img-p2-1', pageNumber: 2, x: 0.2, y: 0.5, width: 0.6, height: 0.2, mimeType: 'image/png', bytes: dummyPng, widthPx: 400, heightPx: 200 }],
  };

  const reconstructed = reconstructPdfLayout({
    pageCount: 2,
    tokensByPage: { 1: tokensP1, 2: tokensP2 },
    rulingsByPage: { 2: rulingsP2 },
    imagesByPage,
  });

  assert.equal(reconstructed.headerText, 'Company Annual Report');
  assert.ok(reconstructed.unmatchedFonts.includes('CustomUnknown'));
  assert.equal(reconstructed.columnCountByPage[1], 2);

  const p1Blocks = reconstructed.blocksByPage[1];
  assert.ok(p1Blocks.some((b) => b.kind === 'heading' && b.isRtl));
  assert.ok(p1Blocks.filter((b) => b.kind === 'list-item').length >= 3);

  const p2Blocks = reconstructed.blocksByPage[2];
  const p2Table = p2Blocks.find((b) => b.kind === 'table');
  assert.ok(p2Table && p2Table.kind === 'table');
  assert.equal(p2Table.fromRulingLines, true);
  assert.equal(p2Table.rows.length, 2);
  assert.equal(p2Table.isRtl, true);

  // 4. All 3 Fidelity Modes produce valid ZIP DOCX archives with RTL BiDi & specific structures
  for (const mode of ['flowing', 'balanced', 'exact-layout'] as const) {
    const docxBytes = await buildLayoutAwareDocx({
      reconstructed,
      fidelityMode: mode,
      docTitle: 'Annual Test',
    });
    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = await zip.file('word/document.xml')!.async('text');
    assert.ok(docXml.includes('<w:bidi/>'), `${mode}: missing <w:bidi/>`);
    assert.ok(docXml.includes('<w:rtl/>'), `${mode}: missing <w:rtl/>`);
    assert.ok(docXml.includes('<w:bidiVisual/>'), `${mode}: missing <w:bidiVisual/> on RTL table`);
    assert.ok(docXml.includes('IBM Plex Sans Arabic'), `${mode}: missing Arabic fallback font`);
    assert.ok(zip.file('word/media/image1.png') !== null, `${mode}: missing embedded image`);

    if (mode === 'flowing') {
      assert.ok(!docXml.includes('<w:framePr'), 'flowing mode must omit framePr');
    } else if (mode === 'balanced') {
      assert.ok(zip.file('word/header1.xml') !== null, 'balanced mode must include header1.xml');
      assert.ok(zip.file('word/footer1.xml') !== null, 'balanced mode must include footer1.xml');
      assert.ok(docXml.includes('<w:cols w:num="2"'), 'balanced mode must include 2-column section');
    } else if (mode === 'exact-layout') {
      assert.ok(docXml.includes('<w:framePr '), 'exact-layout mode must include <w:framePr>');
    }
  }

  // 5. Markdown, TXT, and Report Generators
  const md = buildMarkdownFromLayout(reconstructed);
  assert.ok(md.includes('# التقرير السنوي الموحد'));
  assert.ok(md.includes('| --- | --- |'));
  const txt = buildPlainTextFromLayout(reconstructed);
  assert.ok(txt.includes('التقرير السنوي الموحد'));
  const htmlRep = buildConversionReportHtml({
    fileName: 'annual.pdf',
    direction: 'pdf-to-docx',
    fidelityMode: 'balanced',
    generatedAtIso: new Date().toISOString(),
    pageCount: 2,
    overallUsedOcr: true,
    avgOcrConfidence: 91,
    columnPagesCount: 1,
    detectedTablesCount: 1,
    embeddedImagesCount: 1,
    headerText: reconstructed.headerText,
    footerText: reconstructed.footerText,
    fontMappings: reconstructed.fontMappings,
    unmatchedFonts: reconstructed.unmatchedFonts,
    pageStats: [],
    warnings: [],
  });
  assert.ok(htmlRep.includes('91% avg confidence'));
  assert.ok(buildConversionReportJson({
    fileName: 'a.pdf',
    direction: 'pdf-to-docx',
    generatedAtIso: '2026-01-01',
    pageCount: 1,
    overallUsedOcr: false,
    avgOcrConfidence: null,
    columnPagesCount: 0,
    detectedTablesCount: 0,
    embeddedImagesCount: 0,
    headerText: null,
    footerText: null,
    fontMappings: [],
    unmatchedFonts: [],
    pageStats: [],
    warnings: [],
  }).includes('"fileName": "a.pdf"'));

  // 6. PDF/A-1b XMP Metadata Injection
  const rawPdf = await PDFDocument.create();
  rawPdf.addPage([595.28, 841.89]);
  const rawBytes = await rawPdf.save();
  const pdfABytes = await applyPdfAMetadataToPdf(rawBytes, 'Test Archive PDF');
  const rawStr = new TextDecoder('latin1').decode(pdfABytes);
  assert.ok(rawStr.includes('<pdfaid:part>1</pdfaid:part>'), 'PDF/A XMP part tag missing');
  assert.ok(rawStr.includes('<pdfaid:conformance>B</pdfaid:conformance>'), 'PDF/A conformance B missing');

  // 7. All 16 Locales Covered Without Empty Strings
  const allLangs: Language[] = [
    'ar', 'en', 'es', 'fr', 'de', 'it', 'pt', 'ru',
    'zh', 'ja', 'ko', 'hi', 'bn', 'tr', 'id', 'ur',
  ];
  for (const lg of allLangs) {
    const strings = getWordPdfProStrings(lg);
    for (const [k, v] of Object.entries(strings)) {
      assert.ok(typeof v === 'string' && v.trim().length > 0, `Empty string ${k} for lang ${lg}`);
    }
  }

  console.log('ALL_WORD_PDF_PRO_TESTS_PASSED');
}

void runTests();

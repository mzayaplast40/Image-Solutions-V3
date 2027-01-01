import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import {
  applyHygieneAndBatesToPdf,
  buildVerificationReportHtml,
  buildVerificationReportJson,
  inspectPdfDeepStructure,
  isValidIbanMod97,
  isValidLuhn,
  maskDisplayValue,
  normalizeDigitsForMatching,
  scanPagesForSensitiveData,
  scanPdfContentStreamsForStrings,
  validateEgyptianNationalId,
  validateSaudiOrUaeId,
  type SensitiveFindingType,
} from '../src/lib/pdfRedactProEngine.ts';
import { PDF_REDACT_PRO_UI } from '../src/i18n/pdfRedactProStrings.ts';
import type { PdfExtractedPageText } from '../src/lib/pdfExtractEngine.ts';

const ALL_TRUE: Record<SensitiveFindingType, boolean> = {
  email: true,
  phone: true,
  iban: true,
  card: true,
  'national-id': true,
  'api-key': true,
  dob: true,
  custom: true,
};

async function runTests() {
  // 1. Arabic-Indic & Persian digit normalization (strict 1:1 character index preservation)
  const rawArPhone = '+٢٠ ١٠٠ ٥٥٥ ٨٤٢١';
  const normPhone = normalizeDigitsForMatching(rawArPhone);
  assert.equal(normPhone, '+20 100 555 8421');
  assert.equal(normPhone.length, rawArPhone.length);

  // 2. Luhn & IBAN Mod-97 validation
  assert.equal(isValidLuhn('4111 1111 1111 1111'), true);
  assert.equal(isValidLuhn('4111 1111 1111 1112'), false);
  assert.equal(isValidIbanMod97('SA03 8000 0000 6080 1016 7519'), true);
  assert.equal(isValidIbanMod97('SA03 8000 0000 6080 1016 7510'), false);

  // 3. National ID validators (Egyptian 14-digit DOB check + Saudi/UAE)
  assert.deepEqual(validateEgyptianNationalId('29805120104591'), {
    valid: true,
    birthDate: '1998-05-12',
  });
  // Month 13 -> invalid calendar DOB
  assert.equal(validateEgyptianNationalId('29813120104591').valid, false);
  // Governorate 99 -> invalid governorate code
  assert.equal(validateEgyptianNationalId('29805129904591').valid, false);
  // Arabic-Indic Egyptian ID
  assert.equal(validateEgyptianNationalId('٢٩٨٠٥١٢٠١٠٤٥٩١').valid, true);

  assert.equal(validateSaudiOrUaeId('1045678912').kind, 'SA-NID');
  assert.equal(validateSaudiOrUaeId('784-1992-1234567-8').kind, 'UAE-EID');

  // 4. Multi-category auto-detection + bounding box mapping + overlap deduplication
  const syntheticPages: PdfExtractedPageText[] = [
    {
      pageNumber: 1,
      hasArabic: true,
      text: '',
      tokens: [
        { pageNumber: 1, str: 'tarek@example-corp.org', x: 0.1, y: 0.1, width: 0.25, height: 0.02 },
        { pageNumber: 1, str: '+٢٠-١٠٠-٥٥٥-٨٤٢١', x: 0.1, y: 0.15, width: 0.22, height: 0.02 },
        { pageNumber: 1, str: 'SA03 8000 0000 6080 1016 7519', x: 0.1, y: 0.2, width: 0.35, height: 0.02 },
        { pageNumber: 1, str: '4111-1111-1111-1111', x: 0.1, y: 0.25, width: 0.28, height: 0.02 },
        { pageNumber: 1, str: '٢٩٨٠٥١٢٠١٠٤٥٩١', x: 0.1, y: 0.3, width: 0.2, height: 0.02 },
        { pageNumber: 1, str: 'sk_live_51N9xYzAbCdEfGhIjKlMnOpQr', x: 0.1, y: 0.35, width: 0.4, height: 0.02 },
        { pageNumber: 1, str: '1992-07-14', x: 0.1, y: 0.4, width: 0.14, height: 0.02 },
        { pageNumber: 1, str: 'Project-Falcon-77', x: 0.1, y: 0.45, width: 0.22, height: 0.02 },
      ],
    },
  ];

  const findings = scanPagesForSensitiveData(syntheticPages, {
    enabledTypes: ALL_TRUE,
    customWordsText: 'Falcon',
    customRegexText: '/Project-Falcon-\\d{2}/g',
  });

  const foundTypes = new Set(findings.map((f) => f.type));
  for (const expected of ['email', 'phone', 'iban', 'card', 'national-id', 'api-key', 'dob', 'custom'] as SensitiveFindingType[]) {
    assert.equal(foundTypes.has(expected), true, `Missing detected category: ${expected}`);
  }
  assert.ok(findings.every((f) => f.box.width > 0 && f.box.height > 0 && f.box.x >= 0 && f.box.y >= 0));
  assert.equal(maskDisplayValue('tarek@example-corp.org').includes('tarek'), false);

  // 5. Hygiene presets + Deep structural inspection + Content streams
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle('Secret Merger Deal');
  doc.setAuthor('Jane Doe');
  doc.setCreator('Word');
  doc.setProducer('Pipeline');
  doc.setCreationDate(new Date('2026-01-01T00:00:00Z'));

  const page = doc.addPage([600, 800]);
  page.drawText('Employee NID 29805120104591 secret', { x: 50, y: 700, size: 12, font });

  // Inject XMP, PieceInfo, JavaScript OpenAction, OCG hidden layer, Comment annot, Thumb, EmbeddedFiles
  const xmpStream = doc.context.stream('<x:xmpmeta/>', { Type: PDFName.of('Metadata'), Subtype: PDFName.of('XML') });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmpStream));
  doc.catalog.set(PDFName.of('PieceInfo'), PDFDict.withContext(doc.context));
  doc.catalog.set(PDFName.of('OpenAction'), PDFDict.withContext(doc.context));
  const ocgs = PDFArray.withContext(doc.context);
  ocgs.push(doc.context.register(PDFDict.withContext(doc.context)));
  const ocProps = PDFDict.withContext(doc.context);
  ocProps.set(PDFName.of('OCGs'), ocgs);
  doc.catalog.set(PDFName.of('OCProperties'), ocProps);
  const annot = PDFDict.withContext(doc.context);
  annot.set(PDFName.of('Subtype'), PDFName.of('Text'));
  annot.set(PDFName.of('Contents'), PDFString.of('Internal note'));
  const annots = PDFArray.withContext(doc.context);
  annots.push(doc.context.register(annot));
  page.node.set(PDFName.of('Annots'), annots);
  page.node.set(PDFName.of('Thumb'), doc.context.register(doc.context.stream('thumb')));
  const namesDict = PDFDict.withContext(doc.context);
  namesDict.set(PDFName.of('EmbeddedFiles'), PDFDict.withContext(doc.context));
  doc.catalog.set(PDFName.of('Names'), namesDict);

  const dirtyBytes = await doc.save({ useObjectStreams: false });

  // Check raw content stream scanner detects NID pre-redaction
  const streamHitsBefore = await scanPdfContentStreamsForStrings(dirtyBytes, ['29805120104591']);
  assert.ok(streamHitsBefore >= 1);

  const deepBefore = await inspectPdfDeepStructure(dirtyBytes);
  assert.equal(deepBefore.xmpPresent, true);
  assert.equal(deepBefore.javascriptPresent, true);
  assert.equal(deepBefore.hiddenLayersCount, 1);
  assert.equal(deepBefore.annotationsCount, 1);
  assert.equal(deepBefore.thumbnailsCount, 1);
  assert.equal(deepBefore.attachmentsCount, 1);

  // Anonymize author/date only preserves Title
  const anonRes = await applyHygieneAndBatesToPdf(dirtyBytes, { preset: 'anonymize-author-date' });
  const anonDoc = await PDFDocument.load(anonRes.pdfBytes, { updateMetadata: false });
  assert.equal(anonDoc.getTitle(), 'Secret Merger Deal');
  assert.equal(anonDoc.getAuthor(), undefined);

  // Safe to share strips ALL structural residue
  const safeRes = await applyHygieneAndBatesToPdf(dirtyBytes, { preset: 'safe-to-share' });
  const deepAfterSafe = await inspectPdfDeepStructure(safeRes.pdfBytes);
  assert.equal(deepAfterSafe.metadataKeysCount, 0);
  assert.equal(deepAfterSafe.xmpPresent, false);
  assert.equal(deepAfterSafe.javascriptPresent, false);
  assert.equal(deepAfterSafe.hiddenLayersCount, 0);
  assert.equal(deepAfterSafe.annotationsCount, 0);
  assert.equal(deepAfterSafe.thumbnailsCount, 0);
  assert.equal(deepAfterSafe.attachmentsCount, 0);
  assert.equal(deepAfterSafe.pieceInfoPresent, false);

  // Legal preset burns Bates stamps
  const legalRes = await applyHygieneAndBatesToPdf(safeRes.pdfBytes, {
    preset: 'legal',
    bates: { enabled: true, prefix: 'CASE-', startNumber: 12, digits: 4, position: 'bottom-right' },
  });
  assert.equal(legalRes.batesAppliedPages, 1);
  const batesHits = await scanPdfContentStreamsForStrings(legalRes.pdfBytes, ['CASE-0012']);
  assert.ok(batesHits >= 1);

  // 6. Verification Reports (JSON & RTL HTML) — counts-only invariant
  const reportObj = {
    passed: true,
    checkedAtIso: '2026-12-31T12:00:00.000Z',
    fileName: 'contract.pdf',
    pageCount: 2,
    redactedPages: [1],
    redactionBoxCount: 5,
    redactionStyle: 'pattern' as const,
    rasterizedAllPages: false,
    hygienePreset: 'safe-to-share' as const,
    batesStampedPages: 0,
    countsOnlyLog: true,
    countsByCategory: { email: 2, 'national-id': 1, phone: 2 },
    checks: {
      textLayerClean: true,
      remainingCharsOnRedactedPages: 0,
      residualTextLayerHits: 0,
      contentStreamsClean: true,
      residualContentStreamHits: 0,
      annotationsCount: 0,
      formFieldsCount: 0,
      bookmarksCount: 0,
      attachmentsCount: 0,
      metadataKeysCount: 0,
      xmpPresent: false,
      javascriptPresent: false,
      hiddenLayersCount: 0,
      thumbnailsCount: 0,
    },
  };

  const jsonText = buildVerificationReportJson(reportObj);
  const htmlAr = buildVerificationReportHtml(reportObj, true, PDF_REDACT_PRO_UI.ar.reportLabels);
  assert.ok(htmlAr.includes('dir="rtl"'));
  assert.ok(htmlAr.includes('dir="ltr"'));
  assert.equal(jsonText.includes('29805120104591'), false);
  assert.equal(htmlAr.includes('tarek@example-corp.org'), false);

  // 7. All 16 locales defined cleanly
  assert.equal(Object.keys(PDF_REDACT_PRO_UI).length, 16);

  console.log('ALL_PDF_REDACT_PRO_TESTS_PASSED');
}

void runTests();

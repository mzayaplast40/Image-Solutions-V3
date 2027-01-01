import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { repairCorruptPdfTokenText } from '../src/lib/pdfExtractEngine.ts';
import {
  buildCsvFromPdfTables,
  buildExcelFromPdfTables,
  buildExtractedTablesFromTokens,
  computeTableColumnTotals,
  matrixHasGarbledOrGreekEncoding,
  parseSmartNumber,
} from '../src/lib/pdfTableSplitterPure.ts';

async function runTests() {
  // 1. Greek / broken CMap detection & deterministic shifted CMap repair
  const greekPages = [
    {
      pageNumber: 1,
      headers: ['αβγδε', 'ζηθικ'],
      rows: [['λμνξο', '100']],
      numericColumns: [1],
      columnTotals: [null, 100],
      isRtl: false,
    },
  ];
  assert.equal(
    matrixHasGarbledOrGreekEncoding(greekPages),
    true,
    'Should flag Greek-garbled PDF table cells for OCR recovery'
  );

  // Shifted CMap token: 'ا' (0xFE8D - 0xFB00 = 0x038D), 'ل' (0xFEDD -> 0x03DD)...
  // Test known shifted chars round-trip cleanly into Arabic
  const shiftedToken = String.fromCharCode(0xfe8d - 0xfb00, 0xfedf - 0xfb00);
  const repaired = repairCorruptPdfTokenText(shiftedToken);
  assert.equal(repaired.wasRepaired, true);
  assert.match(repaired.text, /[\u0600-\u06FF]/);

  // 2. Arabic-Indic & Persian/Urdu digit + Arabic currency parsing
  assert.equal(parseSmartNumber('١٬٢٥٠٫٥٠ ر.س'), 1250.5);
  assert.equal(parseSmartNumber('۴۰۰ ريال'), 400);
  assert.equal(parseSmartNumber('غير رقمي'), null);

  // 3. RTL multi-word cell & RTL column ordering from normalized tokens
  const arabicTokens = [
    // Header row (top, y=0.10): right column "الإجمالي", left column "اسم الصنف"
    { pageNumber: 1, str: 'الإجمالي', x: 0.15, y: 0.1, width: 0.1, height: 0.02 },
    { pageNumber: 1, str: 'الصنف', x: 0.65, y: 0.1, width: 0.08, height: 0.02 },
    { pageNumber: 1, str: 'اسم', x: 0.75, y: 0.1, width: 0.06, height: 0.02 },
    // Data row 1 (y=0.18)
    { pageNumber: 1, str: '٢٥٠', x: 0.15, y: 0.18, width: 0.06, height: 0.02 },
    { pageNumber: 1, str: 'ذهبية', x: 0.64, y: 0.18, width: 0.08, height: 0.02 },
    { pageNumber: 1, str: 'ساعة', x: 0.74, y: 0.18, width: 0.07, height: 0.02 },
    // Data row 2 (y=0.26)
    { pageNumber: 1, str: '١٥٠', x: 0.15, y: 0.26, width: 0.06, height: 0.02 },
    { pageNumber: 1, str: 'ذكي', x: 0.65, y: 0.26, width: 0.06, height: 0.02 },
    { pageNumber: 1, str: 'قلم', x: 0.73, y: 0.26, width: 0.06, height: 0.02 },
  ];

  const extractedRtl = buildExtractedTablesFromTokens(arabicTokens, {
    direction: 'auto',
    firstRowHeader: true,
    xGapThreshold: 14,
  });

  assert.equal(extractedRtl.length, 1);
  assert.equal(extractedRtl[0].isRtl, true);
  assert.deepEqual(extractedRtl[0].headers, ['اسم الصنف', 'الإجمالي']);
  assert.deepEqual(extractedRtl[0].rows[0], ['ساعة ذهبية', '٢٥٠']);
  assert.deepEqual(extractedRtl[0].rows[1], ['قلم ذكي', '١٥٠']);
  assert.deepEqual(extractedRtl[0].numericColumns, [1]);
  assert.deepEqual(extractedRtl[0].columnTotals, [null, 400]);
  assert.equal(matrixHasGarbledOrGreekEncoding(extractedRtl), false);

  // 4. UTF-8 BOM + CRLF CSV check
  const csv = buildCsvFromPdfTables(extractedRtl);
  assert.ok(csv.startsWith('\uFEFFPage,اسم الصنف,الإجمالي\r\n'));
  assert.ok(csv.includes('1,ساعة ذهبية,٢٥٠\r\n'));

  // 5. Excel RTL sheet view, localized totals row, and duplicate page-sheet safety
  const duplicatedPages = [
    extractedRtl[0],
    { ...extractedRtl[0], rows: [['منتج آخر', '٥٠']], columnTotals: [null, 50] },
  ];
  const xlsxBytes = await buildExcelFromPdfTables(duplicatedPages, {
    splitByPage: true,
    includeTotalsRow: true,
    totalsLabel: 'الإجمالي',
  });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBytes.buffer as ArrayBuffer);
  assert.equal(wb.worksheets.length, 2);
  assert.equal(wb.worksheets[0].name, 'Page_1');
  assert.equal(wb.worksheets[1].name, 'Page_1_2');
  assert.equal(wb.worksheets[0].views?.[0]?.rightToLeft, true);
  assert.equal(wb.worksheets[0].getRow(4).getCell(1).value, 'الإجمالي');
  assert.equal(wb.worksheets[0].getRow(4).getCell(2).value, 400);

  // 6. computeTableColumnTotals edge check
  const totals = computeTableColumnTotals(
    [
      ['ألف', '١٠٠ ر.س'],
      ['باء', '٢٠٠٫٥ ريال'],
    ],
    2
  );
  assert.deepEqual(totals.numericColumns, [1]);
  assert.deepEqual(totals.columnTotals, [null, 300.5]);

  console.log('ALL PDF TABLE SPLITTER PRO TESTS PASSED (6/6)');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});

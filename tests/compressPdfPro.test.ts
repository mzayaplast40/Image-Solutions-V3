import assert from 'node:assert/strict';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, rgb } from 'pdf-lib';
import { compressPdfContentAware } from '../src/lib/compressPdfPro/pdfObjectCompressor.ts';
import {
  buildBatchCsvReport,
  buildTargetSearchSchedule,
  resolveTargetBytes,
  runIterativeTargetSearch,
} from '../src/lib/compressPdfPro/targetSearch.ts';
import {
  DEFAULT_COMPRESS_PRO_CONFIG,
  HARD_CAP_TARGET_PASSES,
  type ImageReencodeRequest,
  type ImageReencodeResult,
} from '../src/lib/compressPdfPro/types.ts';

async function buildTestPdfWithDuplicateAndMetadata(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Secret Title');
  doc.setAuthor('Private Author');
  const font = await doc.embedFont(StandardFonts.Helvetica);

  // Create a 120x120 raw DeviceRGB image stream (43,200 bytes raw) and attach it twice to test dedupe + compression.
  const w = 120;
  const h = 120;
  const rawRgb = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i += 1) {
    rawRgb[i * 3] = (i * 7) & 255;
    rawRgb[i * 3 + 1] = (i * 13) & 255;
    rawRgb[i * 3 + 2] = (i * 19) & 255;
  }

  const imgDict1 = doc.context.obj({
    Type: 'XObject',
    Subtype: 'Image',
    Width: w,
    Height: h,
    ColorSpace: 'DeviceRGB',
    BitsPerComponent: 8,
    Length: rawRgb.byteLength,
  });
  const imgRef1 = doc.context.register(PDFRawStream.of(imgDict1, rawRgb));

  // Exact duplicate image stream
  const imgDict2 = doc.context.obj({
    Type: 'XObject',
    Subtype: 'Image',
    Width: w,
    Height: h,
    ColorSpace: 'DeviceRGB',
    BitsPerComponent: 8,
    Length: rawRgb.byteLength,
  });
  const imgRef2 = doc.context.register(PDFRawStream.of(imgDict2, rawRgb));

  const p1 = doc.addPage([595, 842]);
  p1.drawText('Selectable Text Guarantee Page 1', { x: 40, y: 760, size: 16, font, color: rgb(0, 0, 0) });
  p1.node.Resources()?.set(PDFName.of('XObject'), doc.context.obj({ Im1: imgRef1 }));

  const p2 = doc.addPage([595, 842]);
  p2.drawText('Selectable Text Guarantee Page 2', { x: 40, y: 760, size: 16, font, color: rgb(0, 0, 0) });
  p2.node.Resources()?.set(PDFName.of('XObject'), doc.context.obj({ Im2: imgRef2 }));

  return doc.save({ useObjectStreams: false });
}

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

await test('resolveTargetBytes handles presets and custom KB accurately', () => {
  assert.equal(resolveTargetBytes({ ...DEFAULT_COMPRESS_PRO_CONFIG, targetSizePreset: 'none' }), null);
  assert.equal(resolveTargetBytes({ ...DEFAULT_COMPRESS_PRO_CONFIG, targetSizePreset: '500kb' }), 500 * 1024);
  assert.equal(resolveTargetBytes({ ...DEFAULT_COMPRESS_PRO_CONFIG, targetSizePreset: '1mb' }), 1024 * 1024);
  assert.equal(
    resolveTargetBytes({ ...DEFAULT_COMPRESS_PRO_CONFIG, targetSizePreset: 'custom', customTargetKb: 320 }),
    320 * 1024
  );
});

await test('buildTargetSearchSchedule enforces hard cap of 8 passes', () => {
  const sched = buildTargetSearchSchedule({ ...DEFAULT_COMPRESS_PRO_CONFIG, targetDpi: 300, jpegQuality: 0.92 }, 20);
  assert.ok(sched.length >= 1 && sched.length <= HARD_CAP_TARGET_PASSES);
  assert.ok(sched[0].dpi >= sched[sched.length - 1].dpi);
});

await test('runIterativeTargetSearch stops when target met and reports unreachable honestly', async () => {
  const schedule = [
    { dpi: 150, quality: 0.7, colorMode: 'color' as const },
    { dpi: 120, quality: 0.5, colorMode: 'color' as const },
    { dpi: 96, quality: 0.35, colorMode: 'grayscale' as const },
  ];

  const metRun = await runIterativeTargetSearch({
    targetBytes: 500,
    schedule,
    executePass: async (_c, pass) => ({ bytes: new Uint8Array(pass === 2 ? 420 : 800) }),
  });
  assert.equal(metRun.targetMet, true);
  assert.equal(metRun.attempts.length, 2);
  assert.equal(metRun.best.bytes.byteLength, 420);

  const missedRun = await runIterativeTargetSearch({
    targetBytes: 200,
    schedule,
    executePass: async (_c, pass) => ({ bytes: new Uint8Array(900 - pass * 100) }),
  });
  assert.equal(missedRun.targetMet, false);
  assert.equal(missedRun.attempts.length, 3);
  assert.equal(missedRun.best.bytes.byteLength, 600);
});

await test('compressPdfContentAware strips metadata, dedupes images, compresses smaller, and preserves text', async () => {
  const srcBytes = await buildTestPdfWithDuplicateAndMetadata();
  const mockReencoder = async (req: ImageReencodeRequest): Promise<ImageReencodeResult> => {
    // Pretend JPEG encoder produced a compact 400-byte JPEG
    const tiny = new Uint8Array(400);
    tiny[0] = 0xff;
    tiny[1] = 0xd8;
    return {
      bytes: tiny.buffer,
      width: req.targetWidth,
      height: req.targetHeight,
      mimeType: 'image/jpeg',
    };
  };

  const res = await compressPdfContentAware(srcBytes, DEFAULT_COMPRESS_PRO_CONFIG, mockReencoder);
  assert.equal(res.textPreserved, true);
  assert.equal(res.metadataStripped, true);
  assert.equal(res.dedupedImagesCount, 1);
  assert.equal(res.imagesCompressed, 1);
  assert.ok(res.bytes.byteLength < srcBytes.byteLength);
  assert.equal(res.pageStats.length, 2);
  assert.equal(res.pageStats[0].hasSelectableText, true);
  assert.equal(res.pageStats[1].hasSelectableText, true);
});

await test('compressPdfContentAware skips images when re-encoded stream would be larger', async () => {
  const srcBytes = await buildTestPdfWithDuplicateAndMetadata();
  const bloatedReencoder = async (req: ImageReencodeRequest): Promise<ImageReencodeResult> => {
    // Intentionally return larger payload than raw image
    const huge = new Uint8Array(200_000);
    return {
      bytes: huge.buffer,
      width: req.targetWidth,
      height: req.targetHeight,
      mimeType: 'image/jpeg',
    };
  };

  const res = await compressPdfContentAware(srcBytes, DEFAULT_COMPRESS_PRO_CONFIG, bloatedReencoder);
  assert.equal(res.imagesCompressed, 0);
  assert.equal(res.imagesSkippedLarger, 1);
});

await test('buildBatchCsvReport emits RFC 4180 CSV with UTF-8 BOM', () => {
  const csv = buildBatchCsvReport([
    {
      fileName: 'contract, "final".pdf',
      originalBytes: 100000,
      outputBytes: 40000,
      savedBytes: 60000,
      savedPercent: 60,
      pagesBefore: 4,
      pagesAfter: 3,
      imagesCompressed: 2,
      textPreserved: true,
      targetMet: true,
      status: 'ok',
    },
  ]);
  assert.ok(csv.startsWith('\uFEFFFile Name,Status'));
  assert.ok(csv.includes('"contract, ""final"".pdf"'));
  assert.ok(csv.includes('60.0'));
});

console.log(`ALL ${passed} COMPRESS PDF PRO TESTS PASSED`);

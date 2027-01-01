import assert from 'node:assert/strict';
import {
  computePsnrDb,
  computeResizeFit,
  computeSsim,
  measureQuality,
  quantizeRgbaPalette,
  stripJpegExifSegments,
} from '../src/lib/compressPro/qualityMetrics.ts';
import {
  buildSavingsCsv,
  calcSavingsPct,
  decodePresetString,
  encodePresetString,
} from '../src/lib/compressPro/presets.ts';
import { DEFAULT_CODEC_OPTIONS, type BatchCompressItem } from '../src/lib/compressPro/types.ts';

function makeRgbaPattern(w: number, h: number, offset = 0): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      out[idx] = Math.min(255, Math.max(0, ((x * 13 + y * 7) % 256) + offset));
      out[idx + 1] = Math.min(255, Math.max(0, ((x * 5 + y * 17) % 256) + offset));
      out[idx + 2] = Math.min(255, Math.max(0, ((x * 19 + y * 3) % 256) + offset));
      out[idx + 3] = 255;
    }
  }
  return out;
}

// 1. Resize fit preserves aspect ratio and never upscales
const fit1 = computeResizeFit(4000, 2000, 1000, 1000);
assert.equal(fit1.width, 1000);
assert.equal(fit1.height, 500);
const fit2 = computeResizeFit(800, 600, 2000, 2000);
assert.equal(fit2.width, 800);
assert.equal(fit2.height, 600);

// 2. PSNR: identical = 99.9, modified < 99.9
const imgA = makeRgbaPattern(32, 32, 0);
const imgB = new Uint8ClampedArray(imgA);
for (let y = 0; y < 32; y++) {
  for (let x = 0; x < 32; x++) {
    const idx = (y * 32 + x) * 4;
    if (x < 16) {
      imgB[idx] = 255 - imgB[idx];
      imgB[idx + 1] = 255 - imgB[idx + 1];
      imgB[idx + 2] = 255 - imgB[idx + 2];
    }
  }
}
assert.equal(computePsnrDb(imgA, imgA, 32, 32), 99.9);
assert.ok(computePsnrDb(imgA, imgB, 32, 32) < 40);

// 3. SSIM: identical = 1.0, noisy < 1.0
const ssimSame = computeSsim(imgA, imgA, 32, 32);
const ssimDiff = computeSsim(imgA, imgB, 32, 32);
assert.ok(ssimSame !== null && Math.abs(ssimSame - 1) < 1e-4);
assert.ok(ssimDiff !== null && ssimDiff < 0.99);

// 4. measureQuality: uses SSIM on normal image, falls back to PSNR on tiny (<8px) image
const qNormal = measureQuality(imgA, imgB, 32, 32);
assert.equal(qNormal.metricKind, 'ssim');
const tinyA = makeRgbaPattern(4, 4, 0);
const tinyB = makeRgbaPattern(4, 4, 10);
const qTiny = measureQuality(tinyA, tinyB, 4, 4);
assert.equal(qTiny.metricKind, 'psnr');

// 5. PNG palette quantization reduces distinct RGB colors (maxColors=8 -> 2x2x2 cube = <=8 colors)
const quantized = quantizeRgbaPalette(imgA, 32, 32, 8);
const uniqueColors = new Set<number>();
for (let i = 0; i < quantized.length; i += 4) {
  uniqueColors.add((quantized[i] << 16) | (quantized[i + 1] << 8) | quantized[i + 2]);
}
assert.ok(uniqueColors.size <= 8, `Expected <=8 unique colors, got ${uniqueColors.size}`);

// 6. JPEG EXIF segment stripper removes APP1 while keeping SOI and SOS payload
const fakeJpeg = new Uint8Array([
  0xff, 0xd8, // SOI
  0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66, // APP1 "Exif" (len 6 incl 2-byte len)
  0xff, 0xda, 0x00, 0x03, 0x01, // SOS
  0xaa, 0xbb, 0xff, 0xd9, // data + EOI
]);
const stripped = stripJpegExifSegments(fakeJpeg);
assert.equal(stripped[0], 0xff);
assert.equal(stripped[1], 0xd8);
assert.equal(stripped[2], 0xff);
assert.equal(stripped[3], 0xda);
assert.ok(stripped.length < fakeJpeg.length);

// 7. Shareable preset string round-trip & invalid rejection
const encoded = encodePresetString({ ...DEFAULT_CODEC_OPTIONS, codec: 'avif', quality: 68, maxWidth: 1440 }, 180);
const decoded = decodePresetString(encoded);
assert.ok(decoded !== null);
assert.equal(decoded.options.codec, 'avif');
assert.equal(decoded.options.quality, 68);
assert.equal(decoded.options.maxWidth, 1440);
assert.equal(decoded.targetKb, 180);
assert.equal(decodePresetString('invalid:preset'), null);

// 8. Savings CSV escapes commas & quotes properly
const mockItem: BatchCompressItem = {
  id: '1',
  file: new File(['abc'], 'photo, "hero".png', { type: 'image/png' }),
  name: 'photo, "hero".png',
  originalBytes: 1000,
  status: 'done',
  progress: 100,
  override: {},
  outcome: {
    blob: new Blob(['x']),
    bytes: 400,
    width: 100,
    height: 100,
    mimeType: 'image/webp',
    ext: 'webp',
    codec: 'webp',
    engineUsed: 'canvas-fallback',
    warning: null,
    durationMs: 12,
    metrics: { ssim: 0.96, psnrDb: 38.2, metricKind: 'ssim' },
  },
  error: null,
  previewUrl: '',
  resultUrl: null,
  metTarget: null,
};
const csv = buildSavingsCsv([mockItem]);
assert.ok(csv.includes('"photo, ""hero"".png"'));
assert.ok(csv.includes(',60,'));
assert.equal(calcSavingsPct(1000, 400), 60);

console.log('compressPro unit tests: ALL PASSED (8/8)');

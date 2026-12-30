import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStitchLayoutPlan,
  computeHorizontalOverlap,
  computeOutputParts,
  computePanoramaShift,
  computeVerticalOverlap,
  detectRepeatingBands,
} from '../src/lib/longScreenshotStitcher/stitchMath.ts';
import { LONG_SCREENSHOT_STITCHER_STRINGS } from '../src/i18n/longScreenshotStitcherStrings.ts';
import type { GrayscaleStrip } from '../src/lib/longScreenshotStitcher/stitchTypes.ts';

function makeDeterministicFeed(w: number, h: number): Uint8Array {
  const buf = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Rich non-repeating structured pattern (text-bar & bubble-like bands)
      const band = Math.floor(y / 14);
      const localY = y % 14;
      const hash = ((band * 73 + x * 19 + localY * 31) ^ (band * x * 11)) & 0xff;
      const bar = localY >= 3 && localY <= 10 && x >= 10 && x < w - 10 ? hash : 242;
      buf[y * w + x] = bar;
    }
  }
  return buf;
}

function sliceVerticalFrame(
  feed: Uint8Array,
  w: number,
  scrollY: number,
  frameH: number,
  headerH: number,
  footerH: number,
  id: string
): GrayscaleStrip {
  const luma = new Uint8Array(w * frameH);
  // Sticky top header
  for (let y = 0; y < headerH; y++) {
    for (let x = 0; x < w; x++) {
      luma[y * w + x] = (x + y * 3) % 40 < 15 ? 25 : 200;
    }
  }
  // Scrolling body
  const bodyH = frameH - headerH - footerH;
  for (let y = 0; y < bodyH; y++) {
    for (let x = 0; x < w; x++) {
      luma[(headerH + y) * w + x] = feed[(scrollY + y) * w + x];
    }
  }
  // Fixed bottom keyboard / composer
  for (let y = frameH - footerH; y < frameH; y++) {
    for (let x = 0; x < w; x++) {
      luma[y * w + x] = x % 12 < 8 ? 55 : 225;
    }
  }
  return {
    id,
    srcWidth: w * 4,
    srcHeight: frameH * 4,
    width: w,
    height: frameH,
    luma,
  };
}

test('detectRepeatingBands identifies sticky header and footer across scrolling frames', () => {
  const w = 100;
  const feed = makeDeterministicFeed(w, 420);
  const f1 = sliceVerticalFrame(feed, w, 0, 140, 16, 20, 'f1');
  const f2 = sliceVerticalFrame(feed, w, 60, 140, 16, 20, 'f2');
  const f3 = sliceVerticalFrame(feed, w, 120, 140, 16, 20, 'f3');

  const bands = detectRepeatingBands([f1, f2, f3], true);
  assert.ok(bands.topRatio >= 0.09 && bands.topRatio <= 0.14, `unexpected topRatio ${bands.topRatio}`);
  assert.ok(
    bands.bottomRatio >= 0.12 && bands.bottomRatio <= 0.17,
    `unexpected bottomRatio ${bands.bottomRatio}`
  );
});

test('computeVerticalOverlap recovers the true vertical overlap offset after band trimming', () => {
  const w = 100;
  const frameH = 140;
  const headerH = 16;
  const footerH = 20;
  const bodyH = frameH - headerH - footerH; // 104
  const step = 64; // overlap inside body = 40 strip px => 160 src px
  const feed = makeDeterministicFeed(w, 400);

  const f1 = sliceVerticalFrame(feed, w, 0, frameH, headerH, footerH, 'f1');
  const f2 = sliceVerticalFrame(feed, w, step, frameH, headerH, footerH, 'f2');
  const bands = detectRepeatingBands([f1, f2], true);

  const seam = computeVerticalOverlap(f1, f2, bands.topRatio, bands.bottomRatio);
  const expectedOverlapSrc = (bodyH - step) * 4;
  assert.ok(
    Math.abs(seam.overlapPx - expectedOverlapSrc) <= 12,
    `expected ~${expectedOverlapSrc}px overlap, got ${seam.overlapPx}px`
  );
  assert.ok(seam.confidence >= 0.7, `expected high confidence, got ${seam.confidence}`);
  assert.equal(seam.lowConfidence, false);
});

test('computeHorizontalOverlap matches shifted side-by-side frames', () => {
  const fullW = 240;
  const h = 100;
  const full = makeDeterministicFeed(fullW, h);
  const frameW = 140;
  const shiftX = 92; // true overlap = 48 strip px => 96 src px

  const makeSlice = (startX: number, id: string): GrayscaleStrip => {
    const luma = new Uint8Array(frameW * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < frameW; x++) {
        luma[y * frameW + x] = full[y * fullW + (startX + x)];
      }
    }
    return { id, srcWidth: frameW * 2, srcHeight: h * 2, width: frameW, height: h, luma };
  };

  const seam = computeHorizontalOverlap(makeSlice(0, 'a'), makeSlice(shiftX, 'b'));
  assert.ok(Math.abs(seam.overlapPx - 96) <= 10, `expected ~96px overlap, got ${seam.overlapPx}px`);
  assert.ok(seam.confidence >= 0.65);
});

test('computePanoramaShift returns valid horizontal overlap and bounded vertical drift', () => {
  const fullW = 260;
  const fullH = 140;
  const full = makeDeterministicFeed(fullW, fullH);
  const fw = 150;
  const fh = 110;
  const cut = (sx: number, sy: number, id: string): GrayscaleStrip => {
    const luma = new Uint8Array(fw * fh);
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        luma[y * fw + x] = full[(sy + y) * fullW + (sx + x)];
      }
    }
    return { id, srcWidth: fw, srcHeight: fh, width: fw, height: fh, luma };
  };

  const seam = computePanoramaShift(cut(0, 10, 'p1'), cut(90, 16, 'p2'));
  assert.ok(seam.overlapPx >= 45 && seam.overlapPx <= 75, `unexpected overlap ${seam.overlapPx}`);
  assert.ok(Math.abs(seam.shiftCrossPx - 6) <= 6, `unexpected vertical shift ${seam.shiftCrossPx}`);
});

test('buildStitchLayoutPlan removes trimmed bands and overlaps cleanly', () => {
  const layout = buildStitchLayoutPlan(
    [
      { id: '1', width: 500, height: 1000, name: '1.png' },
      { id: '2', width: 500, height: 1000, name: '2.png' },
    ],
    [
      {
        fromId: '1',
        toId: '2',
        overlapPx: 200,
        shiftCrossPx: 0,
        confidence: 0.92,
        lowConfidence: false,
        autoOverlapPx: 200,
        manualOverride: false,
      },
    ],
    { topRatio: 0.1, bottomRatio: 0.1, topConfidence: 0.9, bottomConfidence: 0.9 },
    { orientation: 'vertical', trimHeaders: true, trimFooters: true }
  );

  // Frame 1: 0..900 (900px)  | Frame 2: topTrim 100 + overlap 200 = 300..1000 (700px)
  assert.equal(layout.totalHeight, 1600);
  assert.equal(layout.totalWidth, 500);
});

test('computeOutputParts splits ultra-tall images within canvas edge limit & page presets', () => {
  const autoParts = computeOutputParts(1080, 40000, 'vertical', 'none', 16000);
  assert.equal(autoParts.length, 3);
  assert.equal(autoParts[0].height, 16000);
  assert.equal(autoParts[2].height, 8000);

  const a4Parts = computeOutputParts(1000, 3200, 'vertical', 'a4', 16000);
  assert.equal(a4Parts.length, 3);

  const storyParts = computeOutputParts(1080, 4000, 'vertical', 'story-1080x1920', 16000);
  assert.equal(storyParts.length, 3);
});

test('LONG_SCREENSHOT_STITCHER_STRINGS defines all 16 supported languages', () => {
  const expected = [
    'ar',
    'en',
    'es',
    'fr',
    'de',
    'pt',
    'it',
    'ru',
    'zh',
    'ja',
    'ko',
    'hi',
    'bn',
    'tr',
    'id',
    'ur',
  ];
  for (const code of expected) {
    assert.ok(code in LONG_SCREENSHOT_STITCHER_STRINGS, `missing locale ${code}`);
  }
});

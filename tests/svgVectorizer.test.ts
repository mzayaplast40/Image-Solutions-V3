import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDxfFromVectorResult,
  computeFidelityMetrics,
  computeOtsuThreshold,
  quantizeOklabKMeans,
  traceBinaryMaskPotrace,
  vectorizeRgbaBuffer,
} from '../src/lib/svgVectorizer/vectorizerCore.ts';
import { SVG_VECTORIZER_STRINGS } from '../src/i18n/svgVectorizerStrings.ts';
import type { VectorizerOptions } from '../src/lib/svgVectorizer/vectorizerTypes.ts';

const ALL_LANGUAGES = [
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
] as const;

const BASE_OPTIONS: VectorizerOptions = {
  mode: 'monochrome',
  thresholdMethod: 'otsu',
  threshold: 128,
  invert: false,
  denoise: 0,
  contrast: 1,
  turdSize: 8,
  alphaMax: 0.9,
  optTolerance: 0.9,
  colorCount: 4,
  stackOverlap: true,
  logoCleanSnap: true,
  cutPreset: 'logo-web',
  strokeCutMode: false,
  precision: 2,
};

function makeRgba(width: number, height: number, fill: [number, number, number, number]): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    buf[p] = fill[0];
    buf[p + 1] = fill[1];
    buf[p + 2] = fill[2];
    buf[p + 3] = fill[3];
  }
  return buf;
}

function paintRect(
  buf: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  rgb: [number, number, number]
): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const p = (y * width + x) * 4;
      buf[p] = rgb[0];
      buf[p + 1] = rgb[1];
      buf[p + 2] = rgb[2];
      buf[p + 3] = 255;
    }
  }
}

test('computeOtsuThreshold separates bimodal dark/light buffers accurately', () => {
  const luma = new Uint8Array(200);
  for (let i = 0; i < 100; i++) luma[i] = 20;
  for (let i = 100; i < 200; i++) luma[i] = 230;
  const threshold = computeOtsuThreshold(luma);
  assert.ok(threshold >= 20 && threshold < 230, `Expected midpoint threshold, got ${threshold}`);
});

test('quantizeOklabKMeans separates distinct RGB regions cleanly', () => {
  const w = 40;
  const h = 40;
  const rgba = makeRgba(w, h, [255, 255, 255, 255]);
  paintRect(rgba, w, 0, 0, 20, 40, [220, 38, 38]);
  paintRect(rgba, w, 20, 0, 20, 20, [13, 148, 136]);
  paintRect(rgba, w, 20, 20, 20, 20, [245, 158, 11]);

  const { paletteRgb, labels } = quantizeOklabKMeans(rgba, w, h, 3);
  assert.equal(paletteRgb.length, 3);
  assert.equal(labels.length, w * h);
  assert.notEqual(labels[5 * w + 5], labels[5 * w + 30]);
  assert.notEqual(labels[5 * w + 30], labels[30 * w + 30]);
});

test('traceBinaryMaskPotrace traces outer contour + hole and strips speckles below turdSize', () => {
  const w = 48;
  const h = 48;
  const mask = new Uint8Array(w * h);

  // Outer 28x28 square with 10x10 inner hole
  for (let y = 10; y < 38; y++) {
    for (let x = 10; x < 38; x++) {
      const inHole = x >= 19 && x < 29 && y >= 19 && y < 29;
      if (!inHole) mask[y * w + x] = 1;
    }
  }
  // Tiny 2x2 speckle (area 4 < turdSize 12)
  mask[2 * w + 2] = 1;
  mask[2 * w + 3] = 1;
  mask[3 * w + 2] = 1;
  mask[3 * w + 3] = 1;

  const contours = traceBinaryMaskPotrace(mask, w, h, {
    turdSize: 12,
    alphaMax: 0.9,
    optTolerance: 0.8,
    logoCleanSnap: true,
    precision: 2,
  });

  assert.equal(contours.length, 2, 'Should keep outer contour + hole and strip 2x2 speckle');
  assert.ok(contours.some((c) => !c.isHole), 'Expected outer contour');
  assert.ok(contours.some((c) => c.isHole), 'Expected inner hole contour');
});

test('vectorizeRgbaBuffer emits valid SVG markup in monochrome, multicolor, and laser-cut modes', () => {
  const w = 48;
  const h = 48;
  const rgba = makeRgba(w, h, [255, 255, 255, 255]);
  paintRect(rgba, w, 6, 6, 18, 36, [15, 23, 42]);
  paintRect(rgba, w, 26, 12, 16, 24, [13, 148, 136]);

  const mono = vectorizeRgbaBuffer(rgba, w, h, { ...BASE_OPTIONS, mode: 'monochrome' });
  assert.match(mono.svgMarkup, /^<svg\b[^>]*viewBox="0 0 48 48"/);
  assert.ok(mono.pathCount >= 1);

  const multi = vectorizeRgbaBuffer(rgba, w, h, {
    ...BASE_OPTIONS,
    mode: 'multicolor',
    colorCount: 3,
  });
  assert.match(multi.svgMarkup, /<path\b/);
  assert.ok(multi.layers.length >= 2);

  const laser = vectorizeRgbaBuffer(rgba, w, h, {
    ...BASE_OPTIONS,
    mode: 'monochrome',
    cutPreset: 'laser-cut',
    strokeCutMode: true,
  });
  assert.match(laser.svgMarkup, /fill="none"/);
  assert.match(laser.svgMarkup, /stroke="/);
});

test('buildDxfFromVectorResult produces valid AutoCAD DXF R12 sections and entities', () => {
  const w = 32;
  const h = 32;
  const rgba = makeRgba(w, h, [255, 255, 255, 255]);
  paintRect(rgba, w, 8, 8, 16, 16, [0, 0, 0]);
  const traced = vectorizeRgbaBuffer(rgba, w, h, BASE_OPTIONS);
  const dxf = buildDxfFromVectorResult(traced);

  for (const token of ['SECTION', 'HEADER', 'ENTITIES', 'POLYLINE', 'VERTEX', 'SEQEND', 'EOF']) {
    assert.ok(dxf.includes(token), `DXF missing required token ${token}`);
  }
});

test('computeFidelityMetrics scores identical buffers at 100% and inverted buffers lower', () => {
  const a = makeRgba(16, 16, [30, 120, 210, 255]);
  const b = makeRgba(16, 16, [225, 135, 45, 255]);

  const same = computeFidelityMetrics(a, a);
  assert.equal(same.scorePercent, 100);
  assert.equal(same.mae, 0);

  const diff = computeFidelityMetrics(a, b);
  assert.ok(diff.scorePercent < 50, `Expected low fidelity for inverted buffer, got ${diff.scorePercent}`);
  assert.ok(diff.mae > 100);
});

test('SVG_VECTORIZER_STRINGS covers all 16 platform languages', () => {
  for (const lang of ALL_LANGUAGES) {
    const entry = SVG_VECTORIZER_STRINGS[lang];
    assert.ok(entry, `Missing translations for ${lang}`);
    assert.ok(entry.title.length > 0, `Empty title for ${lang}`);
    assert.ok(entry.cutPresets['cricut-vinyl'].length > 0, `Empty Cricut preset label for ${lang}`);
    assert.ok(entry.cutPresets['laser-cut'].length > 0, `Empty Laser preset label for ${lang}`);
    assert.ok(entry.downloadDxf.length > 0, `Empty DXF button label for ${lang}`);
  }
});

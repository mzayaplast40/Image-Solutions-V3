import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDepthBrushStroke,
  bilateralFilterDepth,
  evaluateCameraAtTime,
  extractNormalizedLuma,
  generateGradientDepth,
  generateInpaintedBackground,
  generateSubjectMaskDepth,
  refineDepthMap,
} from '../src/lib/parallax3d/parallaxMath.ts';
import {
  buildAnimatedWebpBytes,
  buildInteractiveHtmlEmbed,
} from '../src/lib/parallax3d/parallaxExport.ts';
import {
  DEFAULT_DEPTH_REFINE,
  DEFAULT_MOTION_OPTIONS,
} from '../src/lib/parallax3d/parallaxTypes.ts';
import { PARALLAX_3D_STRINGS } from '../src/i18n/parallax3dStrings.ts';

const ALL_LANGUAGES = [
  'ar', 'en', 'es', 'fr', 'de', 'pt', 'it', 'ru',
  'zh', 'ja', 'ko', 'hi', 'bn', 'tr', 'id', 'ur',
] as const;

test('generateGradientDepth produces valid [0..1] depth fields for radial, vertical, and linear', () => {
  const rad = generateGradientDepth(32, 32, 'radial');
  assert.ok(rad[16 * 32 + 16] > rad[0], 'Center should be nearer than corner');
  assert.ok(rad.every((v) => v >= 0 && v <= 1));

  const vert = generateGradientDepth(32, 32, 'vertical');
  assert.ok(vert[31 * 32 + 16] > vert[16], 'Bottom floor should be nearer than top sky');

  const lin = generateGradientDepth(32, 32, 'linear');
  assert.ok(lin[31 * 32 + 31] > lin[0], 'End corner should be nearer than origin');
});

test('applyDepthBrushStroke raises near and lowers far values locally', () => {
  const depth = new Float32Array(20 * 20).fill(0.5);
  applyDepthBrushStroke(depth, 20, 20, 0.5, 0.5, 0.25, 'near', 0.8);
  assert.ok(depth[10 * 20 + 10] > 0.75);
  assert.equal(depth[0], 0.5);

  applyDepthBrushStroke(depth, 20, 20, 0.5, 0.5, 0.25, 'far', 0.9);
  assert.ok(depth[10 * 20 + 10] < 0.2);
});

test('bilateralFilterDepth and refineDepthMap preserve sharp contrast edges and invert properly', () => {
  const w = 16;
  const h = 16;
  const depth = new Float32Array(w * h);
  const guide = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      depth[y * w + x] = x < 8 ? 0.15 : 0.85;
      guide[y * w + x] = x < 8 ? 0.1 : 0.9;
    }
  }
  const smooth = bilateralFilterDepth(depth, guide, w, h, 2, 0.08);
  assert.ok(Math.abs(smooth[8 * w + 7] - smooth[8 * w + 8]) > 0.55, 'Edge should remain sharp');

  const inverted = refineDepthMap(depth, guide, w, h, {
    ...DEFAULT_DEPTH_REFINE,
    invert: true,
    bilateralRadius: 0,
  });
  assert.ok(inverted[0] > inverted[15], 'Invert should flip near and far');
});

test('generateSubjectMaskDepth reuses aiBgRemoverEngine read-only and separates centered subject', () => {
  const w = 40;
  const h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const inSubject = x >= 12 && x < 28 && y >= 10 && y < 30;
      rgba[p] = inSubject ? 210 : 24;
      rgba[p + 1] = inSubject ? 48 : 34;
      rgba[p + 2] = inSubject ? 64 : 58;
      rgba[p + 3] = 255;
    }
  }
  const depth = generateSubjectMaskDepth(rgba, w, h);
  assert.ok(depth[20 * w + 20] > depth[2 * w + 2], 'Centered subject should pop closer than border background');
});

test('generateInpaintedBackground propagates background color into occluded foreground silhouette', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const depth = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const isFg = x >= 9 && x <= 14 && y >= 9 && y <= 14;
      rgba[p] = isFg ? 255 : 20;
      rgba[p + 1] = isFg ? 0 : 120;
      rgba[p + 2] = isFg ? 0 : 220;
      rgba[p + 3] = 255;
      depth[y * w + x] = isFg ? 0.95 : 0.15;
    }
  }
  const luma = extractNormalizedLuma(rgba, w, h);
  assert.equal(luma.length, w * h);
  const inpainted = generateInpaintedBackground(rgba, depth, w, h);
  const centerIdx = (12 * w + 12) * 4;
  assert.ok(inpainted[centerIdx + 2] > inpainted[centerIdx], 'Center foreground should be filled with blue backdrop');
});

test('evaluateCameraAtTime guarantees loop-perfect closed path and dolly-zoom FOV counter-adjustment', () => {
  const orbitOpts = { ...DEFAULT_MOTION_OPTIONS, preset: 'orbit' as const, loopPerfect: true };
  const p0 = evaluateCameraAtTime(orbitOpts, 0, 0.7);
  const p1 = evaluateCameraAtTime(orbitOpts, 1, 0.7);
  assert.ok(Math.abs(p0.yaw - p1.yaw) < 1e-4);
  assert.ok(Math.abs(p0.dolly - p1.dolly) < 1e-4);

  const vertigoOpts = { ...DEFAULT_MOTION_OPTIONS, preset: 'dolly-zoom' as const, loopPerfect: true };
  const vStart = evaluateCameraAtTime(vertigoOpts, 0, 0.7);
  const vMid = evaluateCameraAtTime(vertigoOpts, 0.5, 0.7);
  assert.ok(vMid.dolly > vStart.dolly, 'Camera should move closer at mid-cycle');
  assert.ok(vMid.fov > vStart.fov, 'Vertigo FOV should widen as camera pushes in');
});

test('buildAnimatedWebpBytes produces valid RIFF/WEBP VP8X + ANIM + ANMF binary container', () => {
  // Minimal mock WebP frame containing a VP8L chunk
  const mockFrame = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50,
    0x56, 0x50, 0x38, 0x4c, 0x04, 0x00, 0x00, 0x00,
    0x2f, 0x00, 0x00, 0x00,
  ]);
  const bytes = buildAnimatedWebpBytes(
    [
      { bytes: mockFrame, durationMs: 60 },
      { bytes: mockFrame, durationMs: 60 },
    ],
    64,
    64,
    0
  );
  const ascii = String.fromCharCode(...bytes.slice(0, 64));
  assert.ok(ascii.startsWith('RIFF'));
  assert.ok(ascii.includes('WEBP'));
  assert.ok(ascii.includes('VP8X'));
  assert.ok(ascii.includes('ANIM'));
  assert.ok(ascii.includes('ANMF'));
});

test('buildInteractiveHtmlEmbed escapes title and embeds zero external CDN links', () => {
  const html = buildInteractiveHtmlEmbed('data:image/png;base64,AAA', 'data:image/png;base64,BBB', '<Test & "3D">', 0.12);
  assert.ok(html.includes('&lt;Test &amp; &quot;3D&quot;&gt;'));
  assert.ok(!html.includes('https://'), 'Embed must have zero external CDN URLs');
  assert.ok(html.includes('DeviceOrientationEvent'));
});

test('PARALLAX_3D_STRINGS covers all 16 platform languages', () => {
  for (const lang of ALL_LANGUAGES) {
    const entry = PARALLAX_3D_STRINGS[lang];
    assert.ok(entry, `Missing translations for ${lang}`);
    assert.ok(entry.title.length > 0);
    assert.ok(entry.presets['dolly-zoom'].length > 0);
    assert.ok(entry.exportFormats['html-embed'].length > 0);
    assert.ok(entry.consentTitle.length > 0);
  }
});

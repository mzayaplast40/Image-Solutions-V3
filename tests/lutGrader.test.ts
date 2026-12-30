import assert from 'node:assert/strict';
import test from 'node:test';
import { LUT_GRADER_STRINGS } from '../src/i18n/lutGraderStrings.ts';
import {
  applyReinhardLabSingle,
  computeImageScopes,
  computeLabMoments,
  createDefaultGradeSettings,
  decodeGradeFromHash,
  encodeGradeToHash,
  gradeImageDataCpu,
} from '../src/lib/lutGrader/lutColorEngine.ts';
import {
  bakeGradeSettingsToCube3D,
  buildProceduralLookLut,
  createIdentityLut3D,
  parseCubeLut,
  parseHaldClutPixels,
  sampleLutTrilinear,
  serializeCubeLut,
} from '../src/lib/lutGrader/lutCubeAndHald.ts';
import type { Language } from '../src/types/tools.ts';

test('parseCubeLut parses 1D and 3D .cube files including DOMAIN_MIN/MAX and serialize round-trips', () => {
  const cube1D = `
    TITLE "Warm Curve 1D"
    LUT_1D_SIZE 3
    DOMAIN_MIN 0.0 0.0 0.0
    DOMAIN_MAX 1.0 1.0 1.0
    0.0 0.0 0.0
    0.6 0.5 0.4
    1.0 1.0 1.0
  `;
  const parsed1D = parseCubeLut(cube1D);
  assert.equal(parsed1D.dimension, 1);
  assert.equal(parsed1D.size, 3);
  assert.equal(parsed1D.title, 'Warm Curve 1D');
  const mid = sampleLutTrilinear(parsed1D, 0.5, 0.5, 0.5);
  assert.ok(Math.abs(mid[0] - 0.6) < 1e-5);
  assert.ok(Math.abs(mid[1] - 0.5) < 1e-5);
  assert.ok(Math.abs(mid[2] - 0.4) < 1e-5);

  const identity = createIdentityLut3D(5);
  const text3D = serializeCubeLut(identity);
  const parsed3D = parseCubeLut(text3D);
  assert.equal(parsed3D.dimension, 3);
  assert.equal(parsed3D.size, 5);
  const sample = sampleLutTrilinear(parsed3D, 0.35, 0.72, 0.18);
  assert.ok(Math.abs(sample[0] - 0.35) < 1e-4);
  assert.ok(Math.abs(sample[1] - 0.72) < 1e-4);
  assert.ok(Math.abs(sample[2] - 0.18) < 1e-4);
});

test('parseHaldClutPixels decodes a square 64x64 (16^3) identity Hald CLUT accurately', () => {
  const size = 16;
  const rgba = new Uint8ClampedArray(64 * 64 * 4);
  let i = 0;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        rgba[i * 4] = Math.round((r / (size - 1)) * 255);
        rgba[i * 4 + 1] = Math.round((g / (size - 1)) * 255);
        rgba[i * 4 + 2] = Math.round((b / (size - 1)) * 255);
        rgba[i * 4 + 3] = 255;
        i++;
      }
    }
  }
  const hald = parseHaldClutPixels(rgba, 64, 64, 'Identity Hald');
  assert.equal(hald.size, 16);
  const res = sampleLutTrilinear(hald, 0.2, 0.6, 0.8);
  assert.ok(Math.abs(res[0] - 0.2) < 0.02);
  assert.ok(Math.abs(res[1] - 0.6) < 0.02);
  assert.ok(Math.abs(res[2] - 0.8) < 0.02);
});

test('buildProceduralLookLut generates valid clamped 33^3 presets with expected tonal shifts', () => {
  const bw = buildProceduralLookLut('bw-film', 17);
  const [br, bg, bb] = sampleLutTrilinear(bw, 0.9, 0.2, 0.1);
  assert.ok(Math.abs(br - bg) < 0.03 && Math.abs(bg - bb) < 0.03);

  const golden = buildProceduralLookLut('golden-hour', 17);
  const [gr, , gb] = sampleLutTrilinear(golden, 0.5, 0.5, 0.5);
  assert.ok(gr > gb);
});

test('Reinhard CIE L*a*b* transfer & gradeImageDataCpu shift image moments toward target and stay deterministic', () => {
  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  const tgt = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    src[i * 4] = 60;
    src[i * 4 + 1] = 80;
    src[i * 4 + 2] = 140;
    src[i * 4 + 3] = 255;

    tgt[i * 4] = 210;
    tgt[i * 4 + 1] = 150;
    tgt[i * 4 + 2] = 75;
    tgt[i * 4 + 3] = 255;
  }

  const sMom = computeLabMoments(src);
  const tMom = computeLabMoments(tgt);
  const [mr, , mb] = applyReinhardLabSingle(60 / 255, 80 / 255, 140 / 255, {
    source: sMom,
    target: tMom,
    strength: 1,
  });
  assert.ok(mr > mb);

  const settings = createDefaultGradeSettings();
  settings.exposure = 0.35;
  settings.filmGrain = 25;
  settings.vignette = 20;
  const lut = buildProceduralLookLut('teal-orange', 17);
  const out1 = gradeImageDataCpu(src, w, h, settings, lut, { source: sMom, target: tMom, strength: 0.7 });
  const out2 = gradeImageDataCpu(src, w, h, settings, lut, { source: sMom, target: tMom, strength: 0.7 });
  assert.deepEqual(out1, out2);
});

test('bakeGradeSettingsToCube3D outputs valid 33^3 .cube LUT and URL hash encode/decode round-trips', () => {
  const settings = createDefaultGradeSettings();
  settings.lookId = 'kodak-warm';
  settings.contrast = 18;
  settings.splitToning.shadowSat = 35;

  const cubeText = bakeGradeSettingsToCube3D(
    settings,
    buildProceduralLookLut('kodak-warm', 17),
    null,
    33,
    'Kodak Custom'
  );
  const parsed = parseCubeLut(cubeText);
  assert.equal(parsed.size, 33);
  assert.equal(parsed.data.length, 33 * 33 * 33 * 3);

  const encoded = encodeGradeToHash(settings);
  const decoded = decodeGradeFromHash(`#lut=${encoded}`);
  assert.ok(decoded !== null);
  assert.equal(decoded.lookId, 'kodak-warm');
  assert.equal(decoded.contrast, 18);
  assert.equal(decoded.splitToning.shadowSat, 35);
});

test('computeImageScopes & LUT_GRADER_STRINGS cover histogram bins and all 16 languages', () => {
  const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]);
  const scopes = computeImageScopes(rgba, 2, 1);
  assert.equal(scopes.r[255], 1);
  assert.equal(scopes.g[255], 1);

  const expectedLangs: Language[] = [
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
  for (const lang of expectedLangs) {
    assert.ok(LUT_GRADER_STRINGS[lang].title.length > 0);
    assert.ok(LUT_GRADER_STRINGS[lang].looks['teal-orange'].length > 0);
  }
});

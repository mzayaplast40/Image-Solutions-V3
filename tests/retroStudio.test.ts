import assert from 'node:assert/strict';
import test from 'node:test';

import { SUPPORTED_LANG_CODES } from '../src/i18n/languages.ts';
import { RETRO_STUDIO_STRINGS } from '../src/i18n/retroStudioStrings.ts';
import {
  applyDithering,
  applyGlitchVhsCrt,
  applyHalftoneRaster,
  applyRisograph,
  generateHalftoneSvg,
  processRetroCpuPipeline,
} from '../src/lib/retroStudio/retroCpuPipeline.ts';
import {
  applyLookPreset,
  createSeededRng,
  decodeRetroSettingsHash,
  DEFAULT_RETRO_SETTINGS,
  encodeRetroSettingsHash,
  randomizeRetroSettings,
  resolvePaletteColors,
  RETRO_LOOKS,
} from '../src/lib/retroStudio/retroLooksAndHash.ts';
import {
  computeSubjectEffectMask,
  paintRetroBrushMask,
  resolveAspectCanvasDimensions,
} from '../src/lib/retroStudio/retroMaskUtils.ts';
import type {
  DitherAlgorithm,
  HalftoneScreenMode,
  RetroPipelineSettings,
} from '../src/lib/retroStudio/retroTypes.ts';

function createGradientRgba(w = 48, h = 48): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = Math.round((x / Math.max(1, w - 1)) * 255);
      rgba[i + 1] = Math.round((y / Math.max(1, h - 1)) * 255);
      rgba[i + 2] = Math.round(((x + y) / Math.max(1, w + h - 2)) * 255);
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

function makeSubjectPortraitRgba(w = 64, h = 64): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = x - w / 2;
      const dy = y - h / 2;
      if (dx * dx + dy * dy <= 14 * 14) {
        rgba[i] = 210;
        rgba[i + 1] = 45;
        rgba[i + 2] = 120;
        rgba[i + 3] = 255;
      } else {
        rgba[i] = 248;
        rgba[i + 1] = 250;
        rgba[i + 2] = 252;
        rgba[i + 3] = 255;
      }
    }
  }
  return rgba;
}

test('All 6 dithering algorithms quantize to palette including custom 16-color palettes', () => {
  const algorithms: DitherAlgorithm[] = [
    'floyd-steinberg',
    'atkinson',
    'bayer-2',
    'bayer-4',
    'bayer-8',
    'blue-noise',
  ];

  const customPalette = ['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF'];
  const allowedSet = new Set(customPalette.map((h) => h.toUpperCase()));

  for (const algorithm of algorithms) {
    const buf = createGradientRgba(32, 32);
    applyDithering(buf, 32, 32, {
      enabled: true,
      algorithm,
      paletteId: 'custom',
      customPalette,
      strength: 100,
      contrast: 0,
    });

    for (let i = 0; i < buf.length; i += 4) {
      const hex = `#${buf[i].toString(16).padStart(2, '0')}${buf[i + 1]
        .toString(16)
        .padStart(2, '0')}${buf[i + 2].toString(16).padStart(2, '0')}`.toUpperCase();
      assert.ok(allowedSet.has(hex), `${algorithm} produced off-palette color ${hex}`);
    }
  }

  assert.equal(resolvePaletteColors('custom', new Array(20).fill('#123456')).length, 16);
});

test('All 4 halftone modes render raster patterns and valid vector SVG with preserved viewBox', () => {
  const modes: HalftoneScreenMode[] = [
    'newspaper-dots',
    'line-screen',
    'cmyk-dots',
    'diamond-dots',
  ];
  const src = createGradientRgba(40, 40);

  for (const screenMode of modes) {
    const buf = new Uint8ClampedArray(src);
    applyHalftoneRaster(buf, 40, 40, {
      enabled: true,
      screenMode,
      frequency: 8,
      angleDeg: 45,
      dotGain: 1.0,
      inkColor: '#0F172A',
      paperColor: '#F8FAFC',
      transparentPaper: screenMode === 'newspaper-dots',
    });

    let changed = false;
    for (let i = 0; i < buf.length; i++) {
      if (buf[i] !== src[i]) {
        changed = true;
        break;
      }
    }
    assert.ok(changed, `Halftone mode ${screenMode} did not modify buffer`);

    const svg = generateHalftoneSvg(src, 40, 40, {
      enabled: true,
      screenMode,
      frequency: 8,
      angleDeg: 45,
      dotGain: 1.0,
      inkColor: '#0F172A',
      paperColor: '#F8FAFC',
      transparentPaper: false,
    });
    assert.ok(svg.startsWith('<svg '), `SVG missing header for ${screenMode}`);
    assert.ok(svg.includes('viewBox="0 0 40 40"'), `SVG missing viewBox for ${screenMode}`);
  }
});

test('Glitch/VHS/CRT, Risograph 2-color overprint, and stacked pipeline blend cleanly', () => {
  const src = createGradientRgba(48, 48);
  const gBuf = new Uint8ClampedArray(src);
  applyGlitchVhsCrt(
    gBuf,
    48,
    48,
    {
      enabled: true,
      rgbShiftPx: 8,
      scanlineDisplacement: 10,
      blockShift: 8,
      jpegArtifact: 40,
      vhsTracking: 50,
      crtCurvature: 35,
      bloom: 25,
      grain: 30,
    },
    1234,
    0.5
  );
  assert.notDeepEqual(gBuf, src);

  const rBuf = new Uint8ClampedArray(src);
  applyRisograph(
    rBuf,
    48,
    48,
    {
      enabled: true,
      ink1Hex: '#FF48B0',
      ink2Hex: '#0078BF',
      paperHex: '#FAF6EE',
      misregistrationPx: 5,
      risoGrain: 25,
    },
    555
  );
  assert.notDeepEqual(rBuf, src);

  // 0% intensity preserves source verbatim
  const zeroIntensity: RetroPipelineSettings = {
    ...DEFAULT_RETRO_SETTINGS,
    intensity: 0,
  };
  const outZero = processRetroCpuPipeline(src, 48, 48, zeroIntensity, null, 0);
  assert.deepEqual(Array.from(outZero), Array.from(src));
});

test('Looks gallery, deterministic Randomize seed, and URL hash roundtrip work reliably', () => {
  assert.equal(RETRO_LOOKS.length, 6);
  const rngA = createSeededRng(777);
  const rngB = createSeededRng(777);
  assert.equal(rngA(), rngB());
  assert.equal(rngA(), rngB());

  const r1 = randomizeRetroSettings(9911, DEFAULT_RETRO_SETTINGS);
  const r2 = randomizeRetroSettings(9911, DEFAULT_RETRO_SETTINGS);
  assert.deepEqual(r1, r2);

  const preset = applyLookPreset('riso-poster', 4242, DEFAULT_RETRO_SETTINGS);
  const encoded = encodeRetroSettingsHash(preset);
  assert.ok(encoded.startsWith('retro='));
  const decoded = decodeRetroSettingsHash(`#${encoded}`);
  assert.ok(decoded !== null);
  assert.equal(decoded?.seed, 4242);
  assert.equal(decoded?.lookId, 'riso-poster');
  assert.equal(decoded?.riso.enabled, true);
});

test('AI foreground mask, brush layer mask, and aspect presets function accurately', () => {
  const portrait = makeSubjectPortraitRgba(64, 64);
  const fgMask = computeSubjectEffectMask(portrait, 64, 64, false);
  const bgMask = computeSubjectEffectMask(portrait, 64, 64, true);

  // Foreground pixel vs background corner pixel
  assert.ok(fgMask[32 * 64 + 32] > 200);
  assert.ok(bgMask[0] > 180);

  const brushMask = new Uint8ClampedArray(64 * 64);
  paintRetroBrushMask(brushMask, 64, 64, 20, 20, 6, true);
  assert.equal(brushMask[20 * 64 + 20], 255);
  paintRetroBrushMask(brushMask, 64, 64, 20, 20, 4, false);
  assert.equal(brushMask[20 * 64 + 20], 0);

  const sq = resolveAspectCanvasDimensions(1200, 800, '1:1', 960);
  assert.equal(sq.width, sq.height);
  const r45 = resolveAspectCanvasDimensions(1200, 1200, '4:5', 1000);
  assert.equal(Math.round((r45.width / r45.height) * 10), 8);
  const r916 = resolveAspectCanvasDimensions(1200, 1200, '9:16', 960);
  assert.equal(Math.round((r916.width / r916.height) * 16), 9);
});

test('RETRO_STUDIO_STRINGS supports all 16 languages cleanly without Arabic leakage', () => {
  for (const lang of SUPPORTED_LANG_CODES) {
    const bundle = RETRO_STUDIO_STRINGS[lang];
    assert.ok(bundle, `Missing retro locale bundle for ${lang}`);
    assert.ok(bundle.looksTitle.length > 0);
    assert.ok(bundle.exportWebmLoop.length > 0);
    if (lang !== 'ar' && lang !== 'ur') {
      assert.ok(
        !/[\u0600-\u06FF]/.test(bundle.toolbarSummary),
        `Unexpected Arabic glyphs in ${lang} toolbarSummary`
      );
    }
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';

import { SUPPORTED_LANG_CODES } from '../src/i18n/languages.ts';
import { WHATSAPP_STICKER_STRINGS } from '../src/i18n/whatsappStickerStrings.ts';
import {
  applyLassoSelectionToMask,
  compositeCutoutWithUserMask,
  computeAiCutoutAlpha,
  fillMagicWandMask,
  paintBrushToMask,
} from '../src/lib/stickerStudio/stickerMaskTools.ts';
import {
  buildStylizedStickerBuffers,
  computeEuclideanDistanceMap,
} from '../src/lib/stickerStudio/stickerOutlineEngine.ts';
import {
  buildStickerPackZip,
  evaluatePlatformCompliance,
  getPlatformSpec,
  STICKER_PACK_MAX_ITEMS,
} from '../src/lib/stickerStudio/stickerPackExport.ts';
import { buildDilatedOutlineMask } from '../src/lib/whatsappStickerEngine.ts';

function makeSyntheticSubjectRgba(w = 64, h = 64): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = x - w / 2;
      const dy = y - h / 2;
      if (dx * dx + dy * dy <= 14 * 14) {
        // Bright purple foreground circle
        rgba[i] = 140;
        rgba[i + 1] = 60;
        rgba[i + 2] = 220;
        rgba[i + 3] = 255;
      } else {
        // Plain white background
        rgba[i] = 255;
        rgba[i + 1] = 255;
        rgba[i + 2] = 255;
        rgba[i + 3] = 255;
      }
    }
  }
  return rgba;
}

test('AI cutout wrapper, Magic Wand, Brush, and Lasso masks update foreground alpha cleanly', () => {
  const w = 64;
  const h = 64;
  const rgba = makeSyntheticSubjectRgba(w, h);
  const alpha = computeAiCutoutAlpha(rgba, w, h, { sensitivity: 48 });
  assert.equal(alpha.length, w * h);
  // Center subject stays opaque; corner stays background
  assert.ok(alpha[(32 * w + 32)] > 200);
  assert.ok(alpha[0] < 80);

  const userMask = new Int8Array(w * h);
  // Magic wand erase on corner white background
  const touched = fillMagicWandMask(rgba, w, h, 2, 2, 25, userMask, -1);
  assert.ok(touched > 500);
  assert.equal(userMask[0], -1);

  // Brush keep dab on center
  paintBrushToMask(userMask, w, h, 32, 32, 4, 1);
  assert.equal(userMask[32 * w + 32], 1);

  // Lasso polygon keep square
  const polyCount = applyLassoSelectionToMask(
    userMask,
    w,
    h,
    [
      { x: 24, y: 24 },
      { x: 40, y: 24 },
      { x: 40, y: 40 },
      { x: 24, y: 40 },
    ],
    1
  );
  assert.ok(polyCount >= 200);

  const composited = compositeCutoutWithUserMask(rgba, alpha, userMask, w, h, 50);
  assert.equal(composited[(32 * w + 32) * 4 + 3], 255);
  assert.equal(composited[3], 0);
});

test('Euclidean Distance Transform & all 4 stylized outline presets render non-empty contours', () => {
  const w = 48;
  const h = 48;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 18; y <= 30; y++) {
    for (let x = 18; x <= 30; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = 200;
      rgba[i + 1] = 100;
      rgba[i + 2] = 50;
      rgba[i + 3] = 255;
    }
  }

  const dist = computeEuclideanDistanceMap(rgba, w, h);
  assert.equal(dist[24 * w + 24], 0);
  assert.ok(Math.abs(dist[14 * w + 24] - 4) < 0.01);

  for (const preset of ['white-die-cut', 'holo-gradient', 'comic-halftone', 'y2k-glossy'] as const) {
    const res = buildStylizedStickerBuffers({
      width: w,
      height: h,
      rgba,
      outlineWidthPx: 6,
      outlineColor: '#FFFFFF',
      stylePreset: preset,
      shadowEnabled: true,
    });
    // Pixel right outside subject (14, 24) should have contour alpha > 0
    assert.ok(res.outlineRgba[(14 * w + 24) * 4 + 3] > 200, `${preset} outline missing`);
    if (preset === 'y2k-glossy') {
      // Ensure sheen overlay buffer is valid length
      assert.equal(res.glossRgba.length, w * h * 4);
    }
  }

  // Verify legacy dilated mask export remains intact for rtlMeme compatibility
  const legacyMask = buildDilatedOutlineMask(rgba, w, h, 4);
  assert.equal(legacyMask[14 * w + 24], 255);
});

test('Platform presets & byte-budget PASS/FAIL evaluations match specs', () => {
  const waStatic = getPlatformSpec('whatsapp-static');
  assert.equal(waStatic.width, 512);
  assert.equal(waStatic.maxBytes, 100 * 1024);

  const waAnim = getPlatformSpec('whatsapp-animated');
  assert.equal(waAnim.maxBytes, 500 * 1024);

  const tg = getPlatformSpec('telegram-sticker');
  assert.equal(tg.maxBytes, 512 * 1024);

  const dcSticker = getPlatformSpec('discord-sticker');
  assert.equal(dcSticker.width, 320);
  assert.equal(dcSticker.maxBytes, 512 * 1024);

  const dcEmoji = getPlatformSpec('discord-emoji');
  assert.equal(dcEmoji.width, 128);
  assert.ok(dcEmoji.maxBytes < 256 * 1024);

  assert.equal(evaluatePlatformCompliance(85 * 1024, 'whatsapp-static').passed, true);
  assert.equal(evaluatePlatformCompliance(105 * 1024, 'whatsapp-static').passed, false);
  assert.equal(evaluatePlatformCompliance(240 * 1024, 'discord-emoji').passed, true);
});

test('Sticker Pack ZIP builder caps at 30 items, embeds 96x96 tray icon, and valid manifest.json', async () => {
  const dummyItems = Array.from({ length: 34 }, (_, idx) => ({
    id: `item-${idx}`,
    name: `sticker-${idx + 1}`,
    previewDataUrl: 'data:image/png;base64,AA==',
    bytes: new Uint8Array([1, 2, 3, idx]),
    format: 'webp' as const,
    width: 512,
    height: 512,
    isTrayIcon: idx === 0,
  }));

  const trayPng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const built = await buildStickerPackZip({
    packName: 'Arabic Pack Test',
    publisher: 'Studio',
    platformId: 'whatsapp-static',
    items: dummyItems,
    trayIconPngBytes: trayPng,
  });

  assert.equal(built.itemCount, STICKER_PACK_MAX_ITEMS);
  const manifest = JSON.parse(built.manifestJson) as {
    sticker_count: number;
    tray_image_file: string;
    tray_image_size: string;
    stickers: Array<{ image_file: string }>;
  };
  assert.equal(manifest.sticker_count, 30);
  assert.equal(manifest.tray_image_size, '96x96');
  assert.equal(manifest.stickers.length, 30);

  const parsedZip = await JSZip.loadAsync(await built.zipBlob.arrayBuffer());
  assert.ok(parsedZip.file('manifest.json'));
  assert.ok(parsedZip.file(manifest.tray_image_file));
  assert.ok(parsedZip.file('stickers/sticker_01.webp'));
  assert.ok(parsedZip.file('stickers/sticker_30.webp'));
  assert.equal(parsedZip.file('stickers/sticker_31.webp'), null);
});

test('16-language translations are complete with zero cross-script contamination', () => {
  assert.equal(SUPPORTED_LANG_CODES.length, 16);
  const arRegex = /[\u0600-\u06FF]/;

  for (const lang of SUPPORTED_LANG_CODES) {
    const bundle = WHATSAPP_STICKER_STRINGS[lang];
    assert.ok(bundle, `Missing bundle for ${lang}`);
    assert.ok(bundle.toolbarSummary.length > 10);
    assert.ok(bundle.exportPackZipBtn.length > 3);

    if (lang !== 'ar' && lang !== 'ur') {
      for (const [key, val] of Object.entries(bundle)) {
        assert.equal(
          arRegex.test(val),
          false,
          `Unexpected Arabic script found in ${lang}.${key}: ${val}`
        );
      }
    }
  }
});

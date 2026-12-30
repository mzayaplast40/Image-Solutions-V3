import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORTED_LANG_CODES } from '../src/i18n/languages.ts';
import { ASCII_BRAILLE_STRINGS } from '../src/i18n/asciiBrailleStrings.ts';
import {
  computeGridDimensions,
  computeOtsuThreshold,
  convertRgbaToAsciiArt,
  rgbToOklab,
} from '../src/lib/asciiBraille/asciiEngine.ts';
import {
  autoFitColsForCharLimit,
  buildAnimatedAsciiHtml,
  buildAsciiSvgExport,
  buildColoredHtmlExport,
  sanitizeStrictLtrText,
} from '../src/lib/asciiBraille/asciiExports.ts';
import { DEFAULT_ASCII_SETTINGS } from '../src/lib/asciiBraille/asciiTypes.ts';
import { TOOLS } from '../src/registry/tools.ts';

function makeGradientRgba(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      buf[i] = Math.round((x / Math.max(1, w - 1)) * 255);
      buf[i + 1] = Math.round((y / Math.max(1, h - 1)) * 255);
      buf[i + 2] = 140;
      buf[i + 3] = 255;
    }
  }
  return buf;
}

describe('Image to ASCII, Unicode & Braille Art Generator Engine', () => {
  it('computes Braille dot bitmasks accurately and honors U+2804 chat-safe blank cells', () => {
    const grid = computeGridDimensions(800, 400, 40, 0.5, 'braille');
    assert.equal(grid.cols, 40);
    assert.equal(grid.rows, 10);
    assert.equal(grid.sampleW, 80);
    assert.equal(grid.sampleH, 40);

    // Pure black image -> empty Braille cells -> U+2804 when nonCollapsingBlank=true, U+2800 when false
    const blackRgba = new Uint8ClampedArray(16 * 16 * 4);
    for (let i = 3; i < blackRgba.length; i += 4) blackRgba[i] = 255;

    const safeOut = convertRgbaToAsciiArt(blackRgba, 16, 16, {
      ...DEFAULT_ASCII_SETTINGS,
      mode: 'braille',
      cols: 8,
      useOtsuThreshold: false,
      manualThreshold: 128,
      ditherMode: 'none',
      nonCollapsingBlank: true,
    });
    assert.ok(safeOut.lines[0].includes('\u2804'));

    const rawBlankOut = convertRgbaToAsciiArt(blackRgba, 16, 16, {
      ...DEFAULT_ASCII_SETTINGS,
      mode: 'braille',
      cols: 8,
      useOtsuThreshold: false,
      manualThreshold: 128,
      ditherMode: 'none',
      nonCollapsingBlank: false,
    });
    assert.ok(rawBlankOut.lines[0].includes('\u2800'));

    // Pure white image -> full 8-dot Braille block U+28FF (⣿)
    const whiteRgba = new Uint8ClampedArray(16 * 16 * 4).fill(255);
    const fullDots = convertRgbaToAsciiArt(whiteRgba, 16, 16, {
      ...DEFAULT_ASCII_SETTINGS,
      mode: 'braille',
      cols: 8,
      useOtsuThreshold: false,
      manualThreshold: 128,
      ditherMode: 'none',
    });
    assert.ok(fullDots.lines[0].includes('\u28FF'));
  });

  it('supports all dithering engines, ASCII modes, CP437 blocks, OKLab emoji mosaic, and custom charsets', () => {
    const rgba = makeGradientRgba(64, 48);
    const otsu = computeOtsuThreshold(new Float32Array([20, 30, 220, 240]));
    assert.ok(otsu >= 25 && otsu <= 230);

    for (const ditherMode of [
      'none',
      'floyd-steinberg',
      'atkinson',
      'bayer-4x4',
      'blue-noise',
    ] as const) {
      const res = convertRgbaToAsciiArt(rgba, 64, 48, {
        ...DEFAULT_ASCII_SETTINGS,
        mode: 'braille',
        cols: 20,
        ditherMode,
        edgeEmphasis: 35,
        autoLevels: true,
      });
      assert.equal(res.cols, 20);
      assert.ok(res.rows > 0);
    }

    for (const mode of [
      'detailed-ascii',
      'compact-ascii',
      'block-shades',
      'cp437-ansi',
      'binary',
      'emoji-mosaic',
      'custom',
    ] as const) {
      const res = convertRgbaToAsciiArt(rgba, 64, 48, {
        ...DEFAULT_ASCII_SETTINGS,
        mode,
        cols: 24,
        customCharset: ' .:*#',
      });
      assert.equal(res.cols, 24);
      assert.ok(res.plainText.length > 20);
    }

    const labRed = rgbToOklab(220, 40, 40);
    assert.ok(labRed.l > 0.4 && labRed.a > 0.1);
  });

  it('solves Discord/X chat limits, strips RTL marks for strict LTR copy safety, and builds colored HTML/SVG/animated HTML', () => {
    const discordCols = autoFitColsForCharLimit(1200, 900, 0.5, 1990, true);
    const rows = Math.round(discordCols * (900 / 1200) * 0.5);
    assert.ok(rows * (discordCols + 1) + 8 <= 1990);

    const dirtyWithRlm = '\u200F⣿⣷\u202B⠁\n⣿\u2067⠁';
    assert.equal(sanitizeStrictLtrText(dirtyWithRlm), '⣿⣷⠁\n⣿⠁');

    const rgba = makeGradientRgba(32, 32);
    const colored = convertRgbaToAsciiArt(rgba, 32, 32, {
      ...DEFAULT_ASCII_SETTINGS,
      mode: 'detailed-ascii',
      cols: 16,
      colorMode: 'fg-color',
    });
    const html = buildColoredHtmlExport(colored, {
      ...DEFAULT_ASCII_SETTINGS,
      colorMode: 'fg-color',
    });
    assert.ok(html.includes('<pre dir="ltr">'));
    assert.ok(html.includes('<span style="color:rgb('));

    const svg = buildAsciiSvgExport(colored, DEFAULT_ASCII_SETTINGS);
    assert.ok(svg.includes('<svg') && svg.includes('direction="ltr"'));

    const animHtml = buildAnimatedAsciiHtml([colored.plainText, colored.plainText], 100, DEFAULT_ASCII_SETTINGS);
    assert.ok(animHtml.includes('setInterval(tick, 100)'));
  });

  it('covers all 16 languages and keeps pixel-art and edge-detection tools untouched', () => {
    for (const code of SUPPORTED_LANG_CODES) {
      const str = ASCII_BRAILLE_STRINGS[code];
      assert.ok(str && str.badgeLocal.length > 5, `Missing ASCII strings for ${code}`);
    }
    assert.equal(/[\u0600-\u06FF]/.test(ASCII_BRAILLE_STRINGS.ru.badgeLocal), false);
    assert.equal(/[\u0600-\u06FF]/.test(ASCII_BRAILLE_STRINGS.en.badgeLocal), false);

    const tool = TOOLS.find((t) => t.id === 'ascii-braille-art');
    assert.ok(tool);
    assert.equal(tool.workbenchMode, 'ascii-braille-art');
    assert.ok(tool.faqs.length >= 5);
    assert.ok(tool.seo.titleAr.includes('تحويل الصورة إلى فن ASCII وبرايل'));

    const pixelTool = TOOLS.find((t) => t.id === 'pixel-art-mosaic-studio');
    const edgeTool = TOOLS.find((t) => t.id === 'edge-detection-line-art');
    assert.ok(pixelTool && edgeTool);
    assert.notEqual(tool.workbenchMode, pixelTool.workbenchMode);
    assert.notEqual(tool.workbenchMode, edgeTool.workbenchMode);
  });
});

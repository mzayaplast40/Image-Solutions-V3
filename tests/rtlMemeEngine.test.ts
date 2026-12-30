import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORTED_LANG_CODES } from '../src/i18n/languages.ts';
import { RTL_MEME_STRINGS } from '../src/i18n/rtlMemeStrings.ts';
import {
  binarySearchFitFontSize,
  detectTextScript,
  evaluateConnectedGlyphHealth,
  resolveCanvasTextAlign,
  resolveEffectiveDirection,
  resolveMemeFontFamily,
  tokenizeLineWords,
  wrapTextWithSegmenter,
} from '../src/lib/rtlMeme/memeTypography.ts';
import {
  createInitialMemeState,
  MEME_CAPTION_IDEAS,
  MEME_TRENDING_TEMPLATES,
  shuffleMemeStyle,
} from '../src/lib/rtlMeme/memeTemplatesAndCutout.ts';
import { hitTestMemeLayers } from '../src/lib/rtlMeme/memeRenderer.ts';
import { TOOLS } from '../src/registry/tools.ts';

function createMockMeasureCtx() {
  return {
    font: '700 28px sans-serif',
    measureText(text: string) {
      const match = this.font.match(/(\d+(?:\.\d+)?)px/);
      const px = match ? Number(match[1]) : 24;
      // Approximate connected Arabic slightly narrower than isolated spaced glyphs
      const hasSpacesBetweenArabic = /[\u0600-\u06FF]\s+[\u0600-\u06FF]/.test(text);
      const factor = hasSpacesBetweenArabic ? 0.62 : 0.44;
      return { width: text.length * px * factor };
    },
  };
}

describe('RTL-Safe Meme Generator Engine & 16-Language Parity', () => {
  it('detects Arabic, Urdu-specific Nastaliq codepoints, and Latin scripts cleanly', () => {
    const ar = detectTextScript('كتابة عربية متصلة على الصور');
    assert.equal(ar.script, 'arabic');
    assert.equal(ar.direction, 'rtl');
    assert.equal(ar.skipUppercase, true);

    const ur = detectTextScript('جب کوڈ پہلی ہی کوشش میں چل جائے');
    assert.equal(ur.script, 'urdu');
    assert.equal(ur.direction, 'rtl');
    assert.equal(ur.hasUrduSpecific, true);
    assert.equal(ur.skipUppercase, true);

    const en = detectTextScript('WHEN ZERO LETTERS BREAK');
    assert.equal(en.script, 'latin');
    assert.equal(en.direction, 'ltr');
    assert.equal(en.skipUppercase, false);

    assert.equal(resolveEffectiveDirection('auto', 'مرحبا Hello'), 'rtl');
    assert.equal(resolveCanvasTextAlign('start'), 'start');
    assert.ok(resolveMemeFontFamily('auto', 'urdu').includes('Noto Nastaliq Urdu'));
    assert.ok(resolveMemeFontFamily('auto', 'arabic').includes('Cairo'));
  });

  it('segments and wraps Arabic/Urdu strictly on word boundaries without splitting inside a word', () => {
    const tokens = tokenizeLineWords('مرحباً بالعالم الجميل!', 'ar');
    assert.deepEqual(tokens, ['مرحباً', 'بالعالم', 'الجميل!']);

    const mockCtx = createMockMeasureCtx();
    const fit = binarySearchFitFontSize(
      mockCtx,
      'عندما يعمل التصميم من أول محاولة بدون تقطيع الحروف',
      280,
      140,
      16,
      72,
      800,
      '"Cairo", "IBM Plex Sans Arabic", sans-serif',
      1.26,
      'ar'
    );
    assert.ok(fit.fontSize >= 16 && fit.fontSize <= 72);
    assert.ok(fit.lines.length >= 1);
    for (const line of fit.lines) {
      for (const word of line.split(' ')) {
        assert.ok(word.length > 0);
      }
    }

    const wrapped = wrapTextWithSegmenter(mockCtx, 'مرحبا\nسطر ثاني', 400, '700 24px Cairo', 'ar');
    assert.equal(wrapped.lines.length, 2);

    const diag = evaluateConnectedGlyphHealth(mockCtx);
    assert.equal(diag.isConnectedShapingOk, true);
    assert.ok(diag.compressionRatio < 0.82);
  });

  it('provides all trending templates, style shuffler, ar/en/ur caption ideas, and accurate hit-testing', () => {
    const ids = new Set(MEME_TRENDING_TEMPLATES.map((t) => t.id));
    for (const required of [
      'impact-macro',
      'caption-bar',
      'lower-third',
      'two-panel',
      'three-reaction',
      'four-tier',
      'fake-tweet',
      'fake-chat',
    ] as const) {
      assert.ok(ids.has(required), `Missing template ${required}`);
    }

    const initial = createInitialMemeState('ar');
    const shuffled = shuffleMemeStyle(initial);
    assert.equal(shuffled.textLayers.length, initial.textLayers.length);

    assert.ok(MEME_CAPTION_IDEAS.ar.length >= 5);
    assert.ok(MEME_CAPTION_IDEAS.en.length >= 5);
    assert.ok(MEME_CAPTION_IDEAS.ur.length >= 5);

    const hb = {
      layerId: 'l1',
      layerKind: 'text' as const,
      cx: 300,
      cy: 200,
      width: 240,
      height: 80,
      rotationRad: 0,
      resizeHandle: { x: 420, y: 240 },
      rotateHandle: { x: 300, y: 134 },
    };
    assert.equal(hitTestMemeLayers(300, 200, [hb], 'l1')?.type, 'body');
    assert.equal(hitTestMemeLayers(420, 240, [hb], 'l1')?.type, 'resize');
    assert.equal(hitTestMemeLayers(300, 134, [hb], 'l1')?.type, 'rotate');
    assert.equal(hitTestMemeLayers(20, 20, [hb], 'l1'), null);
  });

  it('covers all 16 supported languages cleanly with zero Arabic leakage into Russian or English', () => {
    for (const code of SUPPORTED_LANG_CODES) {
      const str = RTL_MEME_STRINGS[code];
      assert.ok(str && str.badgeLocal.length > 5, `Missing RTL meme strings for ${code}`);
    }
    assert.equal(/[\u0600-\u06FF]/.test(RTL_MEME_STRINGS.ru.badgeLocal), false);
    assert.equal(/[\u0600-\u06FF]/.test(RTL_MEME_STRINGS.en.badgeLocal), false);

    const regTool = TOOLS.find((t) => t.id === 'rtl-meme-generator');
    assert.ok(regTool, 'Expected standalone rtl-meme-generator tool registered in TOOLS');
    assert.equal(regTool.workbenchMode, 'rtl-meme-generator');
    assert.ok(regTool.faqs.length >= 3);
    assert.ok(regTool.seo.titleAr.includes('صانع ميمز مجاني'));
    assert.equal(TOOLS.filter((t) => t.id === 'rtl-meme-generator').length, 1);

    const addTextUntouched = TOOLS.find((t) => t.id === 'add-text-image');
    const textBehindUntouched = TOOLS.find((t) => t.id === 'text-behind-subject');
    assert.ok(addTextUntouched && textBehindUntouched);
    assert.notEqual(regTool.workbenchMode, addTextUntouched.workbenchMode);
    assert.notEqual(regTool.workbenchMode, textBehindUntouched.workbenchMode);
  });
});

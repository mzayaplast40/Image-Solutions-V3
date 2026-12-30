import type {
  MemeFontKey,
  MemeScriptKind,
  MemeTextAlign,
  MemeTextDirection,
} from './memeTypes.ts';

/**
 * Unicode script detection covering Arabic Presentation Forms & Urdu-specific Nastaliq letters:
 * ٹ (0679), ڈ (0688), ڑ (0691), ں (06BA), ہ (06C1), ھ (06BE), ے (06D2), ی (06CC),
 * گ (06AF), چ (0686), پ (067E), ژ (0698), ک (06A9)
 */
const ARABIC_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const URDU_SPECIFIC_RE = /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2\u06CC\u06AF\u0686\u067E\u0698\u06A9]/;

export interface ScriptDetectionResult {
  script: MemeScriptKind;
  direction: 'rtl' | 'ltr';
  hasArabic: boolean;
  hasUrduSpecific: boolean;
  skipUppercase: boolean;
  langTag: string;
}

export function detectTextScript(text: string): ScriptDetectionResult {
  const hasArabic = ARABIC_SCRIPT_RE.test(text);
  const hasUrduSpecific = URDU_SPECIFIC_RE.test(text);
  if (hasUrduSpecific) {
    return {
      script: 'urdu',
      direction: 'rtl',
      hasArabic: true,
      hasUrduSpecific: true,
      skipUppercase: true,
      langTag: 'ur',
    };
  }
  if (hasArabic) {
    return {
      script: 'arabic',
      direction: 'rtl',
      hasArabic: true,
      hasUrduSpecific: false,
      skipUppercase: true,
      langTag: 'ar',
    };
  }
  return {
    script: 'latin',
    direction: 'ltr',
    hasArabic: false,
    hasUrduSpecific: false,
    skipUppercase: false,
    langTag: 'en',
  };
}

export function resolveMemeFontFamily(
  fontKey: MemeFontKey,
  script: MemeScriptKind,
  preferCaptionSans = false
): string {
  const chosen: Exclude<MemeFontKey, 'auto'> =
    fontKey === 'auto'
      ? script === 'urdu'
        ? 'nastaliq'
        : script === 'arabic'
          ? preferCaptionSans
            ? 'tajawal'
            : 'cairo'
          : preferCaptionSans
            ? 'caption-sans'
            : 'anton'
      : fontKey;

  switch (chosen) {
    case 'cairo':
      return '"Cairo", "IBM Plex Sans Arabic", "Tajawal", sans-serif';
    case 'tajawal':
      return '"Tajawal", "IBM Plex Sans Arabic", "Cairo", sans-serif';
    case 'nastaliq':
      return '"Noto Nastaliq Urdu", "Noto Naskh Arabic", "IBM Plex Sans Arabic", sans-serif';
    case 'anton':
      return '"Anton", "Impact", "Arial Black", "IBM Plex Sans Arabic", sans-serif';
    case 'caption-sans':
    default:
      return '"IBM Plex Sans Arabic", "Plus Jakarta Sans", system-ui, sans-serif';
  }
}

export function resolveEffectiveDirection(
  explicitDir: MemeTextDirection,
  text: string
): 'rtl' | 'ltr' {
  if (explicitDir === 'rtl' || explicitDir === 'ltr') return explicitDir;
  return detectTextScript(text).direction;
}

/**
 * Resolves Canvas textAlign strictly via logical start/center/end semantics
 * paired with explicit ctx.direction ('rtl' | 'ltr').
 */
export function resolveCanvasTextAlign(align: MemeTextAlign): CanvasTextAlign {
  if (align === 'start') return 'start';
  if (align === 'end') return 'end';
  return 'center';
}

export interface FontLoadStatus {
  family: string;
  loaded: boolean;
}

export async function ensureMemeFontsLoaded(
  fontSpecs: string[] = [
    '700 32px "IBM Plex Sans Arabic"',
    '600 24px "IBM Plex Sans Arabic"',
    '700 32px "Cairo"',
    '700 32px "Tajawal"',
    '700 32px "Noto Nastaliq Urdu"',
    '700 36px "Anton"',
  ]
): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts?.load) {
    return false;
  }
  try {
    await Promise.all(fontSpecs.map((spec) => document.fonts.load(spec).catch(() => [])));
    await document.fonts.ready;
    return true;
  } catch {
    return false;
  }
}

export interface MeasureCtxLike {
  font: string;
  measureText: (text: string) => { width: number };
}

/**
 * Word-boundary segmentation powered by Intl.Segmenter so Arabic & Urdu words
 * are NEVER split mid-word (which breaks contextual shaping/ligatures).
 */
export function tokenizeLineWords(line: string, langTag = 'ar'): string[] {
  if (!line) return [];
  const IntlObj = globalThis.Intl as typeof Intl & {
    Segmenter?: new (
      locale?: string | string[],
      options?: { granularity?: 'grapheme' | 'word' | 'sentence' }
    ) => {
      segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }>;
    };
  };

  if (typeof IntlObj?.Segmenter === 'function') {
    const segmenter = new IntlObj.Segmenter(langTag, { granularity: 'word' });
    const rawTokens: string[] = [];
    for (const seg of segmenter.segment(line)) {
      rawTokens.push(seg.segment);
    }
    // Re-group non-space punctuation with neighboring word tokens, splitting only on whitespace runs
    const words: string[] = [];
    let current = '';
    for (const tok of rawTokens) {
      if (/^\s+$/.test(tok)) {
        if (current) {
          words.push(current);
          current = '';
        }
      } else {
        current += tok;
      }
    }
    if (current) words.push(current);
    return words;
  }

  return line.trim().split(/\s+/).filter(Boolean);
}

/**
 * Wraps text strictly at word boundaries using Intl.Segmenter tokens.
 * Never breaks inside an Arabic/Urdu word so every connected glyph stays intact.
 */
export function wrapTextWithSegmenter(
  ctx: MeasureCtxLike,
  text: string,
  maxWidth: number,
  fontCss: string,
  langTag = 'ar'
): { lines: string[]; widestLinePx: number } {
  ctx.font = fontCss;
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];
  let widestLinePx = 0;

  for (const para of paragraphs) {
    const words = tokenizeLineWords(para, langTag);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let currentLine = words[0];
    let currentWidth = ctx.measureText(currentLine).width;
    if (currentWidth > widestLinePx) widestLinePx = currentWidth;

    for (let i = 1; i < words.length; i++) {
      const candidate = `${currentLine} ${words[i]}`;
      const candidateWidth = ctx.measureText(candidate).width;
      if (candidateWidth <= maxWidth) {
        currentLine = candidate;
        currentWidth = candidateWidth;
      } else {
        lines.push(currentLine);
        if (currentWidth > widestLinePx) widestLinePx = currentWidth;
        currentLine = words[i];
        currentWidth = ctx.measureText(currentLine).width;
      }
    }
    lines.push(currentLine);
    if (currentWidth > widestLinePx) widestLinePx = currentWidth;
  }

  return { lines, widestLinePx };
}

export interface AutoFitResult {
  fontSize: number;
  lines: string[];
  lineHeightPx: number;
  widestLinePx: number;
  totalHeightPx: number;
  fitsBox: boolean;
}

/**
 * Binary-search auto-fit engine choosing the largest font size in [minSize, maxSize]
 * whose word-wrapped lines fit inside both boxWidth and boxHeight without mid-word breaks.
 */
export function binarySearchFitFontSize(
  ctx: MeasureCtxLike,
  text: string,
  boxWidth: number,
  boxHeight: number,
  minSize: number,
  maxSize: number,
  fontWeight: number,
  fontFamily: string,
  lineHeightMult: number,
  langTag = 'ar'
): AutoFitResult {
  const safeMin = Math.max(10, Math.round(minSize));
  const safeMax = Math.max(safeMin, Math.round(maxSize));
  const safeW = Math.max(40, boxWidth);
  const safeH = Math.max(24, boxHeight);

  let lo = safeMin;
  let hi = safeMax;
  let bestSize = safeMin;
  let bestWrapped = wrapTextWithSegmenter(
    ctx,
    text,
    safeW,
    `${fontWeight} ${safeMin}px ${fontFamily}`,
    langTag
  );

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const fontCss = `${fontWeight} ${mid}px ${fontFamily}`;
    const wrapped = wrapTextWithSegmenter(ctx, text, safeW, fontCss, langTag);
    const lineHeightPx = mid * lineHeightMult;
    const totalHeight = Math.max(1, wrapped.lines.length) * lineHeightPx;
    const fits = wrapped.widestLinePx <= safeW + 1 && totalHeight <= safeH + 1;

    if (fits) {
      bestSize = mid;
      bestWrapped = wrapped;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  const finalLineH = bestSize * lineHeightMult;
  const totalHeightPx = Math.max(1, bestWrapped.lines.length) * finalLineH;
  return {
    fontSize: bestSize,
    lines: bestWrapped.lines,
    lineHeightPx: finalLineH,
    widestLinePx: bestWrapped.widestLinePx,
    totalHeightPx,
    fitsBox: bestWrapped.widestLinePx <= safeW + 2 && totalHeightPx <= safeH + 2,
  };
}

export interface ConnectedGlyphDiagnostic {
  isConnectedShapingOk: boolean;
  sampleText: string;
  isolatedWidthPx: number;
  connectedWidthPx: number;
  compressionRatio: number;
  ibmPlexLoaded: boolean;
  cairoOrTajawalLoaded: boolean;
  nastaliqLoaded: boolean;
  statusLevel: 'optimal' | 'good' | 'fallback-warn';
}

export const CONNECTED_SAMPLE_STRING = 'مَرحباً بالعالم — کیسا ہے';

/**
 * Checks whether the canvas shaping engine merges connected Arabic letters
 * (comparing isolated separated glyphs vs joined word shaping + loaded font faces).
 */
export function evaluateConnectedGlyphHealth(ctx: MeasureCtxLike): ConnectedGlyphDiagnostic {
  const activeFont = '700 28px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.font = activeFont;

  const connectedWord = 'مرحباً';
  const isolatedChars = 'م ر ح ب اً';
  const connectedWidthPx = Math.round(ctx.measureText(connectedWord).width * 10) / 10;
  const isolatedWidthPx = Math.round(ctx.measureText(isolatedChars).width * 10) / 10;
  const compressionRatio =
    isolatedWidthPx > 0 ? Math.round((connectedWidthPx / isolatedWidthPx) * 100) / 100 : 1;

  // Connected Arabic forms are meaningfully narrower than isolated spaced characters (ratio < 0.78)
  const isConnectedShapingOk = connectedWidthPx > 10 && compressionRatio < 0.82;

  let ibmPlexLoaded = false;
  let cairoOrTajawalLoaded = false;
  let nastaliqLoaded = false;

  if (typeof document !== 'undefined' && document.fonts?.check) {
    ibmPlexLoaded = document.fonts.check('700 20px "IBM Plex Sans Arabic"');
    cairoOrTajawalLoaded =
      document.fonts.check('700 20px "Cairo"') || document.fonts.check('700 20px "Tajawal"');
    nastaliqLoaded = document.fonts.check('400 20px "Noto Nastaliq Urdu"');
  }

  const statusLevel: ConnectedGlyphDiagnostic['statusLevel'] =
    isConnectedShapingOk && (ibmPlexLoaded || cairoOrTajawalLoaded)
      ? 'optimal'
      : isConnectedShapingOk
        ? 'good'
        : 'fallback-warn';

  return {
    isConnectedShapingOk,
    sampleText: CONNECTED_SAMPLE_STRING,
    isolatedWidthPx,
    connectedWidthPx,
    compressionRatio,
    ibmPlexLoaded,
    cairoOrTajawalLoaded,
    nastaliqLoaded,
    statusLevel,
  };
}

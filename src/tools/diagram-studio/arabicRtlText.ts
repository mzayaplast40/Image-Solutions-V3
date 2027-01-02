export const DIAGRAM_LOCAL_FONT_STACK =
  "'Cairo', 'IBM Plex Sans Arabic', 'Noto Nastaliq Urdu', system-ui, -apple-system, sans-serif";

export const URDU_NASTALIQ_FONT_STACK =
  "'Noto Nastaliq Urdu', 'IBM Plex Sans Arabic', 'Cairo', system-ui, sans-serif";

const RTL_CHAR_REGEX = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const URDU_SPECIFIC_REGEX = /[\u0679\u067E\u0686\u0688\u0691\u0698\u06A9\u06AF\u06BA\u06BE\u06C1\u06C3\u06CC\u06D2\u06D3]/;
const ARABIC_INDIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function normalizeArabicDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_DIGIT_MAP[ch] ?? ch);
}

export function detectTextDirection(text: string): 'rtl' | 'ltr' {
  if (!text) return 'ltr';
  return RTL_CHAR_REGEX.test(text) ? 'rtl' : 'ltr';
}

export function isUrduScript(text: string): boolean {
  return URDU_SPECIFIC_REGEX.test(text);
}

export function resolveLabelFontFamily(text: string, preferred?: string): string {
  if (isUrduScript(text)) {
    return URDU_NASTALIQ_FONT_STACK;
  }
  return preferred || DIAGRAM_LOCAL_FONT_STACK;
}

let measureCanvas: HTMLCanvasElement | null = null;

function measureTextWidthPx(text: string, fontCss: string): number {
  if (typeof document !== 'undefined') {
    if (!measureCanvas) {
      measureCanvas = document.createElement('canvas');
    }
    const ctx = measureCanvas.getContext('2d');
    if (ctx) {
      ctx.font = fontCss;
      return ctx.measureText(text).width;
    }
  }
  // Deterministic fallback for Node / Web Worker environments without DOM Canvas
  let est = 0;
  for (const ch of text) {
    est += RTL_CHAR_REGEX.test(ch) ? 8.2 : ch === ' ' ? 4.2 : 7.6;
  }
  return est;
}

export async function ensureLocalDiagramFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.allSettled([
      document.fonts.load('600 14px "Cairo"'),
      document.fonts.load('500 14px "IBM Plex Sans Arabic"'),
      document.fonts.load('400 14px "Noto Nastaliq Urdu"'),
    ]);
  } catch {
    // Ignore when running inside stripped environments
  }
}

function segmentWordsLogical(paragraph: string, locale = 'ar'): string[] {
  const IntlAny = Intl as unknown as {
    Segmenter?: new (
      loc: string,
      opts: { granularity: 'word' | 'grapheme' | 'sentence' }
    ) => { segment: (text: string) => Iterable<{ segment: string }> };
  };
  if (typeof IntlAny.Segmenter === 'function') {
    const seg = new IntlAny.Segmenter(locale, { granularity: 'word' });
    const parts: string[] = [];
    for (const item of seg.segment(paragraph)) {
      parts.push(item.segment);
    }
    return parts;
  }
  return paragraph.split(/(\s+)/);
}

/**
 * Wraps text strictly at word boundaries using Intl.Segmenter + measureText.
 * Preserves logical order for mixed Arabic/English/numerals/codes such as
 * "الحالة: pending" or "طلب #1024 — approved" without splitting words.
 */
export function wrapTextByWordBoundaries(
  text: string,
  maxWidthPx: number,
  fontSize = 14,
  fontFamily = DIAGRAM_LOCAL_FONT_STACK
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  const fontCss = `600 ${fontSize}px ${fontFamily}`;

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const tokens = segmentWordsLogical(trimmed, isUrduScript(trimmed) ? 'ur' : 'ar');
    let currentLine = '';

    for (const token of tokens) {
      const candidate = currentLine ? `${currentLine}${token}` : token.trimStart();
      if (!currentLine) {
        currentLine = candidate;
        continue;
      }
      const w = measureTextWidthPx(candidate.trimEnd(), fontCss);
      if (w <= maxWidthPx || /^\s+$/.test(token)) {
        currentLine = candidate;
      } else {
        lines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
      }
    }
    if (currentLine.trimEnd()) {
      lines.push(currentLine.trimEnd());
    }
  }

  return lines.length > 0 ? lines : [''];
}

export function measureLabelBox(
  text: string,
  fontSize = 14,
  preferredFont = DIAGRAM_LOCAL_FONT_STACK,
  maxWidth = 240
): {
  lines: string[];
  width: number;
  height: number;
  lineHeight: number;
  direction: 'rtl' | 'ltr';
  fontFamily: string;
} {
  const direction = detectTextDirection(text);
  const urdu = isUrduScript(text);
  const fontFamily = resolveLabelFontFamily(text, preferredFont);
  const lineHeight = Math.round(fontSize * (urdu ? 1.72 : 1.42));
  const lines = wrapTextByWordBoundaries(text, maxWidth - 28, fontSize, fontFamily);
  const fontCss = `600 ${fontSize}px ${fontFamily}`;

  let maxLineW = 0;
  for (const line of lines) {
    const w = measureTextWidthPx(line, fontCss);
    if (w > maxLineW) maxLineW = w;
  }

  const width = Math.max(120, Math.min(maxWidth + 24, Math.ceil(maxLineW + 34)));
  const height = Math.max(48, Math.ceil(lines.length * lineHeight + (urdu ? 24 : 18)));
  return { lines, width, height, lineHeight, direction, fontFamily };
}

let cachedEmbeddedFontCss: string | null = null;

async function fetchAsBase64DataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) return '';
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:font/woff2;base64,${btoa(binary)}`;
}

/**
 * Generates self-contained @font-face CSS with embedded base64 fonts bundled by Vite
 * so SVG-as-Image -> Canvas PNG rasterization preserves Arabic and Urdu shaping offline.
 */
export async function getEmbeddedSvgFontFaceCss(): Promise<string> {
  if (cachedEmbeddedFontCss !== null) return cachedEmbeddedFontCss;
  if (typeof window === 'undefined' || typeof fetch === 'undefined' || typeof btoa === 'undefined') return '';
  try {
    const [
      { default: cairoArabicUrl },
      { default: cairoLatinUrl },
      { default: ibmPlexArabicUrl },
      { default: notoNastaliqUrduUrl },
    ] = await Promise.all([
      import('@fontsource/cairo/files/cairo-arabic-600-normal.woff2?url'),
      import('@fontsource/cairo/files/cairo-latin-600-normal.woff2?url'),
      import('@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-500-normal.woff2?url'),
      import('@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff2?url'),
    ]);
    const [cairoAr, cairoEn, plexAr, nastaliqUr] = await Promise.all([
      fetchAsBase64DataUrl(cairoArabicUrl),
      fetchAsBase64DataUrl(cairoLatinUrl),
      fetchAsBase64DataUrl(ibmPlexArabicUrl),
      fetchAsBase64DataUrl(notoNastaliqUrduUrl),
    ]);
    const rules: string[] = [];
    if (cairoAr) {
      rules.push(`@font-face{font-family:'Cairo';font-weight:600;src:url(${cairoAr}) format('woff2');}`);
    }
    if (cairoEn) {
      rules.push(`@font-face{font-family:'Cairo';font-weight:600;src:url(${cairoEn}) format('woff2');}`);
    }
    if (plexAr) {
      rules.push(`@font-face{font-family:'IBM Plex Sans Arabic';font-weight:500;src:url(${plexAr}) format('woff2');}`);
    }
    if (nastaliqUr) {
      rules.push(`@font-face{font-family:'Noto Nastaliq Urdu';font-weight:400;src:url(${nastaliqUr}) format('woff2');}`);
    }
    cachedEmbeddedFontCss = rules.join('\n');
    return cachedEmbeddedFontCss;
  } catch {
    return '';
  }
}

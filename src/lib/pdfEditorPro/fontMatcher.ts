import type { FontMatchResult } from './types.ts';

const RTL_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasRtlText(text: string): boolean {
  return RTL_RE.test(text);
}

/**
 * Matches an embedded PDF font name (e.g. `BCDFEE+Arial-BoldMT`, `TimesNewRomanPS`, `Cairo-Regular`)
 * to the closest bundled StandardFonts fallback and flags whether it is an exact/safe match.
 */
export function matchPdfFontName(rawFontName: string, rawFontFamily = ''): FontMatchResult {
  const combined = `${rawFontName} ${rawFontFamily}`.toLowerCase().replace(/^[a-z]{6}\+/, '');
  const bold = /\b(bold|bld|demi|semi|black|heavy|700|800|900)\b|[-_](b|bd|bold)/i.test(combined);
  const italic = /\b(italic|ital|oblique|obl|slant)\b|[-_](i|it|ob)/i.test(combined);
  const isArabicHint = /(cairo|noto.*arab|naskh|amiri|plex.*arab|tahoma|traditional.*arab|simplified.*arab|arab|urdu|nastaliq)/i.test(
    combined
  );

  let family: 'helvetica' | 'times' | 'courier' = 'helvetica';
  let exactMatch = false;

  if (/(courier|consolas|mono|menlo|fixed|sourcecode)/i.test(combined)) {
    family = 'courier';
    exactMatch = /courier/i.test(combined);
  } else if (/(times|georgia|garamond|cambria|palatino|serif|minion|baskerville)/i.test(combined)) {
    family = 'times';
    exactMatch = /times/i.test(combined);
  } else {
    family = 'helvetica';
    exactMatch = /(helvetica|arial|liberation\s*sans)/i.test(combined);
  }

  if (isArabicHint) {
    exactMatch = false;
  }

  const labelBase =
    family === 'courier' ? 'Courier' : family === 'times' ? 'Times Roman' : 'Helvetica';
  const styleSuffix =
    bold && italic ? ' Bold Oblique' : bold ? ' Bold' : italic ? ' Oblique' : '';
  const matchedLabel = isArabicHint ? 'IBM Plex Sans Arabic (RTL)' : `${labelBase}${styleSuffix}`;

  return {
    family,
    bold,
    italic,
    isArabicHint,
    exactMatch,
    matchedLabel,
  };
}

export interface LocalArabicFontAvailability {
  cairo: boolean;
  notoNaskh: boolean;
}

/**
 * Checks whether optional user-supplied Arabic TTF fonts exist locally in public/fonts/.
 * Never makes external network/CDN calls.
 */
export async function checkLocalArabicTtfFonts(): Promise<LocalArabicFontAvailability> {
  const probe = async (path: string): Promise<boolean> => {
    try {
      const res = await fetch(path, { method: 'HEAD' });
      return res.ok;
    } catch {
      return false;
    }
  };
  const [cairo, notoNaskh] = await Promise.all([
    probe('/fonts/Cairo-Regular.ttf'),
    probe('/fonts/NotoNaskhArabic-Regular.ttf'),
  ]);
  return { cairo, notoNaskh };
}

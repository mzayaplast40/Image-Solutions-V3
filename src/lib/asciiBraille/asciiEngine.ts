import type {
  AsciiArtOutput,
  AsciiConversionSettings,
  EmojiPaletteSwatch,
} from './asciiTypes.ts';

export const DETAILED_ASCII_RAMP =
  '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ';
export const COMPACT_ASCII_RAMP = '@%#*+=-:. ';
export const BLOCK_SHADES_RAMP = '█▓▒░ ';
export const CP437_QUADRANT_CHARS = [
  ' ',
  '▘',
  '▝',
  '▀',
  '▖',
  '▌',
  '▞',
  '▛',
  '▗',
  '▚',
  '▐',
  '▜',
  '▄',
  '▙',
  '▟',
  '█',
] as const;

/**
 * Braille Unicode dot bitmask layout for a 2x4 dot cell:
 * Left column rows 0..3 -> 0x01, 0x02, 0x04, 0x40
 * Right column rows 0..3 -> 0x08, 0x10, 0x20, 0x80
 */
export const BRAILLE_LEFT_BITS = [0x01, 0x02, 0x04, 0x40] as const;
export const BRAILLE_RIGHT_BITS = [0x08, 0x10, 0x20, 0x80] as const;

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// Deterministic 16x16 void-and-cluster blue-noise threshold matrix (0..255)
const BLUE_NOISE_16X16 = (() => {
  const size = 16;
  const out = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Interleaved R2 quasi-random dispersion yields smooth isotropic blue-noise thresholds
      const val = ((x * 73856093) ^ (y * 19349663) ^ ((x + y) * 83492791)) >>> 0;
      const fine = (((x & 3) * 4 + (y & 3)) * 17 + (val % 19)) % 256;
      out[y * size + x] = fine;
    }
  }
  return out;
})();

const FALLBACK_EMOJI_RGB: Array<[string, number, number, number]> = [
  ['⬛', 20, 20, 22],
  ['⬜', 244, 244, 246],
  ['🟥', 220, 46, 56],
  ['🟧', 243, 128, 36],
  ['🟨', 247, 212, 62],
  ['🟩', 76, 178, 82],
  ['🟦', 52, 128, 228],
  ['🟪', 148, 82, 206],
  ['🟫', 132, 82, 54],
  ['🌸', 244, 176, 206],
  ['🌻', 238, 194, 48],
  ['🌊', 44, 142, 204],
  ['🌿', 96, 168, 84],
  ['🔥', 244, 134, 44],
  ['💜', 162, 92, 224],
  ['🩵', 128, 214, 244],
];

export function srgbChannelToLinear(c255: number): number {
  const c = c255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb255(lin: number): number {
  const clamped = Math.max(0, Math.min(1, lin));
  const s =
    clamped <= 0.0031308
      ? clamped * 12.92
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

export function rgbToOklab(r255: number, g255: number, b255: number): { l: number; a: number; b: number } {
  const r = srgbChannelToLinear(r255);
  const g = srgbChannelToLinear(g255);
  const b = srgbChannelToLinear(b255);

  const lComp = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const mComp = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const sComp = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const lCbrt = Math.cbrt(lComp);
  const mCbrt = Math.cbrt(mComp);
  const sCbrt = Math.cbrt(sComp);

  return {
    l: 0.2104542553 * lCbrt + 0.793617785 * mCbrt - 0.0040720468 * sCbrt,
    a: 1.9779984951 * lCbrt - 2.428592205 * mCbrt + 0.4505937099 * sCbrt,
    b: 0.0259040371 * lCbrt + 0.7827717662 * mCbrt - 0.808675766 * sCbrt,
  };
}

let cachedEmojiPalette: EmojiPaletteSwatch[] | null = null;

/**
 * Pre-samples emoji glyphs onto a tiny offscreen canvas when DOM Canvas is available,
 * converting average colors into OKLab for perceptual mosaic matching.
 */
export function buildEmojiOklabPalette(): EmojiPaletteSwatch[] {
  if (cachedEmojiPalette) return cachedEmojiPalette;

  if (typeof document !== 'undefined') {
    try {
      const c = document.createElement('canvas');
      c.width = 24;
      c.height = 24;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const swatches: EmojiPaletteSwatch[] = [];
        for (const [emoji] of FALLBACK_EMOJI_RGB) {
          ctx.clearRect(0, 0, 24, 24);
          ctx.font = '20px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(emoji, 12, 12);
          const data = ctx.getImageData(0, 0, 24, 24).data;
          let sumR = 0;
          let sumG = 0;
          let sumB = 0;
          let sumW = 0;
          for (let i = 0; i < data.length; i += 4) {
            const a = data[i + 3];
            if (a > 24) {
              const w = a / 255;
              sumR += data[i] * w;
              sumG += data[i + 1] * w;
              sumB += data[i + 2] * w;
              sumW += w;
            }
          }
          if (sumW > 4) {
            const lab = rgbToOklab(sumR / sumW, sumG / sumW, sumB / sumW);
            swatches.push({ emoji, ...lab });
          }
        }
        if (swatches.length >= 6) {
          cachedEmojiPalette = swatches;
          return swatches;
        }
      }
    } catch {
      // Fallback to static RGB -> OKLab calibration below
    }
  }

  cachedEmojiPalette = FALLBACK_EMOJI_RGB.map(([emoji, r, g, b]) => ({
    emoji,
    ...rgbToOklab(r, g, b),
  }));
  return cachedEmojiPalette;
}

/**
 * Measures actual rendered glyph ink density on a tiny offscreen canvas and returns
 * the user's custom characters ordered from lightest/sparsest to darkest/densest ink.
 */
export function sortCustomCharactersByDensity(rawCharset: string): string[] {
  const uniqueChars = Array.from(new Set(Array.from(rawCharset || ' .:#@')));
  if (uniqueChars.length <= 1) return uniqueChars.length ? uniqueChars : [' ', '#'];

  if (typeof document === 'undefined') {
    return uniqueChars;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 28;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return uniqueChars;

    const measured = uniqueChars.map((ch) => {
      ctx.clearRect(0, 0, 24, 28);
      ctx.fillStyle = '#000000';
      ctx.font = '20px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, 12, 14);
      const data = ctx.getImageData(0, 0, 24, 28).data;
      let ink = 0;
      for (let i = 3; i < data.length; i += 4) {
        ink += data[i];
      }
      return { ch, ink };
    });

    measured.sort((a, b) => b.ink - a.ink); // Densest first (maps dark-to-light consistently)
    return measured.map((m) => m.ch);
  } catch {
    return uniqueChars;
  }
}

export function computeGridDimensions(
  srcWidth: number,
  srcHeight: number,
  cols: number,
  cellAspect: number,
  mode: AsciiConversionSettings['mode']
): { cols: number; rows: number; sampleW: number; sampleH: number } {
  const safeCols = Math.max(8, Math.min(260, Math.round(cols)));
  const safeAspect = Math.max(0.3, Math.min(0.8, cellAspect));
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const rows = Math.max(1, Math.round(safeCols * (safeH / safeW) * safeAspect));

  if (mode === 'braille') {
    return { cols: safeCols, rows, sampleW: safeCols * 2, sampleH: rows * 4 };
  }
  if (mode === 'cp437-ansi') {
    return { cols: safeCols, rows, sampleW: safeCols * 2, sampleH: rows * 2 };
  }
  return { cols: safeCols, rows, sampleW: safeCols, sampleH: rows };
}

export function computeOtsuThreshold(lums: Float32Array): number {
  const hist = new Int32Array(256);
  const n = lums.length;
  if (n === 0) return 128;

  for (let i = 0; i < n; i++) {
    const bin = Math.max(0, Math.min(255, Math.round(lums[i])));
    hist[bin]++;
  }

  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let varMax = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = n - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > varMax) {
      varMax = between;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Local 3x3 Sobel gradient edge enhancement written inside asciiBraille/ folder.
 */
function applyLocalSobelBoost(lums: Float32Array, w: number, h: number, strength01: number): void {
  if (strength01 <= 0 || w < 3 || h < 3) return;
  const copy = new Float32Array(lums);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      const gx =
        -copy[i - w - 1] +
        copy[i - w + 1] -
        2 * copy[i - 1] +
        2 * copy[i + 1] -
        copy[i + w - 1] +
        copy[i + w + 1];
      const gy =
        -copy[i - w - 1] -
        2 * copy[i - w] -
        copy[i - w + 1] +
        copy[i + w - 1] +
        2 * copy[i + w] +
        copy[i + w + 1];
      const mag = Math.min(255, Math.hypot(gx, gy) * 0.35);
      // Edge-emphasis sharpens/darkens strong contours cleanly
      lums[i] = Math.max(0, Math.min(255, copy[i] - mag * strength01 * 0.85));
    }
  }
}

/**
 * Computes adjusted Rec. 709 luminance + average RGB on the exact target sampling grid.
 */
function sampleAdjustedGrid(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  sampleW: number,
  sampleH: number,
  settings: AsciiConversionSettings
): { lums: Float32Array; rgb: Uint8Array } {
  const total = sampleW * sampleH;
  const lums = new Float32Array(total);
  const rgb = new Uint8Array(total * 3);

  const contrastFactor = (259 * (settings.contrast + 255)) / (255 * (259 - settings.contrast));
  const gammaInv = 1 / Math.max(0.2, settings.gamma);

  // Portrait-centered square crop when 'profile-braille' preset is selected
  const isSquareCrop = settings.chatPreset === 'profile-braille';
  const side = isSquareCrop ? Math.min(srcW, srcH) : 0;
  const cropX0 = isSquareCrop ? Math.floor((srcW - side) / 2) : 0;
  const cropY0 = isSquareCrop ? Math.floor((srcH - side) * 0.35) : 0;
  const cropW = isSquareCrop ? side : srcW;
  const cropH = isSquareCrop ? side : srcH;

  for (let sy = 0; sy < sampleH; sy++) {
    const y0 = cropY0 + Math.floor((sy * cropH) / sampleH);
    const y1 = Math.max(y0 + 1, cropY0 + Math.floor(((sy + 1) * cropH) / sampleH));
    for (let sx = 0; sx < sampleW; sx++) {
      const x0 = cropX0 + Math.floor((sx * cropW) / sampleW);
      const x1 = Math.max(x0 + 1, cropX0 + Math.floor(((sx + 1) * cropW) / sampleW));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;
      for (let py = y0; py < y1; py++) {
        const pRow = py * srcW;
        for (let px = x0; px < x1; px++) {
          const idx = (pRow + px) * 4;
          const a = rgba[idx + 3] / 255;
          // Composite transparent pixels over dark terminal canvas cleanly
          sumR += rgba[idx] * a;
          sumG += rgba[idx + 1] * a;
          sumB += rgba[idx + 2] * a;
          count++;
        }
      }

      const avgR = count > 0 ? sumR / count : 0;
      const avgG = count > 0 ? sumG / count : 0;
      const avgB = count > 0 ? sumB / count : 0;

      const cIdx = sy * sampleW + sx;
      rgb[cIdx * 3] = Math.round(avgR);
      rgb[cIdx * 3 + 1] = Math.round(avgG);
      rgb[cIdx * 3 + 2] = Math.round(avgB);

      let lum255: number;
      if (settings.useLinearLuminance) {
        const yLin =
          0.2126 * srgbChannelToLinear(avgR) +
          0.7152 * srgbChannelToLinear(avgG) +
          0.0722 * srgbChannelToLinear(avgB);
        lum255 = linearToSrgb255(yLin);
      } else {
        lum255 = 0.2126 * avgR + 0.7152 * avgG + 0.0722 * avgB;
      }

      // Apply brightness, contrast, and gamma
      let v = lum255 + settings.brightness * 2.2;
      v = contrastFactor * (v - 128) + 128;
      v = Math.max(0, Math.min(255, v));
      v = 255 * Math.pow(v / 255, gammaInv);
      lums[cIdx] = settings.invert ? 255 - v : v;
    }
  }

  if (settings.autoLevels && total > 0) {
    let minV = 255;
    let maxV = 0;
    for (let i = 0; i < total; i++) {
      if (lums[i] < minV) minV = lums[i];
      if (lums[i] > maxV) maxV = lums[i];
    }
    const span = maxV - minV;
    if (span > 6) {
      const scale = 255 / span;
      for (let i = 0; i < total; i++) {
        lums[i] = Math.max(0, Math.min(255, (lums[i] - minV) * scale));
      }
    }
  }

  if (settings.edgeEmphasis > 0) {
    applyLocalSobelBoost(lums, sampleW, sampleH, Math.max(0, Math.min(1, settings.edgeEmphasis / 100)));
  }

  return { lums, rgb };
}

function buildDitheredBinaryMask(
  lums: Float32Array,
  w: number,
  h: number,
  threshold: number,
  mode: AsciiConversionSettings['ditherMode']
): Uint8Array {
  const mask = new Uint8Array(w * h);
  if (mode === 'none') {
    for (let i = 0; i < lums.length; i++) {
      mask[i] = lums[i] >= threshold ? 1 : 0;
    }
    return mask;
  }

  if (mode === 'bayer-4x4') {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const bias = (BAYER_4X4[y & 3][x & 3] / 16 - 0.5) * 96;
        mask[row + x] = lums[row + x] + bias >= threshold ? 1 : 0;
      }
    }
    return mask;
  }

  if (mode === 'blue-noise') {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const bRow = (y & 15) * 16;
      for (let x = 0; x < w; x++) {
        const bn = BLUE_NOISE_16X16[bRow + (x & 15)];
        const bias = (bn / 255 - 0.5) * 110;
        mask[row + x] = lums[row + x] + bias >= threshold ? 1 : 0;
      }
    }
    return mask;
  }

  const work = new Float32Array(lums);
  if (mode === 'floyd-steinberg') {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const oldVal = work[i];
        const on = oldVal >= threshold ? 1 : 0;
        mask[i] = on;
        const err = oldVal - (on ? 255 : 0);
        if (x + 1 < w) work[i + 1] += (err * 7) / 16;
        if (y + 1 < h) {
          if (x > 0) work[i + w - 1] += (err * 3) / 16;
          work[i + w] += (err * 5) / 16;
          if (x + 1 < w) work[i + w + 1] += err / 16;
        }
      }
    }
    return mask;
  }

  // Atkinson dithering (6 neighbors, 1/8 error each -> 6/8 total keeps crisp highlights)
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const oldVal = work[i];
      const on = oldVal >= threshold ? 1 : 0;
      mask[i] = on;
      const err = (oldVal - (on ? 255 : 0)) / 8;
      if (x + 1 < w) work[i + 1] += err;
      if (x + 2 < w) work[i + 2] += err;
      if (y + 1 < h) {
        if (x > 0) work[i + w - 1] += err;
        work[i + w] += err;
        if (x + 1 < w) work[i + w + 1] += err;
      }
      if (y + 2 < h) work[i + w * 2] += err;
    }
  }
  return mask;
}

function findNearestEmojiOklab(
  r: number,
  g: number,
  b: number,
  palette: EmojiPaletteSwatch[]
): string {
  const target = rgbToOklab(r, g, b);
  let bestEmoji = palette[0]?.emoji ?? '⬛';
  let bestDist = Infinity;

  for (let i = 0; i < palette.length; i++) {
    const sw = palette[i];
    const dl = target.l - sw.l;
    const da = target.a - sw.a;
    const db = target.b - sw.b;
    const dist = dl * dl + da * da + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestEmoji = sw.emoji;
    }
  }
  return bestEmoji;
}

/**
 * Pure core ASCII / Braille / Unicode / Emoji mosaic converter.
 * Safe in Browser Main Thread, Dedicated Web Worker, and Node.js tests.
 */
export function convertRgbaToAsciiArt(
  rgba: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  settings: AsciiConversionSettings,
  emojiPalette: EmojiPaletteSwatch[] = buildEmojiOklabPalette(),
  sortedCustomChars: string[] = sortCustomCharactersByDensity(settings.customCharset)
): AsciiArtOutput {
  const { cols, rows, sampleW, sampleH } = computeGridDimensions(
    srcWidth,
    srcHeight,
    settings.cols,
    settings.cellAspect,
    settings.mode
  );
  const { lums, rgb } = sampleAdjustedGrid(rgba, srcWidth, srcHeight, sampleW, sampleH, settings);
  const usedThreshold = settings.useOtsuThreshold
    ? computeOtsuThreshold(lums)
    : Math.max(0, Math.min(255, settings.manualThreshold));

  const cellRgb = new Uint8Array(cols * rows * 3);
  const lines: string[] = new Array(rows);
  const ansiLines: string[] = new Array(rows);

  if (settings.mode === 'braille') {
    const dots = buildDitheredBinaryMask(lums, sampleW, sampleH, usedThreshold, settings.ditherMode);
    for (let r = 0; r < rows; r++) {
      let line = '';
      let ansiLine = '';
      for (let c = 0; c < cols; c++) {
        const bx = c * 2;
        const by = r * 4;
        let mask = 0;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;

        for (let dy = 0; dy < 4; dy++) {
          const leftIdx = (by + dy) * sampleW + bx;
          const rightIdx = leftIdx + 1;
          if (dots[leftIdx]) mask |= BRAILLE_LEFT_BITS[dy];
          if (dots[rightIdx]) mask |= BRAILLE_RIGHT_BITS[dy];
          sumR += rgb[leftIdx * 3] + rgb[rightIdx * 3];
          sumG += rgb[leftIdx * 3 + 1] + rgb[rightIdx * 3 + 1];
          sumB += rgb[leftIdx * 3 + 2] + rgb[rightIdx * 3 + 2];
        }

        const outIdx = (r * cols + c) * 3;
        const avgR = Math.round(sumR / 8);
        const avgG = Math.round(sumG / 8);
        const avgB = Math.round(sumB / 8);
        cellRgb[outIdx] = avgR;
        cellRgb[outIdx + 1] = avgG;
        cellRgb[outIdx + 2] = avgB;

        const ch =
          mask === 0 && settings.nonCollapsingBlank
            ? '\u2804'
            : String.fromCodePoint(0x2800 + mask);
        line += ch;
        ansiLine += `\x1b[38;2;${avgR};${avgG};${avgB}m${ch}`;
      }
      lines[r] = line;
      ansiLines[r] = `${ansiLine}\x1b[0m`;
    }
  } else if (settings.mode === 'cp437-ansi') {
    for (let r = 0; r < rows; r++) {
      let line = '';
      let ansiLine = '';
      for (let c = 0; c < cols; c++) {
        const bx = c * 2;
        const by = r * 2;
        const iTL = by * sampleW + bx;
        const iTR = iTL + 1;
        const iBL = (by + 1) * sampleW + bx;
        const iBR = iBL + 1;

        let qMask = 0;
        if (lums[iTL] >= usedThreshold) qMask |= 1;
        if (lums[iTR] >= usedThreshold) qMask |= 2;
        if (lums[iBL] >= usedThreshold) qMask |= 4;
        if (lums[iBR] >= usedThreshold) qMask |= 8;

        const avgR = Math.round((rgb[iTL * 3] + rgb[iTR * 3] + rgb[iBL * 3] + rgb[iBR * 3]) / 4);
        const avgG = Math.round(
          (rgb[iTL * 3 + 1] + rgb[iTR * 3 + 1] + rgb[iBL * 3 + 1] + rgb[iBR * 3 + 1]) / 4
        );
        const avgB = Math.round(
          (rgb[iTL * 3 + 2] + rgb[iTR * 3 + 2] + rgb[iBL * 3 + 2] + rgb[iBR * 3 + 2]) / 4
        );

        const outIdx = (r * cols + c) * 3;
        cellRgb[outIdx] = avgR;
        cellRgb[outIdx + 1] = avgG;
        cellRgb[outIdx + 2] = avgB;

        const ch = CP437_QUADRANT_CHARS[qMask];
        line += ch;
        ansiLine += `\x1b[38;2;${avgR};${avgG};${avgB}m${ch}`;
      }
      lines[r] = line;
      ansiLines[r] = `${ansiLine}\x1b[0m`;
    }
  } else {
    const ramp =
      settings.mode === 'detailed-ascii'
        ? DETAILED_ASCII_RAMP
        : settings.mode === 'compact-ascii'
          ? COMPACT_ASCII_RAMP
          : settings.mode === 'block-shades'
            ? BLOCK_SHADES_RAMP
            : '';

    for (let r = 0; r < rows; r++) {
      let line = '';
      let ansiLine = '';
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const lum = lums[idx];
        const cr = rgb[idx * 3];
        const cg = rgb[idx * 3 + 1];
        const cb = rgb[idx * 3 + 2];
        cellRgb[idx * 3] = cr;
        cellRgb[idx * 3 + 1] = cg;
        cellRgb[idx * 3 + 2] = cb;

        let ch: string;
        if (settings.mode === 'binary') {
          ch = lum >= usedThreshold ? '1' : '0';
        } else if (settings.mode === 'emoji-mosaic') {
          ch = findNearestEmojiOklab(cr, cg, cb, emojiPalette);
        } else if (settings.mode === 'custom') {
          const chars = sortedCustomChars.length > 0 ? sortedCustomChars : [' ', '#'];
          // Map high luminance to lighter chars (tail of sortedCustomChars)
          const t = Math.max(0, Math.min(1, lum / 255));
          ch = chars[Math.min(chars.length - 1, Math.floor(t * (chars.length - 1)))];
        } else {
          // Ramps are ordered dark/heavy -> bright/sparse when background is bright, or dense=bright on dark terminal:
          // On dark terminal CRT, bright image regions get dense characters (index 0) and shadows get spaces.
          const norm = Math.max(0, Math.min(1, 1 - lum / 255));
          ch = ramp[Math.min(ramp.length - 1, Math.floor(norm * (ramp.length - 1)))];
        }

        line += ch;
        const ansiPrefix =
          settings.colorMode === 'bg-color' ? `\x1b[48;2;${cr};${cg};${cb}m` : `\x1b[38;2;${cr};${cg};${cb}m`;
        ansiLine += `${ansiPrefix}${ch}`;
      }
      lines[r] = line;
      ansiLines[r] = `${ansiLine}\x1b[0m`;
    }
  }

  const body = lines.join('\n');
  const plainText = settings.wrapCodeBlock ? `\`\`\`\n${body}\n\`\`\`` : body;

  return {
    cols,
    rows,
    plainText,
    ansiText: ansiLines.join('\n'),
    lines,
    cellRgb,
    charCount: plainText.length,
    lineCount: rows,
    usedThreshold,
  };
}

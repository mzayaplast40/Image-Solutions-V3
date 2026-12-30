import { sampleLutTrilinear } from './lutCubeAndHald.ts';
import type {
  CurvePoint,
  FilmGradeSettings,
  HslBandKey,
  HslMixerState,
  LabMoments,
  ParsedCubeLut,
  ReinhardLabTransfer,
  ScopeHistograms,
} from './lutTypes.ts';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function createDefaultGradeSettings(): FilmGradeSettings {
  const linear: CurvePoint[] = [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ];
  return {
    lookId: 'none',
    lutIntensity: 85,
    exposure: 0,
    contrast: 0,
    temperature: 0,
    tint: 0,
    saturation: 0,
    vibrance: 0,
    vignette: 0,
    filmGrain: 0,
    grainSize: 1.5,
    halation: 0,
    curves: {
      rgb: linear.map((p) => ({ ...p })),
      r: linear.map((p) => ({ ...p })),
      g: linear.map((p) => ({ ...p })),
      b: linear.map((p) => ({ ...p })),
    },
    hsl: {
      reds: { hue: 0, sat: 0, lum: 0 },
      oranges: { hue: 0, sat: 0, lum: 0 },
      yellows: { hue: 0, sat: 0, lum: 0 },
      greens: { hue: 0, sat: 0, lum: 0 },
      cyans: { hue: 0, sat: 0, lum: 0 },
      blues: { hue: 0, sat: 0, lum: 0 },
    },
    splitToning: {
      shadowHue: 205,
      shadowSat: 0,
      highlightHue: 38,
      highlightSat: 0,
      balance: 0,
    },
  };
}

/**
 * Evaluates a monotone Fritsch-Carlson cubic Hermite spline across 256 levels `[0, 1]`.
 */
export function buildCurveLut256(rawPoints: readonly CurvePoint[]): Float32Array {
  const lut = new Float32Array(256);
  const pts = [...rawPoints]
    .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))
    .sort((a, b) => a.x - b.x);

  if (pts.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i / 255;
    return lut;
  }

  // Deduplicate close X values cleanly
  const clean: CurvePoint[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].x - clean[clean.length - 1].x > 1e-4) {
      clean.push(pts[i]);
    } else {
      clean[clean.length - 1] = pts[i];
    }
  }

  const n = clean.length;
  if (n === 1) {
    lut.fill(clean[0].y);
    return lut;
  }

  const dxs: number[] = [];
  const ms: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(1e-5, clean[i + 1].x - clean[i].x);
    dxs.push(dx);
    ms.push((clean[i + 1].y - clean[i].y) / dx);
  }

  const c1s: number[] = [ms[0]];
  for (let i = 0; i < dxs.length - 1; i++) {
    const m0 = ms[i];
    const m1 = ms[i + 1];
    if (m0 * m1 <= 0) {
      c1s.push(0);
    } else {
      const dx0 = dxs[i];
      const dx1 = dxs[i + 1];
      const common = dx0 + dx1;
      c1s.push((3 * common) / ((common + dx1) / m0 + (common + dx0) / m1));
    }
  }
  c1s.push(ms[ms.length - 1]);

  const evalAt = (x: number): number => {
    if (x <= clean[0].x) return clean[0].y;
    if (x >= clean[n - 1].x) return clean[n - 1].y;
    let seg = 0;
    while (seg < n - 2 && x > clean[seg + 1].x) seg++;
    const h = dxs[seg];
    const t = (x - clean[seg].x) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return clamp01(
      h00 * clean[seg].y + h10 * h * c1s[seg] + h01 * clean[seg + 1].y + h11 * h * c1s[seg + 1]
    );
  };

  for (let i = 0; i < 256; i++) {
    lut[i] = evalAt(i / 255);
  }
  return lut;
}

function sampleCurve256(lut: Float32Array, v: number): number {
  const pos = clamp01(v) * 255;
  const i0 = Math.floor(pos);
  const i1 = Math.min(255, i0 + 1);
  const f = pos - i0;
  return lut[i0] * (1 - f) + lut[i1] * f;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  if (s <= 1e-5) return [l, l, l];
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [clamp01(hue2rgb(h + 1 / 3)), clamp01(hue2rgb(h)), clamp01(hue2rgb(h - 1 / 3))];
}

const HSL_BAND_CENTERS: ReadonlyArray<{ key: HslBandKey; centerDeg: number; halfWidth: number }> = [
  { key: 'reds', centerDeg: 0, halfWidth: 32 },
  { key: 'oranges', centerDeg: 30, halfWidth: 28 },
  { key: 'yellows', centerDeg: 60, halfWidth: 30 },
  { key: 'greens', centerDeg: 120, halfWidth: 48 },
  { key: 'cyans', centerDeg: 185, halfWidth: 42 },
  { key: 'blues', centerDeg: 245, halfWidth: 50 },
];

function applyHslMixer(r: number, g: number, b: number, hsl: HslMixerState): [number, number, number] {
  const [hDeg, s, l] = rgbToHsl(r, g, b);
  if (s < 0.015) return [r, g, b];

  let dHue = 0;
  let dSat = 0;
  let dLum = 0;
  for (const band of HSL_BAND_CENTERS) {
    let dist = Math.abs(hDeg - band.centerDeg);
    if (dist > 180) dist = 360 - dist;
    if (dist < band.halfWidth) {
      const w = 0.5 * (1 + Math.cos((Math.PI * dist) / band.halfWidth));
      const adj = hsl[band.key];
      dHue += adj.hue * w;
      dSat += (adj.sat / 100) * w;
      dLum += (adj.lum / 100) * 0.35 * w;
    }
  }
  if (Math.abs(dHue) < 1e-4 && Math.abs(dSat) < 1e-4 && Math.abs(dLum) < 1e-4) {
    return [r, g, b];
  }
  return hslToRgb(hDeg + dHue, clamp01(s * (1 + dSat)), clamp01(l + dLum * Math.min(1, s * 2.5)));
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

/**
 * Exact D65 sRGB -> CIE L*a*b* conversion for Reinhard color transfer ("Match this look").
 */
export function srgbToLab(r: number, g: number, b: number): [number, number, number] {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / 0.95047;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = (0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labToSrgb(L: number, a: number, bLab: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - bLab / 200;

  const inv = (t: number) => (t > 0.206897 ? t * t * t : (t - 16 / 116) / 7.787);
  const x = 0.95047 * inv(fx);
  const y = inv(fy);
  const z = 1.08883 * inv(fz);

  const rl = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
  const gl = -0.969266 * x + 1.8760108 * y + 0.041556 * z;
  const bl = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z;

  return [clamp01(linearToSrgb(rl)), clamp01(linearToSrgb(gl)), clamp01(linearToSrgb(bl))];
}

/**
 * Computes mean and standard deviation in CIE L*a*b* space (subsampled cleanly for large images).
 */
export function computeLabMoments(rgba: Uint8ClampedArray): LabMoments {
  const pixelCount = Math.floor(rgba.length / 4);
  const stride = Math.max(1, Math.floor(pixelCount / 32000));

  let count = 0;
  let sumL = 0;
  let sumA = 0;
  let sumB = 0;
  let sumL2 = 0;
  let sumA2 = 0;
  let sumB2 = 0;

  for (let p = 0; p < pixelCount; p += stride) {
    const idx = p * 4;
    if (rgba[idx + 3] < 16) continue;
    const [L, a, b] = srgbToLab(rgba[idx] / 255, rgba[idx + 1] / 255, rgba[idx + 2] / 255);
    sumL += L;
    sumA += a;
    sumB += b;
    sumL2 += L * L;
    sumA2 += a * a;
    sumB2 += b * b;
    count++;
  }

  if (count === 0) {
    return { meanL: 50, meanA: 0, meanB: 0, stdL: 20, stdA: 12, stdB: 12 };
  }

  const meanL = sumL / count;
  const meanA = sumA / count;
  const meanB = sumB / count;
  const stdL = Math.max(2, Math.sqrt(Math.max(0, sumL2 / count - meanL * meanL)));
  const stdA = Math.max(2, Math.sqrt(Math.max(0, sumA2 / count - meanA * meanA)));
  const stdB = Math.max(2, Math.sqrt(Math.max(0, sumB2 / count - meanB * meanB)));

  return { meanL, meanA, meanB, stdL, stdA, stdB };
}

export function applyReinhardLabSingle(
  r: number,
  g: number,
  b: number,
  transfer: ReinhardLabTransfer
): [number, number, number] {
  if (transfer.strength <= 0.001) return [r, g, b];
  const [L, a, bLab] = srgbToLab(r, g, b);

  // Dampen luminance scale slightly so highlights don't clip aggressively
  const lScale = Math.max(0.55, Math.min(1.65, transfer.target.stdL / transfer.source.stdL));
  const aScale = Math.max(0.45, Math.min(2.0, transfer.target.stdA / transfer.source.stdA));
  const bScale = Math.max(0.45, Math.min(2.0, transfer.target.stdB / transfer.source.stdB));

  const newL = (L - transfer.source.meanL) * lScale + transfer.target.meanL;
  const newA = (a - transfer.source.meanA) * aScale + transfer.target.meanA;
  const newB = (bLab - transfer.source.meanB) * bScale + transfer.target.meanB;

  const [tr, tg, tb] = labToSrgb(newL, newA, newB);
  const k = transfer.strength;
  return [
    clamp01(r * (1 - k) + tr * k),
    clamp01(g * (1 - k) + tg * k),
    clamp01(b * (1 - k) + tb * k),
  ];
}

export interface CompiledCurveSet {
  rgb: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
}

export function compileCurves(settings: FilmGradeSettings): CompiledCurveSet {
  return {
    rgb: buildCurveLut256(settings.curves.rgb),
    r: buildCurveLut256(settings.curves.r),
    g: buildCurveLut256(settings.curves.g),
    b: buildCurveLut256(settings.curves.b),
  };
}

/**
 * Evaluates all per-pixel color transforms (for CPU grading fallback and `.cube` baking).
 */
export function evaluateSinglePixelColorTransform(
  inR: number,
  inG: number,
  inB: number,
  settings: FilmGradeSettings,
  activeLut: ParsedCubeLut | null,
  labTransfer: ReinhardLabTransfer | null,
  precompiledCurves?: CompiledCurveSet
): [number, number, number] {
  let r = inR;
  let g = inG;
  let b = inB;

  // 1. Reinhard Lab match (reference image color transfer)
  if (labTransfer && labTransfer.strength > 0) {
    [r, g, b] = applyReinhardLabSingle(r, g, b, labTransfer);
  }

  // 2. Exposure & White Balance
  const expMul = Math.pow(2, settings.exposure);
  const temp = (settings.temperature / 100) * 0.22;
  const tint = (settings.tint / 100) * 0.16;
  r = clamp01(r * expMul * (1 + temp + tint * 0.35));
  g = clamp01(g * expMul * (1 - tint * 0.7));
  b = clamp01(b * expMul * (1 - temp + tint * 0.35));

  // 3. Contrast pivot around 0.5
  if (settings.contrast !== 0) {
    const cFactor = Math.tan(((settings.contrast / 100) * 0.42 + 0.5) * (Math.PI / 2)) || 1;
    const adj = Math.max(0.25, Math.min(3.5, settings.contrast >= 0 ? 1 + (settings.contrast / 100) * 1.35 : 1 + (settings.contrast / 100) * 0.65));
    void cFactor;
    r = clamp01((r - 0.5) * adj + 0.5);
    g = clamp01((g - 0.5) * adj + 0.5);
    b = clamp01((b - 0.5) * adj + 0.5);
  }

  // 4. Saturation & Vibrance
  if (settings.saturation !== 0 || settings.vibrance !== 0) {
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    const vibBoost = (settings.vibrance / 100) * (1 - chroma) * 0.85;
    const satScale = Math.max(0, 1 + settings.saturation / 100 + vibBoost);
    r = clamp01(luma + (r - luma) * satScale);
    g = clamp01(luma + (g - luma) * satScale);
    b = clamp01(luma + (b - luma) * satScale);
  }

  // 5. Tone Curves (per-channel then master RGB)
  const curves = precompiledCurves ?? compileCurves(settings);
  r = sampleCurve256(curves.rgb, sampleCurve256(curves.r, r));
  g = sampleCurve256(curves.rgb, sampleCurve256(curves.g, g));
  b = sampleCurve256(curves.rgb, sampleCurve256(curves.b, b));

  // 6. HSL 6-band mixer
  [r, g, b] = applyHslMixer(r, g, b, settings.hsl);

  // 7. Split Toning
  const st = settings.splitToning;
  if (st.shadowSat > 0 || st.highlightSat > 0) {
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const pivot = clamp01(0.5 + (st.balance / 100) * 0.35);
    const shWeight = Math.max(0, (pivot - luma) / Math.max(0.05, pivot));
    const hiWeight = Math.max(0, (luma - pivot) / Math.max(0.05, 1 - pivot));

    if (st.shadowSat > 0 && shWeight > 0) {
      const [sr, sg, sb] = hslToRgb(st.shadowHue, 1, 0.5);
      const amt = (st.shadowSat / 100) * 0.35 * shWeight;
      r = clamp01(r * (1 - amt) + (r + (sr - 0.5) * 0.65) * amt);
      g = clamp01(g * (1 - amt) + (g + (sg - 0.5) * 0.65) * amt);
      b = clamp01(b * (1 - amt) + (b + (sb - 0.5) * 0.65) * amt);
    }
    if (st.highlightSat > 0 && hiWeight > 0) {
      const [hr, hg, hb] = hslToRgb(st.highlightHue, 1, 0.5);
      const amt = (st.highlightSat / 100) * 0.35 * hiWeight;
      r = clamp01(r * (1 - amt) + (r + (hr - 0.5) * 0.65) * amt);
      g = clamp01(g * (1 - amt) + (g + (hg - 0.5) * 0.65) * amt);
      b = clamp01(b * (1 - amt) + (b + (hb - 0.5) * 0.65) * amt);
    }
  }

  // 8. 3D/1D LUT blend
  if (activeLut && settings.lutIntensity > 0) {
    const [lr, lg, lb] = sampleLutTrilinear(activeLut, r, g, b);
    const alpha = clamp01(settings.lutIntensity / 100);
    r = r * (1 - alpha) + lr * alpha;
    g = g * (1 - alpha) + lg * alpha;
    b = b * (1 - alpha) + lb * alpha;
  }

  return [clamp01(r), clamp01(g), clamp01(b)];
}

/**
 * Deterministic CPU grading pass (used as Canvas 2D fallback, tile worker, and unit test verification).
 */
export function gradeImageDataCpu(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  settings: FilmGradeSettings,
  activeLut: ParsedCubeLut | null,
  labTransfer: ReinhardLabTransfer | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(srcRgba.length);
  const curves = compileCurves(settings);
  const hasGrain = settings.filmGrain > 0;
  const hasVignette = settings.vignette > 0;
  const hasHalation = settings.halation > 0;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const invRad = 1 / Math.max(1, Math.hypot(halfW, halfH));
  const grainAmp = (settings.filmGrain / 100) * 0.13;
  const gScale = Math.max(1, Math.round(settings.grainSize));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let [r, g, b] = evaluateSinglePixelColorTransform(
        srcRgba[idx] / 255,
        srcRgba[idx + 1] / 255,
        srcRgba[idx + 2] / 255,
        settings,
        activeLut,
        labTransfer,
        curves
      );

      // Halation / Highlight red-orange film bloom approximation
      if (hasHalation) {
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (luma > 0.72) {
          const bloom = ((luma - 0.72) / 0.28) * (settings.halation / 100) * 0.38;
          r = clamp01(r + bloom * 1.15);
          g = clamp01(g + bloom * 0.45);
          b = clamp01(b + bloom * 0.15);
        }
      }

      // Vignette
      if (hasVignette) {
        const d = Math.hypot(x - halfW, y - halfH) * invRad;
        const falloff = Math.max(0.18, 1 - Math.pow(d, 2.15) * (settings.vignette / 100) * 0.85);
        r *= falloff;
        g *= falloff;
        b *= falloff;
      }

      // Luminance-weighted film grain
      if (hasGrain) {
        const gx = Math.floor(x / gScale);
        const gy = Math.floor(y / gScale);
        const hash = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
        const noise = (hash - Math.floor(hash)) * 2 - 1;
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const lumaWeight = 1 - Math.abs(luma - 0.5) * 1.3;
        const delta = noise * grainAmp * Math.max(0.25, lumaWeight);
        r = clamp01(r + delta);
        g = clamp01(g + delta);
        b = clamp01(b + delta);
      }

      out[idx] = Math.round(r * 255);
      out[idx + 1] = Math.round(g * 255);
      out[idx + 2] = Math.round(b * 255);
      out[idx + 3] = srcRgba[idx + 3];
    }
  }
  return out;
}

/**
 * Computes RGB + Luma histograms and a 96-column x 64-row RGB waveform scope.
 */
export function computeImageScopes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): ScopeHistograms {
  const rHist = new Uint32Array(256);
  const gHist = new Uint32Array(256);
  const bHist = new Uint32Array(256);
  const lumaHist = new Uint32Array(256);

  const wfCols = 96;
  const wfRows = 64;
  const waveformR = new Uint16Array(wfCols * wfRows);
  const waveformG = new Uint16Array(wfCols * wfRows);
  const waveformB = new Uint16Array(wfCols * wfRows);

  const xStep = Math.max(1, Math.floor(width / 240));
  const yStep = Math.max(1, Math.floor(height / 160));

  for (let y = 0; y < height; y += yStep) {
    for (let x = 0; x < width; x += xStep) {
      const idx = (y * width + x) * 4;
      if (rgba[idx + 3] < 16) continue;
      const rv = rgba[idx];
      const gv = rgba[idx + 1];
      const bv = rgba[idx + 2];
      const lv = Math.min(255, Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv));

      rHist[rv]++;
      gHist[gv]++;
      bHist[bv]++;
      lumaHist[lv]++;

      const col = Math.min(wfCols - 1, Math.floor((x / width) * wfCols));
      const rowR = Math.min(wfRows - 1, Math.floor((1 - rv / 255) * (wfRows - 1)));
      const rowG = Math.min(wfRows - 1, Math.floor((1 - gv / 255) * (wfRows - 1)));
      const rowB = Math.min(wfRows - 1, Math.floor((1 - bv / 255) * (wfRows - 1)));

      waveformR[rowR * wfCols + col]++;
      waveformG[rowG * wfCols + col]++;
      waveformB[rowB * wfCols + col]++;
    }
  }

  let maxBinCount = 1;
  for (let i = 2; i < 254; i++) {
    maxBinCount = Math.max(maxBinCount, rHist[i], gHist[i], bHist[i], lumaHist[i]);
  }

  return {
    r: rHist,
    g: gHist,
    b: bHist,
    luma: lumaHist,
    waveformCols: wfCols,
    waveformRows: wfRows,
    waveformR,
    waveformG,
    waveformB,
    maxBinCount,
  };
}

/**
 * Serializes FilmGradeSettings cleanly to a compact URL-safe base64 hash string (`lut=...`).
 */
export function encodeGradeToHash(settings: FilmGradeSettings): string {
  const json = JSON.stringify(settings);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeGradeFromHash(hashStr: string): FilmGradeSettings | null {
  try {
    const cleaned = hashStr.replace(/^#/, '');
    const param = cleaned.startsWith('lut=') ? cleaned.slice(4) : cleaned;
    if (!param) return null;
    const b64 = param.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<FilmGradeSettings>;
    if (!parsed || typeof parsed !== 'object') return null;
    const defaults = createDefaultGradeSettings();
    return {
      ...defaults,
      ...parsed,
      curves: {
        ...defaults.curves,
        ...(parsed.curves ?? {}),
      },
      hsl: {
        ...defaults.hsl,
        ...(parsed.hsl ?? {}),
      },
      splitToning: {
        ...defaults.splitToning,
        ...(parsed.splitToning ?? {}),
      },
    };
  } catch {
    return null;
  }
}

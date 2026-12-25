/**
 * Pure client-side Escher-Droste conformal spiral engine.
 * Supports:
 *  - Seamless complex-logarithm Droste spiral mapping (de Smit & Lenstra)
 *  - Positive / negative / zero strand counts
 *  - Per-level twist rotation & global image rotation
 *  - Logarithmic infinite zoom
 *  - Interactive draggable vortex center (centerX%, centerY%)
 *  - Blend mode: 'above' (spiral replaces/overlays) or 'behind' (spiral behind PNG alpha)
 *  - Supersampled bilinear anti-aliasing (1x, 2x, 4x)
 *  - 4 curated one-click presets
 */

export type DrosteBlendMode = 'above' | 'behind';
export type DrosteAntiAliasing = 1 | 2 | 4;
export type DrostePresetId =
  | 'classic-escher'
  | 'water-vortex'
  | 'deep-tunnel'
  | 'double-helix';

export interface DrosteSpiralConfig {
  enabled: boolean;
  /** Nested copy scale relative to outer copy, percentage (10..85). */
  innerScalePct: number;
  /** Vortex center X coordinate, percentage of canvas width (0..100). */
  centerX: number;
  /** Vortex center Y coordinate, percentage of canvas height (0..100). */
  centerY: number;
  /** Rotation per recursive level in degrees (-180..180). */
  twistDeg: number;
  /** Number of spiral strands/arms (-6..6, integer; 0 = concentric rings). */
  strands: number;
  /** Infinite logarithmic zoom offset in percentage (-200..200). */
  zoomPct: number;
  /** Whole-image rotation around the vortex center in degrees (-180..180). */
  globalRotationDeg: number;
  /** Layering mode: 'above' or 'behind' (shows inside transparent PNG areas). */
  blendMode: DrosteBlendMode;
  /** Supersampling anti-aliasing level (1x, 2x, 4x). */
  antiAliasing: DrosteAntiAliasing;
  /** Optional currently active preset identifier. */
  presetId?: DrostePresetId | null;
}

export const DEFAULT_DROSTE_CONFIG: DrosteSpiralConfig = {
  enabled: false,
  innerScalePct: 38,
  centerX: 50,
  centerY: 50,
  twistDeg: 0,
  strands: 1,
  zoomPct: 0,
  globalRotationDeg: 0,
  blendMode: 'above',
  antiAliasing: 2,
  presetId: 'classic-escher',
};

export interface DrostePreset {
  id: DrostePresetId;
  config: Omit<DrosteSpiralConfig, 'enabled' | 'presetId'>;
}

export const DROSTE_PRESETS: DrostePreset[] = [
  {
    id: 'classic-escher',
    config: {
      innerScalePct: 38,
      centerX: 50,
      centerY: 50,
      twistDeg: 0,
      strands: 1,
      zoomPct: 0,
      globalRotationDeg: 0,
      blendMode: 'above',
      antiAliasing: 2,
    },
  },
  {
    id: 'water-vortex',
    config: {
      innerScalePct: 45,
      centerX: 50,
      centerY: 50,
      twistDeg: 35,
      strands: 1,
      zoomPct: 12,
      globalRotationDeg: -15,
      blendMode: 'above',
      antiAliasing: 2,
    },
  },
  {
    id: 'deep-tunnel',
    config: {
      innerScalePct: 62,
      centerX: 50,
      centerY: 50,
      twistDeg: 10,
      strands: 0,
      zoomPct: 0,
      globalRotationDeg: 0,
      blendMode: 'above',
      antiAliasing: 2,
    },
  },
  {
    id: 'double-helix',
    config: {
      innerScalePct: 42,
      centerX: 50,
      centerY: 50,
      twistDeg: -20,
      strands: 2,
      zoomPct: 0,
      globalRotationDeg: 10,
      blendMode: 'above',
      antiAliasing: 2,
    },
  },
];

export function clampDrosteConfig(config: DrosteSpiralConfig): DrosteSpiralConfig {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const aa: DrosteAntiAliasing =
    config.antiAliasing === 4 ? 4 : config.antiAliasing === 2 ? 2 : 1;
  return {
    enabled: Boolean(config.enabled),
    innerScalePct: clamp(Math.round(config.innerScalePct), 10, 85),
    centerX: clamp(Math.round(config.centerX * 10) / 10, 0, 100),
    centerY: clamp(Math.round(config.centerY * 10) / 10, 0, 100),
    twistDeg: clamp(Math.round(config.twistDeg), -180, 180),
    strands: clamp(Math.round(config.strands), -6, 6),
    zoomPct: clamp(Math.round(config.zoomPct), -200, 200),
    globalRotationDeg: clamp(Math.round(config.globalRotationDeg), -180, 180),
    blendMode: config.blendMode === 'behind' ? 'behind' : 'above',
    antiAliasing: aa,
    presetId: config.presetId ?? null,
  };
}

export function applyDrostePreset(
  presetId: DrostePresetId,
  keepCenter = false,
  current?: DrosteSpiralConfig
): DrosteSpiralConfig {
  const found = DROSTE_PRESETS.find((p) => p.id === presetId) ?? DROSTE_PRESETS[0];
  return clampDrosteConfig({
    enabled: true,
    ...found.config,
    centerX: keepCenter && current ? current.centerX : found.config.centerX,
    centerY: keepCenter && current ? current.centerY : found.config.centerY,
    blendMode: keepCenter && current ? current.blendMode : found.config.blendMode,
    antiAliasing: current ? current.antiAliasing : found.config.antiAliasing,
    presetId: found.id,
  });
}

export interface DrosteComplexFactor {
  re: number;
  im: number;
  logPeriod: number;
  scaleRatio: number;
  twistRad: number;
}

/**
 * Pure helper computing the conformal de Smit–Lenstra complex multiplier
 * f = (1 + p * alpha / 2pi) - i * (p * L / 2pi) so that moving 2pi in angle
 * seamlessly wraps to the next recursive lattice period.
 */
export function computeDrosteComplexFactor(
  innerScalePct: number,
  strands: number,
  twistDeg: number
): DrosteComplexFactor {
  const scaleRatio = Math.max(0.1, Math.min(0.85, innerScalePct / 100));
  const logPeriod = -Math.log(scaleRatio); // > 0
  const twistRad = (twistDeg * Math.PI) / 180;
  const p = Math.max(-6, Math.min(6, Math.round(strands)));
  const twoPi = Math.PI * 2;
  let re = 1 + (p * twistRad) / twoPi;
  const im = -(p * logPeriod) / twoPi;
  // Guard degenerate zero complex multiplier (e.g., p=-2, twist=180deg)
  if (re * re + im * im < 1e-4) {
    re = re >= 0 ? 0.02 : -0.02;
  }
  return { re, im, logPeriod, scaleRatio, twistRad };
}

/**
 * Pure helper returning normalized source coordinate (u in [-1,1], v in [-1,1])
 * for an output coordinate relative to center (dx, dy) in half-dimension units.
 * Exposed for Node unit testing and pixel rendering parity.
 */
export function mapDrostePoint(
  dx: number,
  dy: number,
  factor: DrosteComplexFactor,
  globalRotRad: number,
  zoomPct: number
): { rx: number; ry: number; logR: number; angle: number } {
  // Inverse global rotation so positive angle rotates output clockwise
  const cosG = Math.cos(-globalRotRad);
  const sinG = Math.sin(-globalRotRad);
  const gx = dx * cosG - dy * sinG;
  const gy = dx * sinG + dy * cosG;

  const r2 = gx * gx + gy * gy;
  const r = Math.sqrt(Math.max(r2, 1e-10));
  const theta = Math.atan2(gy, gx);

  // Logarithmic zoom shifts radially across full infinite cycles
  const zoomShift = (zoomPct / 100) * factor.logPeriod;
  const uOut = Math.log(r) - zoomShift;
  const vOut = theta;

  // Complex multiply w_src = f * w_out
  const uSrc = factor.re * uOut - factor.im * vOut;
  const vSrc = factor.re * vOut + factor.im * uOut;

  return {
    rx: Math.exp(uSrc) * Math.cos(vSrc),
    ry: Math.exp(uSrc) * Math.sin(vSrc),
    logR: uSrc,
    angle: vSrc,
  };
}

/**
 * Detect whether an RGBA buffer has meaningful transparent pixels
 * (e.g. a PNG frame cutout), sampling on a fast stride.
 */
export function detectSourceTransparency(data: Uint8ClampedArray, width: number, height: number): boolean {
  const total = width * height;
  if (total === 0) return false;
  const step = Math.max(1, Math.floor(total / 2000));
  let transparentCount = 0;
  for (let i = 0; i < total; i += step) {
    if (data[i * 4 + 3] < 245) {
      transparentCount++;
      if (transparentCount >= 8) return true;
    }
  }
  return false;
}

/**
 * Bilinear sample from RGBA source buffer at floating pixel coords (sx, sy).
 * Returns premultiplied-ready values [r, g, b, a] in 0..255.
 */
function sampleBilinear(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sx: number,
  sy: number,
  out: Float64Array
): void {
  const cx = Math.max(0, Math.min(width - 1.0001, sx));
  const cy = Math.max(0, Math.min(height - 1.0001, sy));
  const x0 = cx | 0;
  const y0 = cy | 0;
  const x1 = x0 < width - 1 ? x0 + 1 : x0;
  const y1 = y0 < height - 1 ? y0 + 1 : y0;
  const fx = cx - x0;
  const fy = cy - y0;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const i00 = (y0 * width + x0) * 4;
  const i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4;
  const i11 = (y1 * width + x1) * 4;

  const a00 = data[i00 + 3] / 255;
  const a10 = data[i10 + 3] / 255;
  const a01 = data[i01 + 3] / 255;
  const a11 = data[i11 + 3] / 255;

  const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
  out[3] = a * 255;
  if (a < 1e-5) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    return;
  }

  // Alpha-weighted bilinear interpolation avoids dark fringes on PNG cutouts
  out[0] =
    (data[i00] * a00 * w00 +
      data[i10] * a10 * w10 +
      data[i01] * a01 * w01 +
      data[i11] * a11 * w11) /
    a;
  out[1] =
    (data[i00 + 1] * a00 * w00 +
      data[i10 + 1] * a10 * w10 +
      data[i01 + 1] * a01 * w01 +
      data[i11 + 1] * a11 * w11) /
    a;
  out[2] =
    (data[i00 + 2] * a00 * w00 +
      data[i10 + 2] * a10 * w10 +
      data[i01 + 2] * a01 * w01 +
      data[i11 + 2] * a11 * w11) /
    a;
}

/**
 * Core pixel buffer renderer (usable both in Browser and pure Node tests).
 */
export function renderDrosteBuffer(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  config: DrosteSpiralConfig,
  aaOverride?: DrosteAntiAliasing
): Uint8ClampedArray<ArrayBuffer> {
  const safe = clampDrosteConfig(config);
  const aa: DrosteAntiAliasing = aaOverride ?? safe.antiAliasing;
  const dst = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  if (width <= 0 || height <= 0) return dst;

  const factor = computeDrosteComplexFactor(safe.innerScalePct, safe.strands, safe.twistDeg);
  const globalRotRad = (safe.globalRotationDeg * Math.PI) / 180;
  const cosG = Math.cos(-globalRotRad);
  const sinG = Math.sin(-globalRotRad);

  const hasAlpha = detectSourceTransparency(srcData, width, height);
  const cxPx = (safe.centerX / 100) * width;
  const cyPx = (safe.centerY / 100) * height;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const aspectX = halfW;
  const aspectY = halfH;

  // Source frame is centered at (width/2, height/2) mapping [-1,1]x[-1,1]
  // For opaque images, inner cutout matches s so infinite copies nest inside each other.
  const logPeriod = factor.logPeriod;
  const twistRad = factor.twistRad;
  const sRatio = factor.scaleRatio;
  const zoomShift = (safe.zoomPct / 100) * logPeriod;
  const reF = factor.re;
  const imF = factor.im;

  // Supersampling grid: 1 -> 1x1, 2 -> 2x2 (4 samples), 4 -> 4x4 (16 samples)
  const samples = aa * aa;
  const invAa = 1 / aa;
  const tmpSample = new Float64Array(4);

  const maxLevels = hasAlpha ? 14 : 18;

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let syi = 0; syi < aa; syi++) {
        const subY = py + (syi + 0.5) * invAa;
        const dyRaw = (subY - cyPx) / aspectY;

        for (let sxi = 0; sxi < aa; sxi++) {
          const subX = px + (sxi + 0.5) * invAa;
          const dxRaw = (subX - cxPx) / aspectX;

          // Apply inverse global rotation
          const gx = dxRaw * cosG - dyRaw * sinG;
          const gy = dxRaw * sinG + dyRaw * cosG;

          const r = Math.sqrt(Math.max(gx * gx + gy * gy, 1e-10));
          const theta = Math.atan2(gy, gx);

          const uOut = Math.log(r) - zoomShift;
          const vOut = theta;

          const uSrc = reF * uOut - imF * vOut;
          const vSrc = reF * vOut + imF * uOut;

          // Wrap log-radius so starting coordinate lives just outside/inside [-1, 1]
          // Compute initial level k such that e^(uWrapped) is near [sRatio, 1.0]
          const k0 = Math.floor(uSrc / logPeriod);
          let uBase = uSrc - k0 * logPeriod;
          let vBase = vSrc - k0 * twistRad;

          // Shift outward so we begin comfortably covering the outer rectangle corners (~sqrt(2))
          const startShift = 1;
          uBase += startShift * logPeriod;
          vBase += startShift * twistRad;

          let pr = 0;
          let pg = 0;
          let pb = 0;
          let pa = 0; // 0..1 accumulated alpha

          if (hasAlpha) {
            // Transparent PNG mode: composite from outermost level inward so transparent
            // windows automatically reveal smaller recursive Droste copies beneath them!
            for (let lvl = 0; lvl < maxLevels; lvl++) {
              const rad = Math.exp(uBase - lvl * logPeriod);
              const ang = vBase - lvl * twistRad;
              const nx = rad * Math.cos(ang);
              const ny = rad * Math.sin(ang);

              if (nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1) {
                const sx = (nx + 1) * 0.5 * (width - 1);
                const sy = (ny + 1) * 0.5 * (height - 1);
                sampleBilinear(srcData, width, height, sx, sy, tmpSample);
                const srcA = tmpSample[3] / 255;
                if (srcA > 0.004) {
                  const weight = srcA * (1 - pa);
                  pr += tmpSample[0] * weight;
                  pg += tmpSample[1] * weight;
                  pb += tmpSample[2] * weight;
                  pa += weight;
                  if (pa >= 0.992) break;
                }
              }
            }
          } else {
            // Opaque photo mode: find first level whose coord lies in the frame annulus
            // (inside [-1,1] and outside inner window [-s, s]) for crisp infinite recursion.
            let found = false;
            for (let lvl = 0; lvl < maxLevels; lvl++) {
              const rad = Math.exp(uBase - lvl * logPeriod);
              const ang = vBase - lvl * twistRad;
              const nx = rad * Math.cos(ang);
              const ny = rad * Math.sin(ang);
              const absX = Math.abs(nx);
              const absY = Math.abs(ny);

              if (absX <= 1 && absY <= 1 && (absX > sRatio || absY > sRatio)) {
                const sx = (nx + 1) * 0.5 * (width - 1);
                const sy = (ny + 1) * 0.5 * (height - 1);
                sampleBilinear(srcData, width, height, sx, sy, tmpSample);
                pr = tmpSample[0];
                pg = tmpSample[1];
                pb = tmpSample[2];
                pa = tmpSample[3] / 255;
                found = true;
                break;
              }
            }
            // Fallback wrap if very close to corner edge
            if (!found) {
              const rad = Math.exp(uSrc - Math.floor(uSrc / logPeriod) * logPeriod);
              const ang = vSrc - Math.floor(uSrc / logPeriod) * twistRad;
              const nx = Math.max(-1, Math.min(1, rad * Math.cos(ang)));
              const ny = Math.max(-1, Math.min(1, rad * Math.sin(ang)));
              const sx = (nx + 1) * 0.5 * (width - 1);
              const sy = (ny + 1) * 0.5 * (height - 1);
              sampleBilinear(srcData, width, height, sx, sy, tmpSample);
              pr = tmpSample[0];
              pg = tmpSample[1];
              pb = tmpSample[2];
              pa = tmpSample[3] / 255;
            }
          }

          if (pa > 0) {
            accR += pr;
            accG += pg;
            accB += pb;
            accA += pa;
          }
        }
      }

      const outIdx = (py * width + px) * 4;
      const finalA = accA / samples;
      dst[outIdx + 3] = Math.round(Math.max(0, Math.min(255, finalA * 255)));
      if (accA > 1e-5) {
        dst[outIdx] = Math.round(Math.max(0, Math.min(255, accR / accA)));
        dst[outIdx + 1] = Math.round(Math.max(0, Math.min(255, accG / accA)));
        dst[outIdx + 2] = Math.round(Math.max(0, Math.min(255, accB / accA)));
      }
    }
  }

  return dst;
}

/**
 * Browser Canvas helper: renders Droste Spiral from a source canvas/image
 * and respects 'above' vs 'behind' PNG alpha compositing.
 */
export function applyDrosteSpiralToCanvas(
  source: HTMLCanvasElement,
  config: DrosteSpiralConfig,
  aaOverride?: DrosteAntiAliasing
): HTMLCanvasElement {
  const safe = clampDrosteConfig(config);
  const w = source.width;
  const h = source.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d');
  if (!outCtx || w <= 0 || h <= 0) return source;

  const srcCtx = source.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) return source;
  const srcImg = srcCtx.getImageData(0, 0, w, h);

  const spiralPixels = renderDrosteBuffer(srcImg.data, w, h, safe, aaOverride);
  const spiralCanvas = document.createElement('canvas');
  spiralCanvas.width = w;
  spiralCanvas.height = h;
  const spCtx = spiralCanvas.getContext('2d');
  if (!spCtx) return source;
  spCtx.putImageData(new ImageData(spiralPixels, w, h), 0, 0);

  if (safe.blendMode === 'behind') {
    // Draw Droste spiral FIRST, then draw original image on top so spiral shines
    // through transparent regions of PNG images.
    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(spiralCanvas, 0, 0);
    outCtx.drawImage(source, 0, 0);
  } else {
    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(spiralCanvas, 0, 0);
  }

  return out;
}

import { createSeededRng, resolvePaletteColors } from './retroLooksAndHash.ts';
import type {
  DitherAlgorithm,
  DitherStageConfig,
  GlitchStageConfig,
  HalftoneStageConfig,
  RetroPipelineSettings,
  RisoStageConfig,
} from './retroTypes.ts';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [15, 23, 42];
}

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const BAYER_2 = [
  [0, 2],
  [3, 1],
];

const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function buildBayer8(): number[][] {
  const m = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const qy = (y >> 2) & 1;
      const qx = (x >> 2) & 1;
      m[y][x] = BAYER_4[y & 3][x & 3] * 4 + BAYER_2[qy][qx];
    }
  }
  return m;
}
const BAYER_8 = buildBayer8();

// Deterministic 32x32 tileable high-frequency blue-noise-like threshold table
function buildBlueNoiseTable(): Float32Array {
  const size = 32;
  const raw = new Float32Array(size * size);
  const rng = createSeededRng(90210);
  for (let i = 0; i < raw.length; i++) raw[i] = rng();
  // 2 passes of high-pass neighborhood rank relaxation for crisp blue-noise distribution
  const out = new Float32Array(size * size);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let low = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = (x + dx + size) % size;
            const ny = (y + dy + size) % size;
            low += raw[ny * size + nx];
            cnt++;
          }
        }
        const hp = raw[y * size + x] - (low / cnt) * 0.55;
        out[y * size + x] = hp;
      }
    }
    raw.set(out);
  }
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < out.length; i++) {
    if (out[i] < minV) minV = out[i];
    if (out[i] > maxV) maxV = out[i];
  }
  const span = Math.max(1e-5, maxV - minV);
  for (let i = 0; i < out.length; i++) {
    out[i] = (out[i] - minV) / span - 0.5;
  }
  return out;
}
const BLUE_NOISE_32 = buildBlueNoiseTable();

function findNearestPaletteColor(
  r: number,
  g: number,
  b: number,
  paletteRgb: ReadonlyArray<[number, number, number]>
): [number, number, number] {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < paletteRgb.length; i++) {
    const pr = paletteRgb[i][0];
    const pg = paletteRgb[i][1];
    const pb = paletteRgb[i][2];
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return paletteRgb[bestIdx];
}

export function applyDithering(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cfg: DitherStageConfig
): void {
  if (!cfg.enabled || width <= 0 || height <= 0) return;

  const paletteRgb = resolvePaletteColors(cfg.paletteId, cfg.customPalette).map(parseHexRgb);
  const strength = Math.max(0, Math.min(1, cfg.strength / 100));
  const contrastFactor = Math.pow((100 + cfg.contrast) / 100, 1.35);

  const work = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const o = i * 3;
    work[o] = Math.max(0, Math.min(255, (rgba[idx] - 128) * contrastFactor + 128));
    work[o + 1] = Math.max(0, Math.min(255, (rgba[idx + 1] - 128) * contrastFactor + 128));
    work[o + 2] = Math.max(0, Math.min(255, (rgba[idx + 2] - 128) * contrastFactor + 128));
  }

  const alg: DitherAlgorithm = cfg.algorithm;

  if (alg === 'bayer-2' || alg === 'bayer-4' || alg === 'bayer-8' || alg === 'blue-noise') {
    const spread = 56 * strength;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 3;
        const idx = (y * width + x) * 4;
        if (rgba[idx + 3] === 0) continue;

        let t = 0;
        if (alg === 'bayer-2') t = BAYER_2[y & 1][x & 1] / 4 - 0.375;
        else if (alg === 'bayer-4') t = BAYER_4[y & 3][x & 3] / 16 - 0.46875;
        else if (alg === 'bayer-8') t = BAYER_8[y & 7][x & 7] / 64 - 0.492;
        else t = BLUE_NOISE_32[(y & 31) * 32 + (x & 31)];

        const nr = work[o] + t * spread;
        const ng = work[o + 1] + t * spread;
        const nb = work[o + 2] + t * spread;
        const [pr, pg, pb] = findNearestPaletteColor(nr, ng, nb, paletteRgb);
        rgba[idx] = clamp255(rgba[idx] * (1 - strength) + pr * strength);
        rgba[idx + 1] = clamp255(rgba[idx + 1] * (1 - strength) + pg * strength);
        rgba[idx + 2] = clamp255(rgba[idx + 2] * (1 - strength) + pb * strength);
      }
    }
    return;
  }

  // Error diffusion (Floyd-Steinberg or Atkinson)
  const isAtkinson = alg === 'atkinson';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const idx = p * 4;
      if (rgba[idx + 3] === 0) continue;
      const o = p * 3;

      const oldR = work[o];
      const oldG = work[o + 1];
      const oldB = work[o + 2];
      const [newR, newG, newB] = findNearestPaletteColor(oldR, oldG, oldB, paletteRgb);

      rgba[idx] = clamp255(rgba[idx] * (1 - strength) + newR * strength);
      rgba[idx + 1] = clamp255(rgba[idx + 1] * (1 - strength) + newG * strength);
      rgba[idx + 2] = clamp255(rgba[idx + 2] * (1 - strength) + newB * strength);

      const er = (oldR - newR) * strength;
      const eg = (oldG - newG) * strength;
      const eb = (oldB - newB) * strength;

      const pushErr = (nx: number, ny: number, weight: number) => {
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
        const no = (ny * width + nx) * 3;
        work[no] += er * weight;
        work[no + 1] += eg * weight;
        work[no + 2] += eb * weight;
      };

      if (isAtkinson) {
        const w = 1 / 8;
        pushErr(x + 1, y, w);
        pushErr(x + 2, y, w);
        pushErr(x - 1, y + 1, w);
        pushErr(x, y + 1, w);
        pushErr(x + 1, y + 1, w);
        pushErr(x, y + 2, w);
      } else {
        pushErr(x + 1, y, 7 / 16);
        pushErr(x - 1, y + 1, 3 / 16);
        pushErr(x, y + 1, 5 / 16);
        pushErr(x + 1, y + 1, 1 / 16);
      }
    }
  }
}

export function applyGlitchVhsCrt(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cfg: GlitchStageConfig,
  seed: number,
  timeSec: number
): void {
  if (!cfg.enabled || width <= 0 || height <= 0) return;

  const animatedSeed = (seed + Math.floor(timeSec * 15) * 97) | 0;
  const rng = createSeededRng(animatedSeed);
  const src = new Uint8ClampedArray(rgba);

  // 1) Optional JPEG 8x8 block artifact simulation
  if (cfg.jpegArtifact > 0) {
    const qStep = Math.max(4, Math.round((cfg.jpegArtifact / 100) * 52));
    for (let by = 0; by < height; by += 8) {
      for (let bx = 0; bx < width; bx += 8) {
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let cnt = 0;
        for (let y = by; y < Math.min(height, by + 8); y++) {
          for (let x = bx; x < Math.min(width, bx + 8); x++) {
            const idx = (y * width + x) * 4;
            sumR += src[idx];
            sumG += src[idx + 1];
            sumB += src[idx + 2];
            cnt++;
          }
        }
        const avgR = Math.round(sumR / cnt / qStep) * qStep;
        const avgG = Math.round(sumG / cnt / qStep) * qStep;
        const avgB = Math.round(sumB / cnt / qStep) * qStep;
        const mix = (cfg.jpegArtifact / 100) * 0.72;
        for (let y = by; y < Math.min(height, by + 8); y++) {
          for (let x = bx; x < Math.min(width, bx + 8); x++) {
            const idx = (y * width + x) * 4;
            src[idx] = clamp255(src[idx] * (1 - mix) + avgR * mix);
            src[idx + 1] = clamp255(src[idx + 1] * (1 - mix) + avgG * mix);
            src[idx + 2] = clamp255(src[idx + 2] * (1 - mix) + avgB * mix);
          }
        }
      }
    }
  }

  // Build per-scanline horizontal offsets (scanline displacement + datamosh blocks + VHS tear band)
  const rowOffsets = new Float32Array(height);
  if (cfg.scanlineDisplacement > 0) {
    const numGlitches = Math.max(2, Math.round((cfg.scanlineDisplacement / 40) * 28));
    for (let g = 0; g < numGlitches; g++) {
      const y0 = Math.floor(rng() * height);
      const bandH = Math.max(1, Math.floor(rng() * 6));
      const shift = (rng() - 0.5) * 2 * cfg.scanlineDisplacement * 1.4;
      for (let y = y0; y < Math.min(height, y0 + bandH); y++) {
        rowOffsets[y] += shift;
      }
    }
  }

  if (cfg.blockShift > 0) {
    const blockCount = Math.max(2, Math.round((cfg.blockShift / 40) * 14));
    for (let b = 0; b < blockCount; b++) {
      const y0 = Math.floor(rng() * height);
      const bh = Math.max(8, Math.floor(rng() * (height * 0.1)));
      const shift = (rng() - 0.5) * 2 * cfg.blockShift * 2.2;
      for (let y = y0; y < Math.min(height, y0 + bh); y++) {
        rowOffsets[y] += shift;
      }
    }
  }

  const vhsBandY = Math.floor(((timeSec * 0.35 + rng() * 0.15) % 1) * height);
  const vhsBandH = Math.max(8, Math.round(height * 0.08));
  const vhsStrength = cfg.vhsTracking / 100;
  const crtK = (cfg.crtCurvature / 100) * 0.28;
  const rgbShift = cfg.rgbShiftPx;
  const grainAmp = (cfg.grain / 100) * 42 + vhsStrength * 24;
  const bloomMix = (cfg.bloom / 100) * 0.36;

  for (let y = 0; y < height; y++) {
    const ny = (y / height) * 2 - 1;
    const isVhsBand = vhsStrength > 0 && Math.abs(y - vhsBandY) < vhsBandH;
    const vhsJitter = vhsStrength > 0 ? Math.sin(y * 0.35 + timeSec * 12) * 4 * vhsStrength : 0;
    const bandShift = isVhsBand ? (rng() - 0.5) * 32 * vhsStrength : 0;
    const baseRowShift = rowOffsets[y] + vhsJitter + bandShift;
    const scanlineMul =
      crtK > 0.01 ? 1 - Math.min(0.28, crtK * 0.7) * ((y & 1) === 0 ? 1 : 0) : 1;

    for (let x = 0; x < width; x++) {
      let sx = x + baseRowShift;
      let sy = y;

      // Barrel CRT screen curvature
      if (crtK > 0.005) {
        const nx = (x / width) * 2 - 1;
        const r2 = nx * nx + ny * ny;
        const factor = 1 + crtK * r2;
        const wx = nx * factor;
        const wy = ny * factor;
        const outIdx = (y * width + x) * 4;
        if (Math.abs(wx) > 1 || Math.abs(wy) > 1) {
          rgba[outIdx] = 6;
          rgba[outIdx + 1] = 8;
          rgba[outIdx + 2] = 14;
          rgba[outIdx + 3] = 255;
          continue;
        }
        sx = ((wx + 1) * 0.5) * (width - 1) + baseRowShift;
        sy = ((wy + 1) * 0.5) * (height - 1);
      }

      const clampX = (vx: number) => Math.max(0, Math.min(width - 1, Math.round(vx)));
      const cy = Math.max(0, Math.min(height - 1, Math.round(sy)));

      const xr = clampX(sx + rgbShift);
      const xg = clampX(sx);
      const xb = clampX(sx - rgbShift);

      let r = src[(cy * width + xr) * 4];
      let g = src[(cy * width + xg) * 4 + 1];
      let b = src[(cy * width + xb) * 4 + 2];
      const a = src[(cy * width + xg) * 4 + 3];

      // Bloom highlight lift
      if (bloomMix > 0) {
        const l = luminance(r, g, b);
        if (l > 160) {
          const boost = ((l - 160) / 95) * 90 * bloomMix;
          r += boost;
          g += boost;
          b += boost;
        }
      }

      // VHS tracking white static streaks inside tear band
      if (isVhsBand && rng() < 0.22 * vhsStrength) {
        const snow = 190 + rng() * 65;
        r = snow;
        g = snow;
        b = snow;
      }

      // Seeded grain
      if (grainAmp > 0) {
        const n = (rng() - 0.5) * grainAmp;
        r += n;
        g += n;
        b += n;
      }

      const outIdx = (y * width + x) * 4;
      rgba[outIdx] = clamp255(r * scanlineMul);
      rgba[outIdx + 1] = clamp255(g * scanlineMul);
      rgba[outIdx + 2] = clamp255(b * scanlineMul);
      rgba[outIdx + 3] = a;
    }
  }
}

export function applyRisograph(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cfg: RisoStageConfig,
  seed: number
): void {
  if (!cfg.enabled || width <= 0 || height <= 0) return;

  const [r1, g1, b1] = parseHexRgb(cfg.ink1Hex);
  const [r2, g2, b2] = parseHexRgb(cfg.ink2Hex);
  const [pr, pg, pb] = parseHexRgb(cfg.paperHex);
  const src = new Uint8ClampedArray(rgba);
  const rng = createSeededRng(seed ^ 0x55aa);
  const shift = Math.round(cfg.misregistrationPx);
  const grainScale = (cfg.risoGrain / 100) * 0.28;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (src[idx + 3] === 0) continue;

      const x1 = Math.max(0, Math.min(width - 1, x - shift));
      const y1 = Math.max(0, Math.min(height - 1, y - Math.round(shift * 0.5)));
      const x2 = Math.max(0, Math.min(width - 1, x + shift));
      const y2 = Math.max(0, Math.min(height - 1, y + Math.round(shift * 0.5)));

      const i1 = (y1 * width + x1) * 4;
      const i2 = (y2 * width + x2) * 4;

      const noise = grainScale > 0 ? (rng() - 0.5) * grainScale : 0;
      const lum1 = luminance(src[i1], src[i1 + 1], src[i1 + 2]) / 255;
      const lum2 = luminance(src[i2], src[i2 + 1], src[i2 + 2]) / 255;

      // Plate 1 carries warm/dark shadows; Plate 2 carries mid-tone cool ink
      const ink1Cov = Math.max(0, Math.min(1, (1 - lum1) * 1.15 - 0.25 + noise));
      const ink2Cov = Math.max(0, Math.min(1, (0.85 - lum2) * 0.95 + noise));

      // Subtractive overprint on off-white paper
      const mr1 = pr * (1 - ink1Cov) + r1 * ink1Cov;
      const mg1 = pg * (1 - ink1Cov) + g1 * ink1Cov;
      const mb1 = pb * (1 - ink1Cov) + b1 * ink1Cov;

      const outR = (mr1 * (1 - ink2Cov * 0.72) + (mr1 * (r2 / 255)) * (ink2Cov * 0.72));
      const outG = (mg1 * (1 - ink2Cov * 0.72) + (mg1 * (g2 / 255)) * (ink2Cov * 0.72));
      const outB = (mb1 * (1 - ink2Cov * 0.72) + (mb1 * (b2 / 255)) * (ink2Cov * 0.72));

      rgba[idx] = clamp255(outR);
      rgba[idx + 1] = clamp255(outG);
      rgba[idx + 2] = clamp255(outB);
    }
  }
}

function rotatedGridDist(x: number, y: number, freq: number, angleDeg: number): {
  dx: number;
  dy: number;
  cellCenterX: number;
  cellCenterY: number;
} {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = x * cos + y * sin;
  const ry = -x * sin + y * cos;
  const gx = (Math.floor(rx / freq) + 0.5) * freq;
  const gy = (Math.floor(ry / freq) + 0.5) * freq;
  const cx = gx * cos - gy * sin;
  const cy = gx * sin + gy * cos;
  return {
    dx: rx - gx,
    dy: ry - gy,
    cellCenterX: cx,
    cellCenterY: cy,
  };
}

export function applyHalftoneRaster(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cfg: HalftoneStageConfig
): void {
  if (!cfg.enabled || width <= 0 || height <= 0) return;

  const src = new Uint8ClampedArray(rgba);
  const freq = Math.max(4, Math.min(28, cfg.frequency));
  const [inkR, inkG, inkB] = parseHexRgb(cfg.inkColor);
  const [papR, papG, papB] = parseHexRgb(cfg.paperColor);

  const sampleRgba = (cx: number, cy: number): [number, number, number, number] => {
    const sx = Math.max(0, Math.min(width - 1, Math.round(cx)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(cy)));
    const i = (sy * width + sx) * 4;
    return [src[i], src[i + 1], src[i + 2], src[i + 3]];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (src[idx + 3] === 0) continue;

      if (cfg.screenMode === 'cmyk-dots') {
        const gC = rotatedGridDist(x, y, freq, cfg.angleDeg + 15);
        const gM = rotatedGridDist(x, y, freq, cfg.angleDeg + 75);
        const gY = rotatedGridDist(x, y, freq, cfg.angleDeg);
        const gK = rotatedGridDist(x, y, freq, cfg.angleDeg + 45);

        const sC = sampleRgba(gC.cellCenterX, gC.cellCenterY);
        const sM = sampleRgba(gM.cellCenterX, gM.cellCenterY);
        const sY = sampleRgba(gY.cellCenterX, gY.cellCenterY);
        const sK = sampleRgba(gK.cellCenterX, gK.cellCenterY);

        const toCmyk = ([r, g, b]: [number, number, number, number]) => {
          const rn = r / 255;
          const gn = g / 255;
          const bn = b / 255;
          const k = 1 - Math.max(rn, gn, bn);
          const denom = Math.max(1e-4, 1 - k);
          return {
            c: (1 - rn - k) / denom,
            m: (1 - gn - k) / denom,
            y: (1 - bn - k) / denom,
            k,
          };
        };

        const hitC = Math.hypot(gC.dx, gC.dy) <= Math.sqrt(toCmyk(sC).c) * (freq * 0.56 * cfg.dotGain);
        const hitM = Math.hypot(gM.dx, gM.dy) <= Math.sqrt(toCmyk(sM).m) * (freq * 0.56 * cfg.dotGain);
        const hitY = Math.hypot(gY.dx, gY.dy) <= Math.sqrt(toCmyk(sY).y) * (freq * 0.56 * cfg.dotGain);
        const hitK = Math.hypot(gK.dx, gK.dy) <= Math.sqrt(toCmyk(sK).k) * (freq * 0.56 * cfg.dotGain);

        let r = papR;
        let g = papG;
        let b = papB;
        if (hitC) r *= 0.12;
        if (hitM) g *= 0.14;
        if (hitY) b *= 0.12;
        if (hitK) {
          r *= 0.18;
          g *= 0.18;
          b *= 0.18;
        }
        rgba[idx] = clamp255(r);
        rgba[idx + 1] = clamp255(g);
        rgba[idx + 2] = clamp255(b);
        rgba[idx + 3] = cfg.transparentPaper ? (hitC || hitM || hitY || hitK ? 255 : 0) : src[idx + 3];
        continue;
      }

      const g = rotatedGridDist(x, y, freq, cfg.angleDeg);
      const [sr, sg, sb, sa] = sampleRgba(g.cellCenterX, g.cellCenterY);
      const darkness = Math.max(0, Math.min(1, 1 - luminance(sr, sg, sb) / 255));
      const radius = darkness * (freq * 0.55 * cfg.dotGain);

      let inside = false;
      if (cfg.screenMode === 'line-screen') {
        inside = Math.abs(g.dy) <= radius;
      } else if (cfg.screenMode === 'diamond-dots') {
        inside = Math.abs(g.dx) + Math.abs(g.dy) <= radius * 1.35;
      } else {
        inside = Math.hypot(g.dx, g.dy) <= radius;
      }

      if (inside) {
        rgba[idx] = inkR;
        rgba[idx + 1] = inkG;
        rgba[idx + 2] = inkB;
        rgba[idx + 3] = sa;
      } else {
        rgba[idx] = papR;
        rgba[idx + 1] = papG;
        rgba[idx + 2] = papB;
        rgba[idx + 3] = cfg.transparentPaper ? 0 : sa;
      }
    }
  }
}

/**
 * Generates clean Vector SVG Halftone dots/lines preserving viewBox="0 0 width height".
 */
export function generateHalftoneSvg(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cfg: HalftoneStageConfig
): string {
  const freq = Math.max(5, Math.min(28, cfg.frequency));
  const bgRect = cfg.transparentPaper
    ? ''
    : `<rect width="${width}" height="${height}" fill="${cfg.paperColor}"/>`;

  const rad = (cfg.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const diag = Math.ceil(Math.hypot(width, height));

  const elements: string[] = [];

  if (cfg.screenMode === 'cmyk-dots') {
    const plates: Array<{ angle: number; fill: string; channel: 'c' | 'm' | 'y' | 'k' }> = [
      { angle: cfg.angleDeg + 15, fill: '#00FFFF', channel: 'c' },
      { angle: cfg.angleDeg + 75, fill: '#FF00FF', channel: 'm' },
      { angle: cfg.angleDeg, fill: '#FFFF00', channel: 'y' },
      { angle: cfg.angleDeg + 45, fill: '#0F172A', channel: 'k' },
    ];
    for (const plate of plates) {
      const pr = (plate.angle * Math.PI) / 180;
      const pc = Math.cos(pr);
      const ps = Math.sin(pr);
      const shapes: string[] = [];
      for (let gy = -diag; gy <= diag; gy += freq) {
        for (let gx = -diag; gx <= diag; gx += freq) {
          const cx = gx * pc - gy * ps;
          const cy = gx * ps + gy * pc;
          if (cx < -freq || cy < -freq || cx > width + freq || cy > height + freq) continue;
          const sx = Math.max(0, Math.min(width - 1, Math.round(cx)));
          const sy = Math.max(0, Math.min(height - 1, Math.round(cy)));
          const i = (sy * width + sx) * 4;
          const rn = rgba[i] / 255;
          const gn = rgba[i + 1] / 255;
          const bn = rgba[i + 2] / 255;
          const k = 1 - Math.max(rn, gn, bn);
          const d = Math.max(1e-4, 1 - k);
          const val =
            plate.channel === 'k'
              ? k
              : plate.channel === 'c'
              ? (1 - rn - k) / d
              : plate.channel === 'm'
              ? (1 - gn - k) / d
              : (1 - bn - k) / d;
          const radius = Math.sqrt(Math.max(0, val)) * (freq * 0.54 * cfg.dotGain);
          if (radius >= 0.45) {
            shapes.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${radius.toFixed(2)}"/>`);
          }
        }
      }
      elements.push(`<g fill="${plate.fill}" fill-opacity="0.82" style="mix-blend-mode:multiply">${shapes.join('')}</g>`);
    }
  } else {
    const shapes: string[] = [];
    for (let gy = -diag; gy <= diag; gy += freq) {
      for (let gx = -diag; gx <= diag; gx += freq) {
        const cx = gx * cos - gy * sin;
        const cy = gx * sin + gy * cos;
        if (cx < -freq || cy < -freq || cx > width + freq || cy > height + freq) continue;
        const sx = Math.max(0, Math.min(width - 1, Math.round(cx)));
        const sy = Math.max(0, Math.min(height - 1, Math.round(cy)));
        const i = (sy * width + sx) * 4;
        if (rgba[i + 3] < 20) continue;
        const darkness = Math.max(0, Math.min(1, 1 - luminance(rgba[i], rgba[i + 1], rgba[i + 2]) / 255));
        const r = darkness * (freq * 0.52 * cfg.dotGain);
        if (r < 0.45) continue;

        if (cfg.screenMode === 'line-screen') {
          const half = freq * 0.52;
          const x1 = cx - cos * half;
          const y1 = cy - sin * half;
          const x2 = cx + cos * half;
          const y2 = cy + sin * half;
          shapes.push(
            `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${cfg.inkColor}" stroke-width="${(r * 1.9).toFixed(2)}" stroke-linecap="round"/>`
          );
        } else if (cfg.screenMode === 'diamond-dots') {
          const dr = r * 1.35;
          shapes.push(
            `<polygon points="${cx.toFixed(1)},${(cy - dr).toFixed(1)} ${(cx + dr).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + dr).toFixed(1)} ${(cx - dr).toFixed(1)},${cy.toFixed(1)}"/>`
          );
        } else {
          shapes.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(2)}"/>`);
        }
      }
    }
    elements.push(
      cfg.screenMode === 'line-screen'
        ? `<g>${shapes.join('')}</g>`
        : `<g fill="${cfg.inkColor}">${shapes.join('')}</g>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${bgRect}${elements.join('')}</svg>`;
}

/**
 * Executes the complete stacked pipeline (Glitch/VHS/CRT -> Risograph -> Halftone -> Dithering)
 * plus master intensity & subject/background/brush layer mask blending.
 */
export function processRetroCpuPipeline(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  settings: RetroPipelineSettings,
  maskAlpha: Uint8ClampedArray | null,
  timeSec = 0
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(srcRgba.length));
  out.set(srcRgba);

  applyGlitchVhsCrt(out, width, height, settings.glitch, settings.seed, timeSec);
  applyRisograph(out, width, height, settings.riso, settings.seed);
  applyHalftoneRaster(out, width, height, settings.halftone);
  applyDithering(out, width, height, settings.dither);

  const masterBlend = Math.max(0, Math.min(1, settings.intensity / 100));
  if (masterBlend < 0.999 || maskAlpha) {
    const total = width * height;
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      const maskFactor = maskAlpha ? maskAlpha[i] / 255 : 1;
      const w = masterBlend * maskFactor;
      if (w >= 0.999) continue;
      if (w <= 0.001) {
        out[idx] = srcRgba[idx];
        out[idx + 1] = srcRgba[idx + 1];
        out[idx + 2] = srcRgba[idx + 2];
        out[idx + 3] = srcRgba[idx + 3];
        continue;
      }
      const inv = 1 - w;
      out[idx] = clamp255(srcRgba[idx] * inv + out[idx] * w);
      out[idx + 1] = clamp255(srcRgba[idx + 1] * inv + out[idx + 1] * w);
      out[idx + 2] = clamp255(srcRgba[idx + 2] * inv + out[idx + 2] * w);
      out[idx + 3] = clamp255(srcRgba[idx + 3] * inv + out[idx + 3] * w);
    }
  }

  return out;
}

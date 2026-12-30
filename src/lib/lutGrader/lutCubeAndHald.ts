import type {
  FilmGradeSettings,
  ParsedCubeLut,
  ProceduralLookId,
  ReinhardLabTransfer,
} from './lutTypes.ts';
import { createDefaultGradeSettings, evaluateSinglePixelColorTransform } from './lutColorEngine.ts';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Generates an identity 3D LUT of size `size` (R fastest, G middle, B slowest).
 */
export function createIdentityLut3D(size = 33): ParsedCubeLut {
  const data = new Float32Array(size * size * size * 3);
  let idx = 0;
  for (let b = 0; b < size; b++) {
    const bf = b / (size - 1);
    for (let g = 0; g < size; g++) {
      const gf = g / (size - 1);
      for (let r = 0; r < size; r++) {
        data[idx++] = r / (size - 1);
        data[idx++] = gf;
        data[idx++] = bf;
      }
    }
  }
  return {
    title: 'Identity LUT',
    dimension: 3,
    size,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
    data,
  };
}

/**
 * Parses an Adobe/Resolve .cube LUT file (supports both 1D and 3D LUTs, DOMAIN_MIN/MAX, TITLE, comments).
 */
export function parseCubeLut(rawText: string): ParsedCubeLut {
  const lines = rawText.split(/\r?\n/);
  let title = 'Custom .cube LUT';
  let dimension: 1 | 3 = 3;
  let size = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  for (const raw of lines) {
    const stripped = raw.split('#')[0].trim();
    if (!stripped) continue;

    if (stripped.startsWith('TITLE')) {
      const match = stripped.match(/^TITLE\s+"?([^"]*)"?/i);
      if (match && match[1]) title = match[1].trim();
      continue;
    }

    if (/^LUT_3D_SIZE\b/i.test(stripped)) {
      const n = Number(stripped.split(/\s+/)[1]);
      if (!Number.isFinite(n) || n < 2 || n > 128) {
        throw new Error('Invalid LUT_3D_SIZE value');
      }
      dimension = 3;
      size = Math.round(n);
      continue;
    }

    if (/^LUT_1D_SIZE\b/i.test(stripped)) {
      const n = Number(stripped.split(/\s+/)[1]);
      if (!Number.isFinite(n) || n < 2 || n > 4096) {
        throw new Error('Invalid LUT_1D_SIZE value');
      }
      dimension = 1;
      size = Math.round(n);
      continue;
    }

    if (/^DOMAIN_MIN\b/i.test(stripped)) {
      const parts = stripped.split(/\s+/).slice(1).map(Number);
      if (parts.length >= 3 && parts.every(Number.isFinite)) {
        domainMin = [parts[0], parts[1], parts[2]];
      }
      continue;
    }

    if (/^DOMAIN_MAX\b/i.test(stripped)) {
      const parts = stripped.split(/\s+/).slice(1).map(Number);
      if (parts.length >= 3 && parts.every(Number.isFinite)) {
        domainMax = [parts[0], parts[1], parts[2]];
      }
      continue;
    }

    // Ignore unknown metadata lines such as LUT_3D_INPUT_RANGE
    if (/^[A-Z_]+\b/.test(stripped)) continue;

    const parts = stripped.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]);
      const g = Number(parts[1]);
      const b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        values.push(r, g, b);
      }
    }
  }

  if (size < 2) {
    // Infer size from triplet count if header omitted
    const triplets = values.length / 3;
    const cubeRoot = Math.round(Math.cbrt(triplets));
    if (cubeRoot >= 2 && cubeRoot * cubeRoot * cubeRoot === triplets) {
      dimension = 3;
      size = cubeRoot;
    } else if (triplets >= 2) {
      dimension = 1;
      size = triplets;
    } else {
      throw new Error('Could not determine .cube LUT dimensions');
    }
  }

  const expectedTriplets = dimension === 3 ? size * size * size : size;
  if (values.length < expectedTriplets * 3) {
    throw new Error(
      `Incomplete .cube LUT: expected ${expectedTriplets} entries, found ${Math.floor(values.length / 3)}`
    );
  }

  return {
    title,
    dimension,
    size,
    domainMin,
    domainMax,
    data: new Float32Array(values.slice(0, expectedTriplets * 3)),
  };
}

/**
 * Parses a Hald CLUT RGBA image (e.g. 64x64 for level 4 -> 16^3, or 512x512 for level 8 -> 64^3 resampled to 33^3).
 * Hald CLUT pixel index i = r + g*N + b*N^2 matches standard .cube 3D ordering directly!
 */
export function parseHaldClutPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  title = 'Hald CLUT'
): ParsedCubeLut {
  if (width !== height || width < 8) {
    throw new Error('Hald CLUT image must be a square (e.g. 64×64, 216×216, or 512×512)');
  }
  const totalPixels = width * height;
  const nativeN = Math.round(Math.cbrt(totalPixels));
  if (nativeN * nativeN * nativeN !== totalPixels) {
    throw new Error('Hald CLUT pixel count must equal N³ (level² × level²)');
  }

  if (nativeN <= 33) {
    const data = new Float32Array(totalPixels * 3);
    for (let i = 0; i < totalPixels; i++) {
      data[i * 3] = rgba[i * 4] / 255;
      data[i * 3 + 1] = rgba[i * 4 + 1] / 255;
      data[i * 3 + 2] = rgba[i * 4 + 2] / 255;
    }
    return {
      title,
      dimension: 3,
      size: nativeN,
      domainMin: [0, 0, 0],
      domainMax: [1, 1, 1],
      data,
    };
  }

  // Resample high-level Hald CLUT (e.g. 64^3 from 512x512) cleanly to compact 33^3 GPU-friendly cube
  const rawLut: ParsedCubeLut = {
    title,
    dimension: 3,
    size: nativeN,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
    data: (() => {
      const d = new Float32Array(totalPixels * 3);
      for (let i = 0; i < totalPixels; i++) {
        d[i * 3] = rgba[i * 4] / 255;
        d[i * 3 + 1] = rgba[i * 4 + 1] / 255;
        d[i * 3 + 2] = rgba[i * 4 + 2] / 255;
      }
      return d;
    })(),
  };

  const targetSize = 33;
  const out = new Float32Array(targetSize * targetSize * targetSize * 3);
  let idx = 0;
  for (let b = 0; b < targetSize; b++) {
    const bf = b / (targetSize - 1);
    for (let g = 0; g < targetSize; g++) {
      const gf = g / (targetSize - 1);
      for (let r = 0; r < targetSize; r++) {
        const [or, og, ob] = sampleLutTrilinear(rawLut, r / (targetSize - 1), gf, bf);
        out[idx++] = or;
        out[idx++] = og;
        out[idx++] = ob;
      }
    }
  }
  return {
    title,
    dimension: 3,
    size: targetSize,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
    data: out,
  };
}

/**
 * Evaluates a 1D or 3D LUT with trilinear (3D) or per-channel linear (1D) interpolation.
 */
export function sampleLutTrilinear(
  lut: ParsedCubeLut,
  inR: number,
  inG: number,
  inB: number
): [number, number, number] {
  const rNorm = clamp01((inR - lut.domainMin[0]) / Math.max(1e-5, lut.domainMax[0] - lut.domainMin[0]));
  const gNorm = clamp01((inG - lut.domainMin[1]) / Math.max(1e-5, lut.domainMax[1] - lut.domainMin[1]));
  const bNorm = clamp01((inB - lut.domainMin[2]) / Math.max(1e-5, lut.domainMax[2] - lut.domainMin[2]));

  const size = lut.size;
  const maxIdx = size - 1;

  if (lut.dimension === 1) {
    const sample1D = (val: number, ch: number): number => {
      const pos = val * maxIdx;
      const i0 = Math.floor(pos);
      const i1 = Math.min(maxIdx, i0 + 1);
      const f = pos - i0;
      return lut.data[i0 * 3 + ch] * (1 - f) + lut.data[i1 * 3 + ch] * f;
    };
    return [sample1D(rNorm, 0), sample1D(gNorm, 1), sample1D(bNorm, 2)];
  }

  const rx = rNorm * maxIdx;
  const gy = gNorm * maxIdx;
  const bz = bNorm * maxIdx;

  const r0 = Math.floor(rx);
  const g0 = Math.floor(gy);
  const b0 = Math.floor(bz);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);

  const fr = rx - r0;
  const fg = gy - g0;
  const fb = bz - b0;

  const at = (ri: number, gi: number, bi: number, ch: number): number =>
    lut.data[((bi * size + gi) * size + ri) * 3 + ch];

  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c000 = at(r0, g0, b0, ch);
    const c100 = at(r1, g0, b0, ch);
    const c010 = at(r0, g1, b0, ch);
    const c110 = at(r1, g1, b0, ch);
    const c001 = at(r0, g0, b1, ch);
    const c101 = at(r1, g0, b1, ch);
    const c011 = at(r0, g1, b1, ch);
    const c111 = at(r1, g1, b1, ch);

    const c00 = c000 * (1 - fr) + c100 * fr;
    const c10 = c010 * (1 - fr) + c110 * fr;
    const c01 = c001 * (1 - fr) + c101 * fr;
    const c11 = c011 * (1 - fr) + c111 * fr;

    const c0 = c00 * (1 - fg) + c10 * fg;
    const c1 = c01 * (1 - fg) + c11 * fg;

    out[ch] = clamp01(c0 * (1 - fb) + c1 * fb);
  }
  return out;
}

/**
 * Generates built-in procedural film & cinema looks on-device (no external assets).
 */
export function buildProceduralLookLut(
  lookId: Exclude<ProceduralLookId, 'none'>,
  size = 33
): ParsedCubeLut {
  const data = new Float32Array(size * size * size * 3);
  let idx = 0;

  for (let b = 0; b < size; b++) {
    const bf = b / (size - 1);
    for (let g = 0; g < size; g++) {
      const gf = g / (size - 1);
      for (let r = 0; r < size; r++) {
        const rf = r / (size - 1);
        const luma = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
        let outR = rf;
        let outG = gf;
        let outB = bf;

        if (lookId === 'teal-orange') {
          // Push shadows cool teal, warm highlights toward skin-tone orange, gentle film S-curve
          const s = (x: number) => clamp01(x * x * (3 - 2 * x) * 0.92 + x * 0.08);
          const sr = s(rf);
          const sg = s(gf);
          const sb = s(bf);
          const shW = Math.pow(1 - luma, 1.5);
          const hiW = Math.pow(luma, 1.25);
          outR = clamp01(sr - 0.14 * shW + 0.14 * hiW);
          outG = clamp01(sg + 0.03 * shW + 0.02 * hiW);
          outB = clamp01(sb + 0.15 * shW - 0.16 * hiW);
        } else if (lookId === 'kodak-warm') {
          // Creamy warm highlights, rich reds/yellows, slightly lifted warm blacks
          const lift = 0.028;
          outR = clamp01(lift + Math.pow(rf, 0.92) * 0.97 + 0.045 * (1 - luma));
          outG = clamp01(lift * 0.8 + Math.pow(gf, 0.98) * 0.95);
          outB = clamp01(lift * 0.5 + Math.pow(bf, 1.09) * 0.86);
        } else if (lookId === 'fuji-green') {
          // Classic Fuji cool shadow cast + emerald greens + crisp skin whites
          const shW = Math.pow(1 - luma, 1.4);
          outR = clamp01(Math.pow(rf, 1.03) * 0.96 - 0.03 * shW);
          outG = clamp01(0.02 + Math.pow(gf, 0.94) * 0.98 + 0.045 * shW);
          outB = clamp01(0.025 + Math.pow(bf, 0.97) * 0.95 + 0.035 * shW);
        } else if (lookId === 'bw-film') {
          // Classic Tri-X panchromatic B&W curve with lifted matte black and high highlight rolloff
          const pan = clamp01(0.28 * rf + 0.58 * gf + 0.14 * bf);
          const curve = 0.03 + 0.95 * clamp01(pan * pan * (3 - 2 * pan));
          outR = curve;
          outG = curve * 0.995;
          outB = curve * 0.98;
        } else if (lookId === 'cinematic-night') {
          // Deep blue-cyan shadows, suppressed midtone saturation, cool silver highlights
          const desatR = luma + (rf - luma) * 0.72;
          const desatG = luma + (gf - luma) * 0.76;
          const desatB = luma + (bf - luma) * 0.88;
          const darkW = Math.pow(1 - luma, 1.3);
          outR = clamp01(Math.pow(desatR, 1.15) - 0.04 * darkW);
          outG = clamp01(Math.pow(desatG, 1.08) + 0.01 * darkW);
          outB = clamp01(Math.pow(desatB, 0.95) + 0.11 * darkW);
        } else if (lookId === 'matte') {
          // Faded black floor + soft compressed highlight roll-off + pastel tonal warmth
          outR = clamp01(0.075 + rf * 0.85 + 0.015 * luma);
          outG = clamp01(0.072 + gf * 0.84);
          outB = clamp01(0.08 + bf * 0.81);
        } else if (lookId === 'golden-hour') {
          // Radiant sunset amber highlights + warm violet-rose shadows
          const hiW = Math.pow(luma, 0.9);
          const shW = 1 - hiW;
          outR = clamp01(rf * 0.95 + 0.12 * hiW + 0.04 * shW);
          outG = clamp01(gf * 0.93 + 0.05 * hiW);
          outB = clamp01(bf * 0.82 - 0.08 * hiW + 0.05 * shW);
        }

        data[idx++] = outR;
        data[idx++] = outG;
        data[idx++] = outB;
      }
    }
  }

  return {
    title: `Procedural Look: ${lookId}`,
    dimension: 3,
    size,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
    data,
  };
}

/**
 * Serializes any 3D LUT (converting 1D to 3D if needed) into a standard `.cube` text file.
 */
export function serializeCubeLut(lut: ParsedCubeLut): string {
  const targetSize = lut.dimension === 3 ? lut.size : 33;
  const lines: string[] = [
    `TITLE "${lut.title.replace(/"/g, "'")}"`,
    `LUT_3D_SIZE ${targetSize}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
    '',
  ];

  for (let b = 0; b < targetSize; b++) {
    const bf = b / (targetSize - 1);
    for (let g = 0; g < targetSize; g++) {
      const gf = g / (targetSize - 1);
      for (let r = 0; r < targetSize; r++) {
        const rf = r / (targetSize - 1);
        const [or, og, ob] =
          lut.dimension === 3 && lut.size === targetSize
            ? [
                lut.data[((b * targetSize + g) * targetSize + r) * 3],
                lut.data[((b * targetSize + g) * targetSize + r) * 3 + 1],
                lut.data[((b * targetSize + g) * targetSize + r) * 3 + 2],
              ]
            : sampleLutTrilinear(lut, rf, gf, bf);
        lines.push(`${or.toFixed(6)} ${og.toFixed(6)} ${ob.toFixed(6)}`);
      }
    }
  }

  return lines.join('\n');
}

/**
 * Bakes the entire active color grade stack (LUT + exposure/WB + curves + HSL + split toning + Lab match)
 * into a downloadable 33^3 .cube LUT string.
 */
export function bakeGradeSettingsToCube3D(
  settings: FilmGradeSettings,
  activeLut: ParsedCubeLut | null,
  labTransfer: ReinhardLabTransfer | null,
  size = 33,
  title = 'Custom Film Look'
): string {
  const lut = createIdentityLut3D(size);
  lut.title = title;
  let idx = 0;

  for (let b = 0; b < size; b++) {
    const bf = b / (size - 1);
    for (let g = 0; g < size; g++) {
      const gf = g / (size - 1);
      for (let r = 0; r < size; r++) {
        const [or, og, ob] = evaluateSinglePixelColorTransform(
          r / (size - 1),
          gf,
          bf,
          settings,
          activeLut,
          labTransfer
        );
        lut.data[idx++] = or;
        lut.data[idx++] = og;
        lut.data[idx++] = ob;
      }
    }
  }

  return serializeCubeLut(lut);
}

/**
 * Resolves the effective LUT to feed WebGL2 / CPU: custom imported LUT or procedural look LUT.
 */
export function resolveActiveLut(
  settings: FilmGradeSettings,
  importedLut: ParsedCubeLut | null
): ParsedCubeLut | null {
  if (importedLut) return importedLut;
  if (settings.lookId !== 'none') return buildProceduralLookLut(settings.lookId, 33);
  return null;
}

export { createDefaultGradeSettings };

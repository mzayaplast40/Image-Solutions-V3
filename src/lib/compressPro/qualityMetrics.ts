import type { QualityMetrics } from './types';

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

/**
 * Compute aspect-preserving target dimensions for resize-while-compress.
 * Pass 0 for maxWidth / maxHeight to leave that dimension unconstrained.
 */
export function computeResizeFit(
  srcW: number,
  srcH: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number; scaled: boolean } {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  let ratio = 1;
  if (maxWidth > 0 && safeW > maxWidth) {
    ratio = Math.min(ratio, maxWidth / safeW);
  }
  if (maxHeight > 0 && safeH > maxHeight) {
    ratio = Math.min(ratio, maxHeight / safeH);
  }
  if (ratio >= 1) return { width: safeW, height: safeH, scaled: false };
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio)),
    scaled: true,
  };
}

/**
 * Peak Signal-to-Noise Ratio (dB) between two identically sized RGBA buffers.
 * Identical images return 99.9 dB.
 */
export function computePsnrDb(
  origRgba: Uint8ClampedArray,
  compRgba: Uint8ClampedArray,
  width: number,
  height: number
): number {
  const total = Math.max(1, width * height);
  let mseSum = 0;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const dr = origRgba[p] - compRgba[p];
    const dg = origRgba[p + 1] - compRgba[p + 1];
    const db = origRgba[p + 2] - compRgba[p + 2];
    mseSum += (dr * dr + dg * dg + db * db) / 3;
  }
  const mse = mseSum / total;
  if (mse < 1e-6) return 99.9;
  const psnr = 10 * Math.log10((255 * 255) / mse);
  return Math.round(Math.min(99.9, Math.max(0, psnr)) * 100) / 100;
}

/**
 * Windowed 8x8 luminance SSIM (0..1) with automatic downsampling on large images
 * so perceptual scoring stays responsive on the main/worker thread.
 */
export function computeSsim(
  origRgba: Uint8ClampedArray,
  compRgba: Uint8ClampedArray,
  width: number,
  height: number
): number | null {
  if (width < 8 || height < 8) return null;

  const maxSide = 512;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const sw = Math.max(8, Math.round(width * scale));
  const sh = Math.max(8, Math.round(height * scale));

  const lumA = new Float32Array(sw * sh);
  const lumB = new Float32Array(sw * sh);

  for (let y = 0; y < sh; y++) {
    const sy = Math.min(height - 1, Math.floor((y * height) / sh));
    for (let x = 0; x < sw; x++) {
      const sx = Math.min(width - 1, Math.floor((x * width) / sw));
      const p = (sy * width + sx) * 4;
      const idx = y * sw + x;
      lumA[idx] = 0.299 * origRgba[p] + 0.587 * origRgba[p + 1] + 0.114 * origRgba[p + 2];
      lumB[idx] = 0.299 * compRgba[p] + 0.587 * compRgba[p + 1] + 0.114 * compRgba[p + 2];
    }
  }

  const c1 = (0.01 * 255) ** 2;
  const c2 = (0.03 * 255) ** 2;
  const win = 8;
  let ssimSum = 0;
  let winCount = 0;

  for (let y = 0; y <= sh - win; y += win) {
    for (let x = 0; x <= sw - win; x += win) {
      let muA = 0;
      let muB = 0;
      const n = win * win;
      for (let dy = 0; dy < win; dy++) {
        const row = (y + dy) * sw + x;
        for (let dx = 0; dx < win; dx++) {
          muA += lumA[row + dx];
          muB += lumB[row + dx];
        }
      }
      muA /= n;
      muB /= n;

      let varA = 0;
      let varB = 0;
      let cov = 0;
      for (let dy = 0; dy < win; dy++) {
        const row = (y + dy) * sw + x;
        for (let dx = 0; dx < win; dx++) {
          const da = lumA[row + dx] - muA;
          const db = lumB[row + dx] - muB;
          varA += da * da;
          varB += db * db;
          cov += da * db;
        }
      }
      varA /= n - 1;
      varB /= n - 1;
      cov /= n - 1;

      const num = (2 * muA * muB + c1) * (2 * cov + c2);
      const den = (muA * muA + muB * muB + c1) * (varA + varB + c2);
      ssimSum += den > 0 ? num / den : 1;
      winCount++;
    }
  }

  if (winCount === 0) return null;
  return Math.round(Math.max(0, Math.min(1, ssimSum / winCount)) * 10000) / 10000;
}

/**
 * Computes perceptual SSIM plus PSNR fallback.
 */
export function measureQuality(
  origRgba: Uint8ClampedArray,
  compRgba: Uint8ClampedArray,
  width: number,
  height: number
): QualityMetrics {
  const psnrDb = computePsnrDb(origRgba, compRgba, width, height);
  const ssim = computeSsim(origRgba, compRgba, width, height);
  if (ssim === null) {
    // Convert PSNR to an approximate 0..1 floor only as fallback for tiny <8px images
    return {
      ssim: Math.round(Math.max(0, Math.min(1, psnrDb / 50)) * 10000) / 10000,
      psnrDb,
      metricKind: 'psnr',
    };
  }
  return { ssim, psnrDb, metricKind: 'ssim' };
}

/**
 * Fast median-split-inspired palette quantization for PNG size reduction
 * (with mild serpentine error diffusion to minimize gradient banding).
 */
export function quantizeRgbaPalette(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxColors: number
): Uint8ClampedArray<ArrayBuffer> {
  const levels = Math.max(2, Math.min(16, Math.round(Math.cbrt(Math.max(8, Math.min(256, maxColors))))));
  const step = 255 / (levels - 1);
  const out = new Uint8ClampedArray(srcRgba.length);
  out.set(srcRgba);

  const errBuf = new Float32Array(width * 3);
  const nextErr = new Float32Array(width * 3);

  for (let y = 0; y < height; y++) {
    nextErr.fill(0);
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const eIdx = x * 3;
      const r = out[p] + errBuf[eIdx];
      const g = out[p + 1] + errBuf[eIdx + 1];
      const b = out[p + 2] + errBuf[eIdx + 2];

      const qr = clampByte(Math.round(Math.round(r / step) * step));
      const qg = clampByte(Math.round(Math.round(g / step) * step));
      const qb = clampByte(Math.round(Math.round(b / step) * step));

      out[p] = qr;
      out[p + 1] = qg;
      out[p + 2] = qb;

      // Mild error diffusion (50% strength to preserve flat PNG compressibility)
      const er = (r - qr) * 0.5;
      const eg = (g - qg) * 0.5;
      const eb = (b - qb) * 0.5;
      if (x + 1 < width) {
        errBuf[eIdx + 3] += er * 0.5;
        errBuf[eIdx + 4] += eg * 0.5;
        errBuf[eIdx + 5] += eb * 0.5;
      }
      nextErr[eIdx] += er * 0.5;
      nextErr[eIdx + 1] += eg * 0.5;
      nextErr[eIdx + 2] += eb * 0.5;
    }
    errBuf.set(nextErr);
  }
  return out;
}

/**
 * Strips EXIF/XMP/IPTC APP1-APP13 and COM comment segments from JPEG bytes.
 * Safe no-op on non-JPEG data.
 */
export function stripJpegExifSegments(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return new Uint8Array(bytes);
  }

  const out: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;

  while (pos + 3 < bytes.length) {
    if (bytes[pos] !== 0xff) {
      out.push(bytes.subarray(pos));
      break;
    }
    const marker = bytes[pos + 1];
    // Start of Scan (SOS) or EOI: copy rest intact
    if (marker === 0xda || marker === 0xd9) {
      out.push(bytes.subarray(pos));
      break;
    }
    // Standalone markers without length
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    const segEnd = pos + 2 + segLen;
    if (segEnd > bytes.length || segLen < 2) {
      out.push(bytes.subarray(pos));
      break;
    }

    // Drop APP1 (EXIF/XMP), APP2-APP13 (ICC/IPTC optional metadata), COM (comment)
    const shouldDrop = (marker >= 0xe1 && marker <= 0xed) || marker === 0xfe;
    if (!shouldDrop) {
      out.push(bytes.subarray(pos, segEnd));
    }
    pos = segEnd;
  }

  let total = 0;
  for (const part of out) total += part.length;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of out) {
    merged.set(part, offset);
    offset += part.length;
  }
  return merged;
}

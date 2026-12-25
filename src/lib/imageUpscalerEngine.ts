/**
 * Client-side Edge-Preserving Image Upscaler & Detail Enhancer (2x / 4x).
 * Uses progressive Catmull-Rom bicubic interpolation, edge-aware bilateral denoise,
 * and luminance-only unsharp masking to upscale cleanly without muddy blur or color halos.
 */

export type UpscaleFactor = 2 | 4;
export type UpscalePreset = 'photo' | 'crisp' | 'restore' | 'anime';

export interface UpscaleOptions {
  factor: UpscaleFactor;
  preset: UpscalePreset;
  /** 0 - 100: luminance unsharp mask intensity */
  sharpness: number;
  /** 0 - 100: edge-aware smoothing to suppress pixel stair-stepping & compression ringing */
  edgeSmooth: number;
  /** 0 - 100: pre-upscale noise reduction strength */
  denoise: number;
  /** 0 - 100: local clarity / micro-contrast lift */
  clarity: number;
  /** Safety max dimension on longest side to keep browser responsive */
  maxOutputDimension?: number;
  onProgress?: (pct: number) => void;
}

export interface UpscalePresetParams {
  sharpness: number;
  edgeSmooth: number;
  denoise: number;
  clarity: number;
}

export const UPSCALE_PRESETS: Record<UpscalePreset, UpscalePresetParams> = {
  photo: { sharpness: 42, edgeSmooth: 30, denoise: 22, clarity: 24 },
  crisp: { sharpness: 72, edgeSmooth: 55, denoise: 12, clarity: 36 },
  restore: { sharpness: 50, edgeSmooth: 38, denoise: 62, clarity: 32 },
  anime: { sharpness: 58, edgeSmooth: 78, denoise: 35, clarity: 28 },
};

export interface UpscaleOutput {
  imageData: ImageData;
  outputWidth: number;
  outputHeight: number;
  effectiveScale: number;
  cappedByLimit: boolean;
  elapsedMs: number;
}

/**
 * Computes safe target dimensions respecting the browser memory cap.
 */
export function computeSafeUpscaleDimensions(
  srcWidth: number,
  srcHeight: number,
  factor: UpscaleFactor,
  maxOutputDimension = 4096
): { width: number; height: number; effectiveScale: number; capped: boolean } {
  const rawW = Math.max(1, Math.round(srcWidth * factor));
  const rawH = Math.max(1, Math.round(srcHeight * factor));
  const longest = Math.max(rawW, rawH);

  if (longest <= maxOutputDimension) {
    return { width: rawW, height: rawH, effectiveScale: factor, capped: false };
  }

  const ratio = maxOutputDimension / longest;
  const width = Math.max(1, Math.round(rawW * ratio));
  const height = Math.max(1, Math.round(rawH * ratio));
  const effectiveScale = Math.round((width / Math.max(1, srcWidth)) * 100) / 100;
  return { width, height, effectiveScale, capped: true };
}

/**
 * Catmull-Rom cubic interpolation kernel (a = -0.5) for sharper edge retention than linear/box scaling.
 */
function cubicWeight(x: number): number {
  const ax = Math.abs(x);
  if (ax <= 1) {
    return (1.5 * ax - 2.5) * ax * ax + 1;
  }
  if (ax < 2) {
    return ((-0.5 * ax + 2.5) * ax - 4) * ax + 2;
  }
  return 0;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Fast edge-preserving bilateral denoise (3x3 spatial kernel weighted by color similarity).
 */
export function applyBilateralDenoise(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): Uint8ClampedArray {
  if (strength <= 0) return src.slice();
  const s = Math.max(0, Math.min(1, strength / 100));
  const sigmaColor = 14 + s * 42;
  const inv2SigmaColor2 = 1 / (2 * sigmaColor * sigmaColor);
  const out = new Uint8ClampedArray(src.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];
      const ca = src[idx + 3];

      let sr = cr;
      let sg = cg;
      let sb = cb;
      let sw = 1;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const nIdx = (ny * width + nx) * 4;
          const nr = src[nIdx];
          const ng = src[nIdx + 1];
          const nb = src[nIdx + 2];
          const dr = nr - cr;
          const dg = ng - cg;
          const db = nb - cb;
          const colorDist2 = dr * dr + dg * dg + db * db;
          const spatial = dx === 0 || dy === 0 ? 0.72 : 0.45;
          const w = spatial * Math.exp(-colorDist2 * inv2SigmaColor2);
          sr += nr * w;
          sg += ng * w;
          sb += nb * w;
          sw += w;
        }
      }

      const blend = Math.min(0.85, s * 0.9);
      out[idx] = clamp255(cr * (1 - blend) + (sr / sw) * blend);
      out[idx + 1] = clamp255(cg * (1 - blend) + (sg / sw) * blend);
      out[idx + 2] = clamp255(cb * (1 - blend) + (sb / sw) * blend);
      out[idx + 3] = ca;
    }
  }
  return out;
}

/**
 * Separable Catmull-Rom bicubic resize for clean edges and minimal ringing.
 */
function bicubicResize(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Uint8ClampedArray {
  const temp = new Float32Array(dstW * srcH * 4);
  const scaleX = srcW / dstW;

  // Precompute horizontal weights
  const xIndices = new Int32Array(dstW * 4);
  const xWeights = new Float32Array(dstW * 4);
  for (let dx = 0; dx < dstW; dx++) {
    const srcX = (dx + 0.5) * scaleX - 0.5;
    const base = Math.floor(srcX);
    const frac = srcX - base;
    let wSum = 0;
    for (let k = -1; k <= 2; k++) {
      const ix = Math.max(0, Math.min(srcW - 1, base + k));
      const w = cubicWeight(k - frac);
      xIndices[dx * 4 + (k + 1)] = ix;
      xWeights[dx * 4 + (k + 1)] = w;
      wSum += w;
    }
    if (wSum !== 0) {
      const inv = 1 / wSum;
      for (let k = 0; k < 4; k++) xWeights[dx * 4 + k] *= inv;
    }
  }

  // Horizontal pass
  for (let y = 0; y < srcH; y++) {
    const srcRow = y * srcW;
    const tmpRow = y * dstW;
    for (let dx = 0; dx < dstW; dx++) {
      const o = dx * 4;
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < 4; k++) {
        const sp = (srcRow + xIndices[o + k]) * 4;
        const w = xWeights[o + k];
        r += src[sp] * w;
        g += src[sp + 1] * w;
        b += src[sp + 2] * w;
        a += src[sp + 3] * w;
      }
      const dp = (tmpRow + dx) * 4;
      temp[dp] = r;
      temp[dp + 1] = g;
      temp[dp + 2] = b;
      temp[dp + 3] = a;
    }
  }

  // Precompute vertical weights
  const scaleY = srcH / dstH;
  const yIndices = new Int32Array(dstH * 4);
  const yWeights = new Float32Array(dstH * 4);
  for (let dy = 0; dy < dstH; dy++) {
    const srcY = (dy + 0.5) * scaleY - 0.5;
    const base = Math.floor(srcY);
    const frac = srcY - base;
    let wSum = 0;
    for (let k = -1; k <= 2; k++) {
      const iy = Math.max(0, Math.min(srcH - 1, base + k));
      const w = cubicWeight(k - frac);
      yIndices[dy * 4 + (k + 1)] = iy;
      yWeights[dy * 4 + (k + 1)] = w;
      wSum += w;
    }
    if (wSum !== 0) {
      const inv = 1 / wSum;
      for (let k = 0; k < 4; k++) yWeights[dy * 4 + k] *= inv;
    }
  }

  // Vertical pass
  const dst = new Uint8ClampedArray(dstW * dstH * 4);
  for (let dy = 0; dy < dstH; dy++) {
    const o = dy * 4;
    const iy0 = yIndices[o] * dstW;
    const iy1 = yIndices[o + 1] * dstW;
    const iy2 = yIndices[o + 2] * dstW;
    const iy3 = yIndices[o + 3] * dstW;
    const w0 = yWeights[o];
    const w1 = yWeights[o + 1];
    const w2 = yWeights[o + 2];
    const w3 = yWeights[o + 3];
    const dstRow = dy * dstW;

    for (let dx = 0; dx < dstW; dx++) {
      const p0 = (iy0 + dx) * 4;
      const p1 = (iy1 + dx) * 4;
      const p2 = (iy2 + dx) * 4;
      const p3 = (iy3 + dx) * 4;
      const dp = (dstRow + dx) * 4;
      dst[dp] = clamp255(temp[p0] * w0 + temp[p1] * w1 + temp[p2] * w2 + temp[p3] * w3);
      dst[dp + 1] = clamp255(temp[p0 + 1] * w0 + temp[p1 + 1] * w1 + temp[p2 + 1] * w2 + temp[p3 + 1] * w3);
      dst[dp + 2] = clamp255(temp[p0 + 2] * w0 + temp[p1 + 2] * w1 + temp[p2 + 2] * w2 + temp[p3 + 2] * w3);
      dst[dp + 3] = clamp255(temp[p0 + 3] * w0 + temp[p1 + 3] * w1 + temp[p2 + 3] * w2 + temp[p3 + 3] * w3);
    }
  }
  return dst;
}

/**
 * Luminance-only unsharp mask + local clarity boost (avoids chromatic aberration halos)
 * and optional edge-smoothing pass for cleaner anti-aliased contours.
 */
function applyDetailEnhancement(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sharpness: number,
  edgeSmooth: number,
  clarity: number
): Uint8ClampedArray {
  if (sharpness <= 0 && edgeSmooth <= 0 && clarity <= 0) return data;

  const n = width * height;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  // Fast 3x3 box blur of luminance for micro-sharpening
  const blur = new Float32Array(n);
  const tmp = new Float32Array(n);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const xl = x > 0 ? x - 1 : 0;
      const xr = x < width - 1 ? x + 1 : width - 1;
      tmp[row + x] = (lum[row + xl] + lum[row + x] * 2 + lum[row + xr]) * 0.25;
    }
  }
  for (let y = 0; y < height; y++) {
    const yu = (y > 0 ? y - 1 : 0) * width;
    const yc = y * width;
    const yd = (y < height - 1 ? y + 1 : height - 1) * width;
    for (let x = 0; x < width; x++) {
      blur[yc + x] = (tmp[yu + x] + tmp[yc + x] * 2 + tmp[yd + x]) * 0.25;
    }
  }

  const sharpAmt = (sharpness / 100) * 1.45;
  const smoothAmt = (edgeSmooth / 100) * 0.42;
  const clarityAmt = (clarity / 100) * 0.28;
  const out = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const p = idx * 4;
      const l = lum[idx];
      const b = blur[idx];
      const detail = l - b;

      // Soft threshold avoids amplifying flat shadow grain
      const coring = Math.abs(detail) < 2.2 ? 0 : detail;
      let deltaLum = coring * sharpAmt;

      // Mid-tone local clarity boost
      const midWeight = 1 - Math.abs(l - 128) / 128;
      deltaLum += (detail * midWeight) * clarityAmt;

      // Anti-jaggy edge smoothing only along high-gradient diagonals
      let r = data[p];
      let g = data[p + 1];
      let bl = data[p + 2];
      if (smoothAmt > 0 && x > 0 && x < width - 1 && y > 0 && y < height - 1) {
        const gX = Math.abs(lum[idx + 1] - lum[idx - 1]);
        const gY = Math.abs(lum[idx + width] - lum[idx - width]);
        const edgeMag = gX + gY;
        if (edgeMag > 28 && edgeMag < 160) {
          const pA = gX > gY ? (idx - width) * 4 : (idx - 1) * 4;
          const pB = gX > gY ? (idx + width) * 4 : (idx + 1) * 4;
          r = r * (1 - smoothAmt) + (data[pA] + data[pB]) * 0.5 * smoothAmt;
          g = g * (1 - smoothAmt) + (data[pA + 1] + data[pB + 1]) * 0.5 * smoothAmt;
          bl = bl * (1 - smoothAmt) + (data[pA + 2] + data[pB + 2]) * 0.5 * smoothAmt;
        }
      }

      // Clamp luminance shift to prevent bright white ringing halos
      const clampedDelta = Math.max(-42, Math.min(42, deltaLum));
      out[p] = clamp255(r + clampedDelta);
      out[p + 1] = clamp255(g + clampedDelta);
      out[p + 2] = clamp255(bl + clampedDelta);
      out[p + 3] = data[p + 3];
    }
  }
  return out;
}

/**
 * Full progressive edge-preserving upscaling pipeline (2x single pass, 4x progressive 2x -> 2x).
 */
export function runLocalUpscale(
  sourceImageData: ImageData,
  options: UpscaleOptions
): UpscaleOutput {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { width: srcW, height: srcH, data: srcData } = sourceImageData;
  const maxDim = options.maxOutputDimension ?? 4096;
  const target = computeSafeUpscaleDimensions(srcW, srcH, options.factor, maxDim);

  options.onProgress?.(10);

  // Step 1: Pre-upscale edge-preserving denoise (fast on source resolution)
  const cleanSrc = options.denoise > 0 ? applyBilateralDenoise(srcData, srcW, srcH, options.denoise) : srcData;
  options.onProgress?.(32);

  // Step 2: Progressive Catmull-Rom bicubic scaling
  let scaled: Uint8ClampedArray;
  if (target.width > srcW * 2.25 && target.height > srcH * 2.25) {
    const midW = Math.round((srcW + target.width) * 0.5);
    const midH = Math.round((srcH + target.height) * 0.5);
    const step1 = bicubicResize(cleanSrc, srcW, srcH, midW, midH);
    options.onProgress?.(60);
    // Light intermediate crisp pass prevents double-softening
    const step1Crisp = applyDetailEnhancement(step1, midW, midH, options.sharpness * 0.35, options.edgeSmooth * 0.4, 0);
    scaled = bicubicResize(step1Crisp, midW, midH, target.width, target.height);
  } else {
    scaled = bicubicResize(cleanSrc, srcW, srcH, target.width, target.height);
  }
  options.onProgress?.(82);

  // Step 3: Luminance unsharp mask, anti-jaggy edge smoothing & local clarity
  const enhanced = applyDetailEnhancement(
    scaled,
    target.width,
    target.height,
    options.sharpness,
    options.edgeSmooth,
    options.clarity
  );
  const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  options.onProgress?.(100);

  return {
    imageData: {
      data: enhanced,
      width: target.width,
      height: target.height,
      colorSpace: 'srgb',
    } as ImageData,
    outputWidth: target.width,
    outputHeight: target.height,
    effectiveScale: target.effectiveScale,
    cappedByLimit: target.capped,
    elapsedMs,
  };
}

/**
 * Generates a compact low-resolution sample graphic (360x240) with fine lines,
 * portrait-like silhouette, and text so users can test 2x/4x upscaling immediately.
 */
export function generateUpscalerDemoDataUrl(): string {
  const w = 360;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.55, '#1e3a5f');
  bg.addColorStop(1, '#312e81');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle radial accent
  const glow = ctx.createRadialGradient(255, 85, 8, 255, 85, 130);
  glow.addColorStop(0, 'rgba(236,72,153,0.45)');
  glow.addColorStop(1, 'rgba(236,72,153,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(100, 0, 260, 220);

  // Crisp architectural / geometric skyline lines
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  for (let gx = 20; gx < w; gx += 20) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }

  // Stylized mountain + lake reflection
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(0, 170);
  ctx.lineTo(75, 102);
  ctx.lineTo(145, 152);
  ctx.lineTo(225, 78);
  ctx.lineTo(310, 148);
  ctx.lineTo(360, 118);
  ctx.lineTo(360, 180);
  ctx.lineTo(0, 180);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(225, 78);
  ctx.lineTo(203, 105);
  ctx.lineTo(219, 98);
  ctx.lineTo(232, 109);
  ctx.lineTo(248, 100);
  ctx.closePath();
  ctx.fill();

  // Sharp ring badge + fine typography
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(82, 76, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HD', 82, 83);

  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(14, 192, 332, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('SUPER RESOLUTION 2x / 4x SAMPLE', 180, 214);

  return canvas.toDataURL('image/png');
}

export type KernelSize = 3 | 5 | 7;
export type EdgeHandling = 'extend' | 'mirror' | 'wrap' | 'transparent';

export type KernelPresetId =
  | 'identity'
  | 'box-blur-3'
  | 'box-blur-5'
  | 'gaussian-3'
  | 'gaussian-5'
  | 'gaussian-7'
  | 'motion-blur-h'
  | 'sharpen'
  | 'sharpen-strong'
  | 'unsharp-5'
  | 'edge-4'
  | 'edge-8'
  | 'sobel-h'
  | 'sobel-v'
  | 'emboss'
  | 'gray-relief';

export interface KernelPreset {
  id: KernelPresetId;
  size: KernelSize;
  weights: number[];
  divisor: number;
  offset: number;
  absoluteValue?: boolean;
  grayscale?: boolean;
}

export interface ConvolutionOptions {
  size: KernelSize;
  weights: number[];
  divisor: number;
  offset: number;
  absoluteValue: boolean;
  edgeHandling: EdgeHandling;
  iterations: number; // 1..20
  strength: number; // 0..100
  grayscale: boolean;
  invert: boolean;
  filterTransparency: boolean;
}

export interface ConvolutionResult {
  imageData: ImageData;
  width: number;
  height: number;
  kernelSum: number;
  processingMs: number;
}

export const KERNEL_PRESETS: readonly KernelPreset[] = [
  {
    id: 'identity',
    size: 3,
    weights: [0, 0, 0, 0, 1, 0, 0, 0, 0],
    divisor: 1,
    offset: 0,
  },
  {
    id: 'box-blur-3',
    size: 3,
    weights: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    divisor: 9,
    offset: 0,
  },
  {
    id: 'box-blur-5',
    size: 5,
    weights: Array(25).fill(1),
    divisor: 25,
    offset: 0,
  },
  {
    id: 'gaussian-3',
    size: 3,
    weights: [1, 2, 1, 2, 4, 2, 1, 2, 1],
    divisor: 16,
    offset: 0,
  },
  {
    id: 'gaussian-5',
    size: 5,
    weights: [
      1, 4, 6, 4, 1,
      4, 16, 24, 16, 4,
      6, 24, 36, 24, 6,
      4, 16, 24, 16, 4,
      1, 4, 6, 4, 1,
    ],
    divisor: 256,
    offset: 0,
  },
  {
    id: 'gaussian-7',
    size: 7,
    weights: [
      0, 0, 1, 2, 1, 0, 0,
      0, 3, 13, 22, 13, 3, 0,
      1, 13, 59, 97, 59, 13, 1,
      2, 22, 97, 159, 97, 22, 2,
      1, 13, 59, 97, 59, 13, 1,
      0, 3, 13, 22, 13, 3, 0,
      0, 0, 1, 2, 1, 0, 0,
    ],
    divisor: 1003,
    offset: 0,
  },
  {
    id: 'motion-blur-h',
    size: 5,
    weights: [
      0, 0, 0, 0, 0,
      0, 0, 0, 0, 0,
      1, 1, 1, 1, 1,
      0, 0, 0, 0, 0,
      0, 0, 0, 0, 0,
    ],
    divisor: 5,
    offset: 0,
  },
  {
    id: 'sharpen',
    size: 3,
    weights: [0, -1, 0, -1, 5, -1, 0, -1, 0],
    divisor: 1,
    offset: 0,
  },
  {
    id: 'sharpen-strong',
    size: 3,
    weights: [-1, -1, -1, -1, 9, -1, -1, -1, -1],
    divisor: 1,
    offset: 0,
  },
  {
    id: 'unsharp-5',
    size: 5,
    weights: [
      -1, -4, -6, -4, -1,
      -4, -16, -24, -16, -4,
      -6, -24, 476, -24, -6,
      -4, -16, -24, -16, -4,
      -1, -4, -6, -4, -1,
    ],
    divisor: 256,
    offset: 0,
  },
  {
    id: 'edge-4',
    size: 3,
    weights: [0, -1, 0, -1, 4, -1, 0, -1, 0],
    divisor: 1,
    offset: 0,
    absoluteValue: true,
  },
  {
    id: 'edge-8',
    size: 3,
    weights: [-1, -1, -1, -1, 8, -1, -1, -1, -1],
    divisor: 1,
    offset: 0,
    absoluteValue: true,
  },
  {
    id: 'sobel-h',
    size: 3,
    weights: [-1, -2, -1, 0, 0, 0, 1, 2, 1],
    divisor: 1,
    offset: 0,
    absoluteValue: true,
  },
  {
    id: 'sobel-v',
    size: 3,
    weights: [-1, 0, 1, -2, 0, 2, -1, 0, 1],
    divisor: 1,
    offset: 0,
    absoluteValue: true,
  },
  {
    id: 'emboss',
    size: 3,
    weights: [-2, -1, 0, -1, 1, 1, 0, 1, 2],
    divisor: 1,
    offset: 0,
  },
  {
    id: 'gray-relief',
    size: 3,
    weights: [-2, -1, 0, -1, 0, 1, 0, 1, 2],
    divisor: 1,
    offset: 128,
    grayscale: true,
  },
] as const;

export function createIdentityWeights(size: KernelSize): number[] {
  const arr = Array(size * size).fill(0);
  const center = Math.floor(size / 2);
  arr[center * size + center] = 1;
  return arr;
}

export function resizeKernelWeights(
  oldSize: KernelSize,
  oldWeights: number[],
  newSize: KernelSize
): number[] {
  if (oldSize === newSize) return [...oldWeights];
  const next = Array(newSize * newSize).fill(0);
  const oldHalf = Math.floor(oldSize / 2);
  const newHalf = Math.floor(newSize / 2);
  for (let y = 0; y < oldSize; y++) {
    for (let x = 0; x < oldSize; x++) {
      const nx = x - oldHalf + newHalf;
      const ny = y - oldHalf + newHalf;
      if (nx >= 0 && nx < newSize && ny >= 0 && ny < newSize) {
        next[ny * newSize + nx] = oldWeights[y * oldSize + x] ?? 0;
      }
    }
  }
  return next;
}

export function computeKernelSum(weights: number[]): number {
  const sum = weights.reduce((acc, w) => acc + (Number.isFinite(w) ? w : 0), 0);
  return Number(sum.toFixed(4));
}

export function computeNormalizedDivisor(weights: number[]): number {
  const sum = computeKernelSum(weights);
  return Math.abs(sum) > 1e-6 ? sum : 1;
}

export const DEFAULT_CONVOLUTION_OPTIONS: ConvolutionOptions = {
  size: 3,
  weights: [0, -1, 0, -1, 5, -1, 0, -1, 0],
  divisor: 1,
  offset: 0,
  absoluteValue: false,
  edgeHandling: 'extend',
  iterations: 1,
  strength: 100,
  grayscale: false,
  invert: false,
  filterTransparency: false,
};

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function sampleCoord(coord: number, limit: number, mode: EdgeHandling): number {
  if (coord >= 0 && coord < limit) return coord;
  if (mode === 'extend') {
    return coord < 0 ? 0 : limit - 1;
  }
  if (mode === 'wrap') {
    return ((coord % limit) + limit) % limit;
  }
  if (mode === 'mirror') {
    if (limit <= 1) return 0;
    const period = 2 * (limit - 1);
    const m = ((coord % period) + period) % period;
    return m >= limit ? period - m : m;
  }
  return -1; // transparent
}

function convolveOnce(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  size: KernelSize,
  weights: number[],
  invDiv: number,
  offset: number,
  absoluteValue: boolean,
  edgeHandling: EdgeHandling,
  filterTransparency: boolean
): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(w * h * 4);
  const half = (size - 1) >> 1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let ky = -half; ky <= half; ky++) {
        const sy = sampleCoord(y + ky, h, edgeHandling);
        const kRow = (ky + half) * size + half;
        if (sy === -1) continue; // transparent border contributes 0

        const sRow = sy * w;
        for (let kx = -half; kx <= half; kx++) {
          const sx = sampleCoord(x + kx, w, edgeHandling);
          if (sx === -1) continue;

          const weight = weights[kRow + kx] ?? 0;
          if (weight === 0) continue;

          const idx = (sRow + sx) * 4;
          r += src[idx] * weight;
          g += src[idx + 1] * weight;
          b += src[idx + 2] * weight;
          if (filterTransparency) {
            a += src[idx + 3] * weight;
          }
        }
      }

      const outIdx = (y * w + x) * 4;
      let rv = r * invDiv;
      let gv = g * invDiv;
      let bv = b * invDiv;
      if (absoluteValue) {
        rv = Math.abs(rv);
        gv = Math.abs(gv);
        bv = Math.abs(bv);
      }
      dst[outIdx] = clampByte(rv + offset);
      dst[outIdx + 1] = clampByte(gv + offset);
      dst[outIdx + 2] = clampByte(bv + offset);
      if (filterTransparency) {
        const av = absoluteValue ? Math.abs(a * invDiv) : a * invDiv;
        dst[outIdx + 3] = clampByte(av);
      } else {
        dst[outIdx + 3] = src[outIdx + 3];
      }
    }
  }
  return dst;
}

export function applyConvolution(
  source: ImageData,
  opts: ConvolutionOptions
): ConvolutionResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { width: w, height: h } = source;
  const orig = source.data;
  const safeDivisor = Math.abs(opts.divisor) > 1e-6 ? opts.divisor : 1;
  const invDiv = 1 / safeDivisor;
  const iterations = Math.max(1, Math.min(20, Math.round(opts.iterations)));
  const blend = Math.max(0, Math.min(1, opts.strength / 100));

  let current: Uint8ClampedArray<ArrayBufferLike> = new Uint8ClampedArray(orig);
  for (let iter = 0; iter < iterations; iter++) {
    current = convolveOnce(
      current,
      w,
      h,
      opts.size,
      opts.weights,
      invDiv,
      opts.offset,
      opts.absoluteValue,
      opts.edgeHandling,
      opts.filterTransparency
    );
  }

  // Blend with original + optional Grayscale & Invert
  const out = new Uint8ClampedArray(orig.length);
  for (let i = 0; i < orig.length; i += 4) {
    let r = orig[i] + (current[i] - orig[i]) * blend;
    let g = orig[i + 1] + (current[i + 1] - orig[i + 1]) * blend;
    let b = orig[i + 2] + (current[i + 2] - orig[i + 2]) * blend;
    const a = orig[i + 3] + (current[i + 3] - orig[i + 3]) * blend;

    if (opts.grayscale) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum;
      g = lum;
      b = lum;
    }
    if (opts.invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    out[i] = clampByte(r);
    out[i + 1] = clampByte(g);
    out[i + 2] = clampByte(b);
    out[i + 3] = clampByte(a);
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    imageData: new ImageData(out, w, h),
    width: w,
    height: h,
    kernelSum: computeKernelSum(opts.weights),
    processingMs: Math.round(t1 - t0),
  };
}

/**
 * Generates a rich geometric & high-contrast studio sample canvas to showcase blur,
 * sharpening, Sobel edges, emboss relief, wrap-around tiling, and edge transparency.
 */
export function generateKernelSampleCanvas(width = 720, height = 480): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e293b');
  grad.addColorStop(1, '#312e81');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Fine grid for blur/sharpen sensitivity testing
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Concentric bright sphere
  const sphere = ctx.createRadialGradient(200, 210, 12, 220, 240, 130);
  sphere.addColorStop(0, '#fde047');
  sphere.addColorStop(0.45, '#f97316');
  sphere.addColorStop(1, '#9a3412');
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(220, 240, 120, 0, Math.PI * 2);
  ctx.fill();

  // Sharp polygon emblem
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(490, 95);
  ctx.lineTo(620, 240);
  ctx.lineTo(490, 385);
  ctx.lineTo(360, 240);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Crisp inner bars (reveals Sobel/Edge/Sharpen strength clearly)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(455, 165, 18, 150);
  ctx.fillRect(485, 190, 18, 100);
  ctx.fillRect(515, 165, 18, 150);

  // Subtle typography
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px Cairo, Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KERNEL LAB · 3×3 / 5×5 / 7×7', width / 2, height - 32);

  return canvas;
}

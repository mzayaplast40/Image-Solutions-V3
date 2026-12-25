export type EdgeMethod = 'canny' | 'xdog' | 'log' | 'gradient';
export type GradientOperator = 'sobel' | 'scharr' | 'prewitt' | 'roberts';
export type EdgeColorStyle =
  | 'black-on-white'
  | 'white-on-black'
  | 'original-color'
  | 'rainbow'
  | 'transparent'
  | 'custom';

export interface EdgeDetectionOptions {
  method: EdgeMethod;
  gradientOperator: GradientOperator;
  blurSigma: number; // 0..20
  cannyAuto: boolean;
  cannyLow: number; // 0..255
  cannyHigh: number; // 0..255
  xdogLineStrength: number; // 1..40 (p)
  xdogShading: number; // 0..100 %
  xdogSharpness: number; // 0.5..10 (phi / slope)
  logThreshold: number; // 1..100
  gradientThreshold: number; // 0..120
  removeShortEdges: boolean;
  minEdgeLength: number; // 4..60
  detectColorEdges: boolean;
  thickness: number; // 1..5
  colorStyle: EdgeColorStyle;
  edgeColor: string;
  bgColor: string;
}

export interface EdgeDetectionResult {
  imageData: ImageData;
  edgeMask: Float32Array; // 0..1 normalized strength per pixel
  edgeRatioPct: number;
  width: number;
  height: number;
  autoLow?: number;
  autoHigh?: number;
  processingMs: number;
}

export const DEFAULT_EDGE_OPTIONS: EdgeDetectionOptions = {
  method: 'canny',
  gradientOperator: 'sobel',
  blurSigma: 1.4,
  cannyAuto: true,
  cannyLow: 38,
  cannyHigh: 105,
  xdogLineStrength: 18,
  xdogShading: 22,
  xdogSharpness: 3.5,
  logThreshold: 14,
  gradientThreshold: 18,
  removeShortEdges: true,
  minEdgeLength: 14,
  detectColorEdges: false,
  thickness: 1,
  colorStyle: 'black-on-white',
  edgeColor: '#111827',
  bgColor: '#ffffff',
};

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const norm =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(norm, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function buildGaussianKernel(sigma: number): Float32Array {
  if (sigma <= 0.1) return new Float32Array([1]);
  const capped = Math.min(20, sigma);
  const radius = Math.min(24, Math.max(1, Math.ceil(capped * 2.5)));
  const size = radius * 2 + 1;
  const kernel = new Float32Array(size);
  const twoSigSq = 2 * capped * capped;
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const val = Math.exp(-(i * i) / twoSigSq);
    kernel[i + radius] = val;
    sum += val;
  }
  for (let i = 0; i < size; i++) kernel[i] /= sum;
  return kernel;
}

function gaussianBlurChannel(
  src: Float32Array,
  w: number,
  h: number,
  sigma: number
): Float32Array {
  if (sigma <= 0.15) return src.slice();
  const kernel = buildGaussianKernel(sigma);
  const radius = (kernel.length - 1) >> 1;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        let sx = x + k;
        if (sx < 0) sx = 0;
        else if (sx >= w) sx = w - 1;
        acc += src[rowOff + sx] * kernel[k + radius];
      }
      tmp[rowOff + x] = acc;
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        let sy = y + k;
        if (sy < 0) sy = 0;
        else if (sy >= h) sy = h - 1;
        acc += tmp[sy * w + x] * kernel[k + radius];
      }
      out[y * w + x] = acc;
    }
  }
  return out;
}

function computeGradients(
  channel: Float32Array,
  w: number,
  h: number,
  operator: GradientOperator
): { gx: Float32Array; gy: Float32Array; mag: Float32Array } {
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  const mag = new Float32Array(w * h);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p00 = channel[idx - w - 1];
      const p01 = channel[idx - w];
      const p02 = channel[idx - w + 1];
      const p10 = channel[idx - 1];
      const p11 = channel[idx];
      const p12 = channel[idx + 1];
      const p20 = channel[idx + w - 1];
      const p21 = channel[idx + w];
      const p22 = channel[idx + w + 1];

      let dx = 0;
      let dy = 0;
      if (operator === 'roberts') {
        dx = p11 - p22;
        dy = p12 - p21;
      } else if (operator === 'prewitt') {
        dx = -p00 + p02 - p10 + p12 - p20 + p22;
        dy = -p00 - p01 - p02 + p20 + p21 + p22;
      } else if (operator === 'scharr') {
        dx = (-3 * p00 + 3 * p02 - 10 * p10 + 10 * p12 - 3 * p20 + 3 * p22) * 0.25;
        dy = (-3 * p00 - 10 * p01 - 3 * p02 + 3 * p20 + 10 * p21 + 3 * p22) * 0.25;
      } else {
        // Sobel
        dx = -p00 + p02 - 2 * p10 + 2 * p12 - p20 + p22;
        dy = -p00 - 2 * p01 - p02 + p20 + 2 * p21 + p22;
      }

      gx[idx] = dx;
      gy[idx] = dy;
      mag[idx] = Math.hypot(dx, dy);
    }
  }
  return { gx, gy, mag };
}

function computeMultiChannelGradients(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  sigma: number,
  operator: GradientOperator,
  detectColor: boolean
): { gx: Float32Array; gy: Float32Array; mag: Float32Array; grayBlurred: Float32Array } {
  const n = w * h;
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    gray[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }
  const grayBlurred = gaussianBlurChannel(gray, w, h, sigma);

  if (!detectColor) {
    const res = computeGradients(grayBlurred, w, h, operator);
    return { ...res, grayBlurred };
  }

  const chR = new Float32Array(n);
  const chG = new Float32Array(n);
  const chB = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    chR[i] = rgba[o];
    chG[i] = rgba[o + 1];
    chB[i] = rgba[o + 2];
  }
  const gR = computeGradients(gaussianBlurChannel(chR, w, h, sigma), w, h, operator);
  const gG = computeGradients(gaussianBlurChannel(chG, w, h, sigma), w, h, operator);
  const gB = computeGradients(gaussianBlurChannel(chB, w, h, sigma), w, h, operator);

  const gx = new Float32Array(n);
  const gy = new Float32Array(n);
  const mag = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Pick dominant chromatic gradient vector
    const mr = gR.mag[i];
    const mg = gG.mag[i];
    const mb = gB.mag[i];
    if (mr >= mg && mr >= mb) {
      gx[i] = gR.gx[i];
      gy[i] = gR.gy[i];
    } else if (mg >= mr && mg >= mb) {
      gx[i] = gG.gx[i];
      gy[i] = gG.gy[i];
    } else {
      gx[i] = gB.gx[i];
      gy[i] = gB.gy[i];
    }
    mag[i] = Math.max(mr, mg, mb);
  }
  return { gx, gy, mag, grayBlurred };
}

function estimateCannyThresholds(mag: Float32Array): { low: number; high: number } {
  // Sample non-zero magnitudes for fast percentile estimation
  const hist = new Uint32Array(256);
  let maxMag = 1;
  for (let i = 0; i < mag.length; i++) {
    if (mag[i] > maxMag) maxMag = mag[i];
  }
  const scale = 255 / maxMag;
  let nonZero = 0;
  for (let i = 0; i < mag.length; i++) {
    const bin = Math.min(255, Math.floor(mag[i] * scale));
    if (bin > 2) {
      hist[bin]++;
      nonZero++;
    }
  }
  if (nonZero === 0) return { low: 25, high: 75 };
  const target = Math.floor(nonZero * 0.72);
  let acc = 0;
  let medianBin = 40;
  for (let b = 3; b < 256; b++) {
    acc += hist[b];
    if (acc >= target) {
      medianBin = b;
      break;
    }
  }
  const high = Math.max(24, Math.min(220, Math.round(medianBin / scale)));
  const low = Math.max(8, Math.round(high * 0.38));
  return { low, high };
}

function runCanny(
  gx: Float32Array,
  gy: Float32Array,
  mag: Float32Array,
  w: number,
  h: number,
  auto: boolean,
  lowIn: number,
  highIn: number
): { mask: Float32Array; usedLow: number; usedHigh: number } {
  const n = w * h;
  const nms = new Float32Array(n);

  // Non-maximum suppression
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const m = mag[idx];
      if (m <= 0) continue;
      let angle = (Math.atan2(gy[idx], gx[idx]) * 180) / Math.PI;
      if (angle < 0) angle += 180;

      let m1 = 0;
      let m2 = 0;
      if (angle < 22.5 || angle >= 157.5) {
        m1 = mag[idx - 1];
        m2 = mag[idx + 1];
      } else if (angle < 67.5) {
        m1 = mag[idx - w + 1];
        m2 = mag[idx + w - 1];
      } else if (angle < 112.5) {
        m1 = mag[idx - w];
        m2 = mag[idx + w];
      } else {
        m1 = mag[idx - w - 1];
        m2 = mag[idx + w + 1];
      }
      if (m >= m1 && m >= m2) nms[idx] = m;
    }
  }

  let low = lowIn;
  let high = Math.max(lowIn + 5, highIn);
  if (auto) {
    const est = estimateCannyThresholds(nms);
    low = est.low;
    high = est.high;
  }

  const state = new Uint8Array(n); // 0 none, 1 weak, 2 strong
  const stack: number[] = [];
  for (let i = 0; i < n; i++) {
    if (nms[i] >= high) {
      state[i] = 2;
      stack.push(i);
    } else if (nms[i] >= low) {
      state[i] = 1;
    }
  }

  // Hysteresis edge tracking
  while (stack.length > 0) {
    const idx = stack.pop()!;
    const x = idx % w;
    const y = (idx - x) / w;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx < 0 || nx >= w) continue;
        const nIdx = ny * w + nx;
        if (state[nIdx] === 1) {
          state[nIdx] = 2;
          stack.push(nIdx);
        }
      }
    }
  }

  const mask = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (state[i] === 2) mask[i] = 1;
  }
  return { mask, usedLow: low, usedHigh: high };
}

function runXDoG(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  opts: EdgeDetectionOptions
): Float32Array {
  const n = w * h;
  const sigma = Math.max(0.6, Math.min(8, opts.blurSigma > 0 ? opts.blurSigma * 0.6 : 0.9));
  const k = 1.6;
  const p = opts.xdogLineStrength; // 1..40
  const phi = opts.xdogSharpness * 0.04; // slope factor
  const eps = 0.015;
  const shadeWeight = opts.xdogShading / 100;

  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    gray[i] = (0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]) / 255;
  }

  const g1 = gaussianBlurChannel(gray, w, h, sigma);
  const g2 = gaussianBlurChannel(gray, w, h, sigma * k);
  const mask = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    // Classic Winnemöller XDoG formulation
    const dog = (1 + p) * g1[i] - p * g2[i];
    let val = dog >= eps ? 1 : 1 + Math.tanh(phi * 100 * (dog - eps));
    if (shadeWeight > 0) {
      // Comic quantized ink shading
      const tone = gray[i] < 0.25 ? 0.22 : gray[i] < 0.5 ? 0.55 : gray[i] < 0.72 ? 0.85 : 1;
      val = val * (1 - shadeWeight) + Math.min(val, tone) * shadeWeight;
    }
    const edgeStrength = Math.max(0, Math.min(1, 1 - val));
    mask[i] = edgeStrength < 0.08 ? 0 : edgeStrength;
  }
  return mask;
}

function runLoG(
  grayBlurred: Float32Array,
  w: number,
  h: number,
  threshold: number
): Float32Array {
  const n = w * h;
  const lap = new Float32Array(n);
  // 3x3 Laplacian
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const v =
        grayBlurred[idx - w] +
        grayBlurred[idx + w] +
        grayBlurred[idx - 1] +
        grayBlurred[idx + 1] -
        4 * grayBlurred[idx];
      lap[idx] = v;
    }
  }

  const mask = new Float32Array(n);
  const thresh = Math.max(1, threshold) * 0.65;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const c = lap[idx];
      // Zero-crossing check with neighbors
      const crosses =
        (c * lap[idx - 1] < 0 && Math.abs(c - lap[idx - 1]) > thresh) ||
        (c * lap[idx + 1] < 0 && Math.abs(c - lap[idx + 1]) > thresh) ||
        (c * lap[idx - w] < 0 && Math.abs(c - lap[idx - w]) > thresh) ||
        (c * lap[idx + w] < 0 && Math.abs(c - lap[idx + w]) > thresh);
      if (crosses) mask[idx] = 1;
    }
  }
  return mask;
}

function runGradientMagnitude(mag: Float32Array, threshold: number): Float32Array {
  const n = mag.length;
  let maxMag = 1;
  for (let i = 0; i < n; i++) {
    if (mag[i] > maxMag) maxMag = mag[i];
  }
  const mask = new Float32Array(n);
  const cut = Math.max(0, threshold) * 1.4;
  const denom = Math.max(1, maxMag - cut);
  for (let i = 0; i < n; i++) {
    if (mag[i] <= cut) continue;
    const norm = Math.min(1, Math.pow((mag[i] - cut) / denom, 0.72));
    mask[i] = norm;
  }
  return mask;
}

function pruneShortEdges(mask: Float32Array, w: number, h: number, minLen: number): void {
  const n = w * h;
  const visited = new Uint8Array(n);
  const queue: number[] = [];

  for (let i = 0; i < n; i++) {
    if (mask[i] < 0.25 || visited[i]) continue;
    queue.length = 0;
    queue.push(i);
    visited[i] = 1;
    let head = 0;
    while (head < queue.length) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const nIdx = ny * w + nx;
          if (!visited[nIdx] && mask[nIdx] >= 0.25) {
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }
    }
    if (queue.length < minLen) {
      for (let k = 0; k < queue.length; k++) mask[queue[k]] = 0;
    }
  }
}

function dilateMask(mask: Float32Array, w: number, h: number, thickness: number): Float32Array {
  const r = Math.max(0, Math.min(4, Math.round(thickness - 1)));
  if (r === 0) return mask;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = 0;
      for (let dy = -r; dy <= r; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r + 0.5) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const val = mask[ny * w + nx];
          if (val > best) best = val;
        }
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = 0;
  let g = 0;
  let b = 0;
  switch (i % 6) {
    case 0:
      r = v;
      g = t;
      b = p;
      break;
    case 1:
      r = q;
      g = v;
      b = p;
      break;
    case 2:
      r = p;
      g = v;
      b = t;
      break;
    case 3:
      r = p;
      g = q;
      b = v;
      break;
    case 4:
      r = t;
      g = p;
      b = v;
      break;
    default:
      r = v;
      g = p;
      b = q;
      break;
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export function processEdgeDetection(
  source: ImageData,
  opts: EdgeDetectionOptions
): EdgeDetectionResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { width: w, height: h, data: rgba } = source;
  const n = w * h;

  const sigma = opts.method === 'log' ? Math.max(0.8, opts.blurSigma) : opts.blurSigma;
  const { gx, gy, mag, grayBlurred } = computeMultiChannelGradients(
    rgba,
    w,
    h,
    sigma,
    opts.gradientOperator,
    opts.detectColorEdges
  );

  let rawMask: Float32Array;
  let autoLow: number | undefined;
  let autoHigh: number | undefined;

  if (opts.method === 'canny') {
    const res = runCanny(gx, gy, mag, w, h, opts.cannyAuto, opts.cannyLow, opts.cannyHigh);
    rawMask = res.mask;
    autoLow = res.usedLow;
    autoHigh = res.usedHigh;
  } else if (opts.method === 'xdog') {
    rawMask = runXDoG(rgba, w, h, opts);
  } else if (opts.method === 'log') {
    rawMask = runLoG(grayBlurred, w, h, opts.logThreshold);
  } else {
    rawMask = runGradientMagnitude(mag, opts.gradientThreshold);
  }

  if (opts.removeShortEdges) {
    pruneShortEdges(rawMask, w, h, Math.max(3, opts.minEdgeLength));
  }

  const edgeMask = dilateMask(rawMask, w, h, opts.thickness);

  // Render output ImageData using selected color style
  const out = new Uint8ClampedArray(n * 4);
  const customFg = hexToRgb(opts.edgeColor);
  const customBg = hexToRgb(opts.bgColor);
  let activeEdgePixels = 0;

  for (let i = 0; i < n; i++) {
    const s = edgeMask[i];
    if (s > 0.15) activeEdgePixels++;
    const o = i * 4;

    if (opts.colorStyle === 'transparent') {
      out[o] = customFg[0];
      out[o + 1] = customFg[1];
      out[o + 2] = customFg[2];
      out[o + 3] = clampByte(s * 255);
      continue;
    }

    let fr = 255;
    let fg = 255;
    let fb = 255;
    let br = 0;
    let bg = 0;
    let bb = 0;

    if (opts.colorStyle === 'black-on-white') {
      fr = 0;
      fg = 0;
      fb = 0;
      br = 255;
      bg = 255;
      bb = 255;
    } else if (opts.colorStyle === 'white-on-black') {
      fr = 255;
      fg = 255;
      fb = 255;
      br = 8;
      bg = 10;
      bb = 18;
    } else if (opts.colorStyle === 'original-color') {
      fr = rgba[o];
      fg = rgba[o + 1];
      fb = rgba[o + 2];
      br = 8;
      bg = 10;
      bb = 18;
    } else if (opts.colorStyle === 'rainbow') {
      const x = i % w;
      const y = (i - x) / w;
      const hue = ((Math.atan2(gy[i], gx[i]) + Math.PI) / (2 * Math.PI) + x / w * 0.25 + y / h * 0.15) % 1;
      [fr, fg, fb] = hsvToRgb(hue, 0.92, 1);
      br = 9;
      bg = 9;
      bb = 16;
    } else {
      // custom
      [fr, fg, fb] = customFg;
      [br, bg, bb] = customBg;
    }

    out[o] = clampByte(br + (fr - br) * s);
    out[o + 1] = clampByte(bg + (fg - bg) * s);
    out[o + 2] = clampByte(bb + (fb - bb) * s);
    out[o + 3] = 255;
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    imageData: new ImageData(out, w, h),
    edgeMask,
    edgeRatioPct: Number(((activeEdgePixels / Math.max(1, n)) * 100).toFixed(2)),
    width: w,
    height: h,
    autoLow,
    autoHigh,
    processingMs: Math.round(t1 - t0),
  };
}

function simplifyPolyline(pts: Array<[number, number]>, tol = 1.1): Array<[number, number]> {
  if (pts.length <= 2) return pts;
  const sqTol = tol * tol;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const dx = last[0] - first[0];
  const dy = last[1] - first[1];
  const lenSq = dx * dx + dy * dy;

  let maxDistSq = -1;
  let maxIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const px = pts[i][0] - first[0];
    const py = pts[i][1] - first[1];
    let distSq: number;
    if (lenSq === 0) {
      distSq = px * px + py * py;
    } else {
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
      const ex = px - t * dx;
      const ey = py - t * dy;
      distSq = ex * ex + ey * ey;
    }
    if (distSq > maxDistSq) {
      maxDistSq = distSq;
      maxIdx = i;
    }
  }
  if (maxDistSq > sqTol) {
    const left = simplifyPolyline(pts.slice(0, maxIdx + 1), tol);
    const right = simplifyPolyline(pts.slice(maxIdx), tol);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Traces connected edge pixels into clean vector SVG polylines suitable for laser cutting,
 * Cricut/plotter workflows, and embroidery digitization.
 */
export function buildEdgeSvg(
  edgeMask: Float32Array,
  w: number,
  h: number,
  opts: {
    colorStyle: EdgeColorStyle;
    edgeColor: string;
    bgColor: string;
    thickness: number;
    threshold?: number;
    maxPaths?: number;
  }
): string {
  const threshold = opts.threshold ?? 0.35;
  const maxPaths = opts.maxPaths ?? 1600;
  const visited = new Uint8Array(w * h);
  const paths: string[] = [];

  const dirs: Array<[number, number]> = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];

  for (let y = 0; y < h && paths.length < maxPaths; y++) {
    for (let x = 0; x < w && paths.length < maxPaths; x++) {
      const startIdx = y * w + x;
      if (visited[startIdx] || edgeMask[startIdx] < threshold) continue;

      const pts: Array<[number, number]> = [[x, y]];
      visited[startIdx] = 1;
      let cx = x;
      let cy = y;
      let safety = 0;
      while (safety < 2000) {
        safety++;
        let found = false;
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const nIdx = ny * w + nx;
          if (!visited[nIdx] && edgeMask[nIdx] >= threshold) {
            visited[nIdx] = 1;
            cx = nx;
            cy = ny;
            pts.push([cx, cy]);
            found = true;
            break;
          }
        }
        if (!found) break;
      }

      if (pts.length >= 3) {
        const simplified = simplifyPolyline(pts, 1.15);
        const d = simplified
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]} ${p[1]}`)
          .join(' ');
        paths.push(`<path d="${d}"/>`);
      }
    }
  }

  const isTransparent = opts.colorStyle === 'transparent';
  const stroke =
    opts.colorStyle === 'white-on-black' || opts.colorStyle === 'original-color'
      ? '#ffffff'
      : opts.colorStyle === 'black-on-white'
        ? '#000000'
        : opts.edgeColor;
  const bgRect = isTransparent
    ? ''
    : `<rect width="${w}" height="${h}" fill="${
        opts.colorStyle === 'black-on-white'
          ? '#ffffff'
          : opts.colorStyle === 'white-on-black' ||
              opts.colorStyle === 'original-color' ||
              opts.colorStyle === 'rainbow'
            ? '#080a12'
            : opts.bgColor
      }"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${bgRect}<g fill="none" stroke="${stroke}" stroke-width="${Math.max(1, opts.thickness)}" stroke-linecap="round" stroke-linejoin="round">${paths.join('')}</g></svg>`;
}

/**
 * Generates a crisp built-in studio sample scene (architecture dome, botanical leaves, ceramic cup)
 * so users can immediately test Canny, XDoG, LoG, and Gradient edge detectors.
 */
export function generateSampleEdgeCanvas(width = 760, height = 520): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Soft studio sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#c7d2fe');
  sky.addColorStop(0.65, '#f8fafc');
  sky.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Sun
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(610, 110, 48, 0, Math.PI * 2);
  ctx.fill();

  // Layered hills
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(0, 390);
  ctx.quadraticCurveTo(210, 260, 440, 360);
  ctx.quadraticCurveTo(610, 290, width, 355);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Main architectural dome building
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(195, 255, 290, 195);
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(340, 255, 110, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Minaret/spire accent
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(505, 165, 36, 285);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(500, 165);
  ctx.lineTo(523, 112);
  ctx.lineTo(546, 165);
  ctx.closePath();
  ctx.fill();

  // Arched windows & doorway
  const arches = [
    { x: 250, y: 315, r: 24, h: 65 },
    { x: 340, y: 325, r: 34, h: 95 },
    { x: 430, y: 315, r: 24, h: 65 },
  ];
  ctx.fillStyle = '#1e293b';
  for (const a of arches) {
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r, Math.PI, 0);
    ctx.lineTo(a.x + a.r, a.y + a.h);
    ctx.lineTo(a.x - a.r, a.y + a.h);
    ctx.closePath();
    ctx.fill();
  }

  // Botanical foreground leaves
  const drawLeaf = (x: number, y: number, scale: number, angle: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(38, -42, 0, -98);
    ctx.quadraticCurveTo(-38, -42, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -82);
    ctx.stroke();
    ctx.restore();
  };
  drawLeaf(110, 465, 1.35, -0.35, '#10b981');
  drawLeaf(130, 470, 1.1, 0.25, '#059669');
  drawLeaf(645, 468, 1.25, -0.2, '#0ea5e9');
  drawLeaf(670, 475, 1.0, 0.4, '#0284c7');

  // Foreground geometric vase
  ctx.fillStyle = '#7c3aed';
  ctx.beginPath();
  ctx.ellipse(340, 445, 165, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

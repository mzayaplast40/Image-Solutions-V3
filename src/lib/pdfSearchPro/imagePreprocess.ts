import type { PreprocessOptions } from './types.ts';

/**
 * Computes Otsu's optimal global binarization threshold for a grayscale buffer.
 */
export function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i += 1) {
    hist[gray[i]] += 1;
  }

  const total = gray.length;
  if (total === 0) return 128;

  let sumAll = 0;
  for (let t = 0; t < 256; t += 1) sumAll += t * hist[t];

  let sumBg = 0;
  let wBg = 0;
  let bestVar = -1;
  let bestThreshold = 128;

  for (let t = 0; t < 256; t += 1) {
    wBg += hist[t];
    if (wBg === 0) continue;
    const wFg = total - wBg;
    if (wFg === 0) break;
    sumBg += t * hist[t];
    const mBg = sumBg / wBg;
    const mFg = (sumAll - sumBg) / wFg;
    const betweenVar = wBg * wFg * (mBg - mFg) * (mBg - mFg);
    if (betweenVar > bestVar) {
      bestVar = betweenVar;
      bestThreshold = t;
    }
  }

  return bestThreshold;
}

/**
 * Fast 3x3 median denoise filter removing scanner salt-and-pepper noise
 * while preserving crisp text edges.
 */
export function denoiseGrayscale3x3(src: Uint8Array, width: number, height: number): Uint8Array {
  const dst = new Uint8Array(src.length);
  const windowVals = new Uint8Array(9);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        dst[y * width + x] = src[y * width + x];
        continue;
      }
      let k = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          windowVals[k++] = src[(y + dy) * width + (x + dx)];
        }
      }
      windowVals.sort();
      dst[y * width + x] = windowVals[4];
    }
  }
  return dst;
}

/**
 * Estimates skew angle (degrees in [-6, +6]) using horizontal projection variance
 * on a downsampled binary buffer.
 */
export function estimateSkewAngleDeg(
  gray: Uint8Array,
  width: number,
  height: number,
  threshold = 180
): number {
  const step = Math.max(1, Math.floor(Math.max(width, height) / 360));
  const dw = Math.max(16, Math.floor(width / step));
  const dh = Math.max(16, Math.floor(height / step));

  const darkPts: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < dh; y += 1) {
    const sy = y * step;
    for (let x = 0; x < dw; x += 1) {
      if (gray[sy * width + x * step] < threshold) {
        darkPts.push({ x, y });
      }
    }
  }
  if (darkPts.length < 40) return 0;

  let bestAngle = 0;
  let bestScore = -1;
  const cx = dw / 2;
  const cy = dh / 2;
  const proj = new Float64Array(dh + 64);

  for (let deg = -6; deg <= 6; deg += 0.5) {
    proj.fill(0);
    const rad = (deg * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    for (let i = 0; i < darkPts.length; i += 1) {
      const p = darkPts[i];
      const ry = Math.round((p.y - cy) * cosA + (p.x - cx) * sinA + cy + 32);
      if (ry >= 0 && ry < proj.length) proj[ry] += 1;
    }
    let score = 0;
    for (let i = 1; i < proj.length; i += 1) {
      const diff = proj[i] - proj[i - 1];
      score += diff * diff;
    }
    if (score > bestScore) {
      bestScore = score;
      bestAngle = deg;
    }
  }

  return Math.abs(bestAngle) < 0.5 ? 0 : Math.round(bestAngle * 10) / 10;
}

/**
 * Applies grayscale, optional 3x3 denoise, horizontal-projection deskew,
 * and Otsu/manual binarization to an HTMLCanvasElement for sharp OCR recognition.
 */
export function preprocessCanvasForOcr(
  sourceCanvas: HTMLCanvasElement,
  options: PreprocessOptions
): { canvas: HTMLCanvasElement; skewAngleDeg: number } {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return { canvas: sourceCanvas, skewAngleDeg: 0 };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(sourceCanvas, 0, 0);

  let imgData = ctx.getImageData(0, 0, width, height);
  let gray: Uint8Array<ArrayBufferLike> = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    const p = i * 4;
    gray[i] = Math.round(imgData.data[p] * 0.299 + imgData.data[p + 1] * 0.587 + imgData.data[p + 2] * 0.114);
  }

  if (options.denoise && width * height <= 6_500_000) {
    gray = denoiseGrayscale3x3(gray, width, height);
  }

  const autoThresh = computeOtsuThreshold(gray);
  const thresh = options.threshold > 0 ? options.threshold : autoThresh;

  let skewAngleDeg = 0;
  if (options.deskew) {
    skewAngleDeg = estimateSkewAngleDeg(gray, width, height, thresh);
  }

  // Write grayscale / binarized back to `out`
  for (let i = 0; i < gray.length; i += 1) {
    const val = options.binarize ? (gray[i] >= thresh ? 255 : 0) : gray[i];
    const p = i * 4;
    imgData.data[p] = val;
    imgData.data[p + 1] = val;
    imgData.data[p + 2] = val;
    imgData.data[p + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  if (skewAngleDeg !== 0) {
    const rotated = document.createElement('canvas');
    rotated.width = width;
    rotated.height = height;
    const rctx = rotated.getContext('2d');
    if (rctx) {
      rctx.fillStyle = '#FFFFFF';
      rctx.fillRect(0, 0, width, height);
      rctx.translate(width / 2, height / 2);
      rctx.rotate((-skewAngleDeg * Math.PI) / 180);
      rctx.drawImage(out, -width / 2, -height / 2);
      out.width = 0;
      out.height = 0;
      return { canvas: rotated, skewAngleDeg };
    }
  }

  return { canvas: out, skewAngleDeg };
}

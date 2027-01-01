import {
  MEMORY_GUARD_PIXELS,
  type FaceRegionBox,
  type ScaleOption,
  type TargetDimensions,
  type TileRect,
} from './types';

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

/**
 * Compute adaptive tile size (in source pixels) based on available device memory
 * and whether the source or target exceeds ~16 MP.
 */
export function chooseAdaptiveTileSize(
  srcWidth: number,
  srcHeight: number,
  deviceMemoryGb?: number,
  isWebGpu = false
): number {
  const mem = typeof deviceMemoryGb === 'number' && deviceMemoryGb > 0 ? deviceMemoryGb : 4;
  const srcPixels = srcWidth * srcHeight;
  const huge = srcPixels > 4_000_000 || srcPixels * 16 > MEMORY_GUARD_PIXELS * 2;

  if (mem <= 2) return 64;
  if (huge) return isWebGpu ? 128 : 96;
  if (mem <= 4) return isWebGpu ? 128 : 96;
  if (mem >= 8 && isWebGpu) return 192;
  return 128;
}

/**
 * Build overlapping tile rectangles covering the full image with zero gaps.
 */
export function buildOverlappingTilePlan(
  width: number,
  height: number,
  tileSize: number,
  overlap: number
): TileRect[] {
  const safeTile = Math.max(32, Math.round(tileSize));
  const safeOverlap = Math.max(0, Math.min(Math.floor(safeTile / 3), Math.round(overlap)));
  const stride = Math.max(16, safeTile - safeOverlap);

  const xs: number[] = [];
  if (width <= safeTile) {
    xs.push(0);
  } else {
    for (let x = 0; x < width; x += stride) {
      if (x + safeTile >= width) {
        xs.push(Math.max(0, width - safeTile));
        break;
      }
      xs.push(x);
    }
  }

  const ys: number[] = [];
  if (height <= safeTile) {
    ys.push(0);
  } else {
    for (let y = 0; y < height; y += stride) {
      if (y + safeTile >= height) {
        ys.push(Math.max(0, height - safeTile));
        break;
      }
      ys.push(y);
    }
  }

  const tiles: TileRect[] = [];
  for (let yi = 0; yi < ys.length; yi++) {
    const y = ys[yi];
    const h = Math.min(safeTile, height - y);
    for (let xi = 0; xi < xs.length; xi++) {
      const x = xs[xi];
      const w = Math.min(safeTile, width - x);
      tiles.push({
        x,
        y,
        w,
        h,
        isLeft: xi === 0,
        isRight: xi === xs.length - 1,
        isTop: yi === 0,
        isBottom: yi === ys.length - 1,
      });
    }
  }
  return tiles;
}

/**
 * Raised-cosine feathered blending mask for seamless tile stitching.
 * Outer image borders stay at weight 1.0 so edge pixels never darken.
 */
export function buildFeatherWeightMap(
  tileW: number,
  tileH: number,
  overlapPx: number,
  tile: Pick<TileRect, 'isLeft' | 'isRight' | 'isTop' | 'isBottom'>
): Float32Array {
  const weights = new Float32Array(tileW * tileH);
  const ramp = Math.max(1, Math.round(overlapPx));

  const xW = new Float32Array(tileW);
  for (let x = 0; x < tileW; x++) {
    let w = 1;
    if (!tile.isLeft && x < ramp) {
      const t = (x + 0.5) / ramp;
      w = Math.min(w, 0.5 - 0.5 * Math.cos(Math.PI * t));
    }
    if (!tile.isRight && x >= tileW - ramp) {
      const dist = tileW - 1 - x;
      const t = (dist + 0.5) / ramp;
      w = Math.min(w, 0.5 - 0.5 * Math.cos(Math.PI * t));
    }
    xW[x] = Math.max(0.001, w);
  }

  for (let y = 0; y < tileH; y++) {
    let yW = 1;
    if (!tile.isTop && y < ramp) {
      const t = (y + 0.5) / ramp;
      yW = Math.min(yW, 0.5 - 0.5 * Math.cos(Math.PI * t));
    }
    if (!tile.isBottom && y >= tileH - ramp) {
      const dist = tileH - 1 - y;
      const t = (dist + 0.5) / ramp;
      yW = Math.min(yW, 0.5 - 0.5 * Math.cos(Math.PI * t));
    }
    const safeYW = Math.max(0.001, yW);
    const row = y * tileW;
    for (let x = 0; x < tileW; x++) {
      weights[row + x] = xW[x] * safeYW;
    }
  }

  return weights;
}

/**
 * Compute target output dimensions for 2x / 3x / 4x / custom long-edge target
 * (e.g. 4K = 3840px, 3000px). Flags ~16 MP memory guard threshold.
 */
export function computeTargetDimensions(
  srcW: number,
  srcH: number,
  scaleOpt: ScaleOption,
  customLongEdge = 3840,
  maxEdgeCap = 8192
): TargetDimensions {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const longEdge = Math.max(safeW, safeH);

  let desiredScale = 2;
  if (scaleOpt === '2x') desiredScale = 2;
  else if (scaleOpt === '3x') desiredScale = 3;
  else if (scaleOpt === '4x') desiredScale = 4;
  else desiredScale = Math.max(0.5, Math.min(6, Math.max(64, customLongEdge) / longEdge));

  let outW = Math.max(1, Math.round(safeW * desiredScale));
  let outH = Math.max(1, Math.round(safeH * desiredScale));
  let cappedByMemory = false;

  const outLong = Math.max(outW, outH);
  if (outLong > maxEdgeCap) {
    const capRatio = maxEdgeCap / outLong;
    outW = Math.max(1, Math.round(outW * capRatio));
    outH = Math.max(1, Math.round(outH * capRatio));
    cappedByMemory = true;
  }

  const exceeds16Mp = outW * outH > MEMORY_GUARD_PIXELS;
  const effectiveScale = Math.round((outW / safeW) * 100) / 100;

  return { width: outW, height: outH, effectiveScale, exceeds16Mp, cappedByMemory };
}

/**
 * Denoise-first pre-filter targeting JPEG 8x8 blocking & chroma ringing artifacts
 * while preserving crisp edges.
 */
export function applyDenoiseFirstFilter(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.65
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(srcRgba.length);
  const s = Math.max(0.1, Math.min(1, strength));
  const sigmaColor = 18 + s * 28;
  const invTwoSigma = 1 / (2 * sigmaColor * sigmaColor);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cIdx = (y * width + x) * 4;
      const cr = srcRgba[cIdx];
      const cg = srcRgba[cIdx + 1];
      const cb = srcRgba[cIdx + 2];
      const ca = srcRgba[cIdx + 3];

      let sumR = cr;
      let sumG = cg;
      let sumB = cb;
      let wSum = 1;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const nIdx = (ny * width + nx) * 4;
          const dr = srcRgba[nIdx] - cr;
          const dg = srcRgba[nIdx + 1] - cg;
          const db = srcRgba[nIdx + 2] - cb;
          // Higher tolerance on chroma differences suppresses JPEG rainbow noise
          const cDiff = (dr * dr + dg * dg + db * db) * 0.5;
          const w = Math.exp(-cDiff * invTwoSigma) * s;
          sumR += srcRgba[nIdx] * w;
          sumG += srcRgba[nIdx + 1] * w;
          sumB += srcRgba[nIdx + 2] * w;
          wSum += w;
        }
      }

      out[cIdx] = clampByte(Math.round(sumR / wSum));
      out[cIdx + 1] = clampByte(Math.round(sumG / wSum));
      out[cIdx + 2] = clampByte(Math.round(sumB / wSum));
      out[cIdx + 3] = ca;
    }
  }
  return out;
}

/**
 * Text/Document mode pre-sharpening + binarize-aware contrast enhancement
 * so tiny serif/Arabic strokes upscale crisply without smudging.
 */
export function applyTextDocumentPreprocess(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(srcRgba.length);

  // Measure quick average luminance for binarize-aware threshold detection
  let lumSum = 0;
  let colorDiffSum = 0;
  const total = width * height;
  const step = Math.max(1, Math.floor(total / 8000));
  let sampled = 0;
  for (let i = 0; i < total; i += step) {
    const idx = i * 4;
    const r = srcRgba[idx];
    const g = srcRgba[idx + 1];
    const b = srcRgba[idx + 2];
    lumSum += 0.299 * r + 0.587 * g + 0.114 * b;
    colorDiffSum += Math.max(r, g, b) - Math.min(r, g, b);
    sampled++;
  }
  const meanLum = sampled > 0 ? lumSum / sampled : 128;
  const isNearGrayscale = sampled > 0 && colorDiffSum / sampled < 22;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = srcRgba[idx];
      const g = srcRgba[idx + 1];
      const b = srcRgba[idx + 2];
      const a = srcRgba[idx + 3];

      // 4-neighbor high-pass luminance boost
      let avgL = 0;
      let count = 0;
      if (x > 0) {
        const i = idx - 4;
        avgL += 0.299 * srcRgba[i] + 0.587 * srcRgba[i + 1] + 0.114 * srcRgba[i + 2];
        count++;
      }
      if (x + 1 < width) {
        const i = idx + 4;
        avgL += 0.299 * srcRgba[i] + 0.587 * srcRgba[i + 1] + 0.114 * srcRgba[i + 2];
        count++;
      }
      if (y > 0) {
        const i = idx - width * 4;
        avgL += 0.299 * srcRgba[i] + 0.587 * srcRgba[i + 1] + 0.114 * srcRgba[i + 2];
        count++;
      }
      if (y + 1 < height) {
        const i = idx + width * 4;
        avgL += 0.299 * srcRgba[i] + 0.587 * srcRgba[i + 1] + 0.114 * srcRgba[i + 2];
        count++;
      }
      const curL = 0.299 * r + 0.587 * g + 0.114 * b;
      const hp = count > 0 ? curL - avgL / count : 0;
      const sharpen = Math.abs(hp) > 4 ? hp * 0.55 : 0;

      if (isNearGrayscale) {
        // Soft binarize-aware S-curve pushing paper to clean white and ink to rich dark
        const norm = Math.max(0, Math.min(1, (curL + sharpen) / 255));
        const pivot = Math.max(0.32, Math.min(0.72, meanLum / 255 - 0.08));
        const t = Math.max(0, Math.min(1, (norm - pivot) * 2.15 + 0.5));
        const crisp = clampByte(Math.round((t * t * (3 - 2 * t)) * 255));
        out[idx] = crisp;
        out[idx + 1] = crisp;
        out[idx + 2] = crisp;
      } else {
        out[idx] = clampByte(Math.round(r + sharpen));
        out[idx + 1] = clampByte(Math.round(g + sharpen));
        out[idx + 2] = clampByte(Math.round(b + sharpen));
      }
      out[idx + 3] = a;
    }
  }
  return out;
}

/**
 * Lightweight zero-dependency face-region locator for the "face region" zoom preview.
 * Uses native FaceDetector API when available, otherwise falls back to YCbCr skin-tone
 * centroid + portrait center heuristic.
 */
export async function detectFaceRegionPreview(
  sourceCanvas: HTMLCanvasElement,
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Promise<FaceRegionBox> {
  // Prefer native browser FaceDetector API when present
  try {
    const win = window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
        detect: (img: HTMLCanvasElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
      };
    };
    if (typeof win.FaceDetector === 'function') {
      const detector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      const faces = await detector.detect(sourceCanvas);
      if (faces.length > 0) {
        const bb = faces[0].boundingBox;
        const pad = Math.max(bb.width, bb.height) * 0.25;
        return {
          x: Math.max(0, bb.x - pad),
          y: Math.max(0, bb.y - pad),
          w: Math.min(width, bb.width + pad * 2),
          h: Math.min(height, bb.height + pad * 2),
          detected: true,
        };
      }
    }
  } catch {
    // Fallback to YCbCr heuristic
  }

  return detectSkinRegionHeuristic(rgba, width, height);
}

export function detectSkinRegionHeuristic(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): FaceRegionBox {
  const step = Math.max(1, Math.floor(Math.max(width, height) / 140));
  let sumX = 0;
  let sumY = 0;
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let count = 0;

  for (let y = 0; y < height * 0.78; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const yLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (yLum > 55 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173) {
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        count++;
      }
    }
  }

  const cropSize = Math.max(64, Math.round(Math.min(width, height) * 0.32));
  if (count >= 12 && maxX > minX && maxY > minY) {
    const cx = sumX / count;
    const cy = sumY / count;
    const boxSize = Math.max(cropSize, Math.min(Math.min(width, height) * 0.55, Math.max(maxX - minX, maxY - minY) * 1.15));
    return {
      x: Math.max(0, Math.min(width - boxSize, cx - boxSize / 2)),
      y: Math.max(0, Math.min(height - boxSize, cy - boxSize / 2)),
      w: Math.min(width, boxSize),
      h: Math.min(height, boxSize),
      detected: true,
    };
  }

  // Fallback: upper-center portrait crop
  return {
    x: Math.max(0, (width - cropSize) / 2),
    y: Math.max(0, height * 0.28 - cropSize / 2),
    w: Math.min(width, cropSize),
    h: Math.min(height, cropSize),
    detected: false,
  };
}

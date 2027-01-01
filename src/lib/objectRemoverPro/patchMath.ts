import type { CropRect, MaskBounds } from './types';

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

export function findMaskBoundsStrict(
  mask: Uint8Array,
  width: number,
  height: number
): MaskBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[row + x] > 127) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { minX, minY, maxX, maxY };
}

export function countMaskPixels(mask: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] > 127) count++;
  }
  return count;
}

/**
 * Computes a square-friendly context crop around the mask so large images
 * are inpainted with rich surrounding context at model resolution (512x512).
 */
export function computeContextCropBounds(
  bbox: MaskBounds,
  imgW: number,
  imgH: number,
  padRatio = 0.75,
  minCropSize = 256
): CropRect {
  const bw = Math.max(1, bbox.maxX - bbox.minX + 1);
  const bh = Math.max(1, bbox.maxY - bbox.minY + 1);
  const cx = (bbox.minX + bbox.maxX) / 2;
  const cy = (bbox.minY + bbox.maxY) / 2;

  const pad = Math.max(48, Math.round(Math.max(bw, bh) * padRatio));
  let side = Math.max(minCropSize, Math.max(bw, bh) + pad * 2);
  const maxSide = Math.max(imgW, imgH);
  side = Math.min(side, maxSide);

  let w = Math.min(imgW, side);
  let h = Math.min(imgH, side);

  // If one side was clamped by image edge, still expand the other to preserve context
  let x = Math.round(cx - w / 2);
  let y = Math.round(cy - h / 2);

  if (x < 0) x = 0;
  if (y < 0) y = 0;
  if (x + w > imgW) x = Math.max(0, imgW - w);
  if (y + h > imgH) y = Math.max(0, imgH - h);

  return { x, y, w, h };
}

/**
 * Dilates a binary mask by radius pixels using a separable box pass.
 */
export function dilateBinaryMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  const r = Math.max(0, Math.min(32, Math.round(radius)));
  if (r === 0) return mask.slice();

  const temp = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = 0; x <= Math.min(width - 1, r); x++) {
      if (mask[row + x] > 127) sum++;
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum > 0 ? 255 : 0;
      const outIdx = x - r;
      const inIdx = x + r + 1;
      if (outIdx >= 0 && mask[row + outIdx] > 127) sum--;
      if (inIdx < width && mask[row + inIdx] > 127) sum++;
    }
  }

  const out = new Uint8Array(mask.length);
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = 0; y <= Math.min(height - 1, r); y++) {
      if (temp[y * width + x] > 127) sum++;
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum > 0 ? 255 : 0;
      const outIdx = y - r;
      const inIdx = y + r + 1;
      if (outIdx >= 0 && temp[outIdx * width + x] > 127) sum--;
      if (inIdx < height && temp[inIdx * width + x] > 127) sum++;
    }
  }

  return out;
}

/**
 * Computes feathered alpha weights in [0, 1] using raised-cosine smoothing.
 * Pixels strictly outside the expanded+feathered zone stay at exactly 0.0
 * so untouched regions remain bit-for-bit identical.
 */
export function computeFeatheredBlendWeights(
  mask: Uint8Array,
  width: number,
  height: number,
  expandPx: number,
  featherPx: number
): Float32Array {
  const expanded = dilateBinaryMask(mask, width, height, expandPx);
  const f = Math.max(0, Math.min(24, Math.round(featherPx)));
  const out = new Float32Array(width * height);

  if (f === 0) {
    for (let i = 0; i < expanded.length; i++) {
      out[i] = expanded[i] > 127 ? 1 : 0;
    }
    return out;
  }

  // Approximate Euclidean distance to expanded mask edge via two separable passes on the soft band
  const soft = dilateBinaryMask(expanded, width, height, f);
  const horiz = new Float32Array(width * height);
  const inv = 1 / (f * 2 + 1);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = -f; x <= f; x++) {
      const cx = Math.max(0, Math.min(width - 1, x));
      sum += expanded[row + cx] > 127 ? 1 : 0;
    }
    for (let x = 0; x < width; x++) {
      horiz[row + x] = sum * inv;
      const left = Math.max(0, Math.min(width - 1, x - f));
      const right = Math.max(0, Math.min(width - 1, x + f + 1));
      sum += (expanded[row + right] > 127 ? 1 : 0) - (expanded[row + left] > 127 ? 1 : 0);
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -f; y <= f; y++) {
      const cy = Math.max(0, Math.min(height - 1, y));
      sum += horiz[cy * width + x];
    }
    for (let y = 0; y < height; y++) {
      const idx = y * width + x;
      if (expanded[idx] > 127) {
        out[idx] = 1;
      } else if (soft[idx] > 127) {
        const raw = Math.max(0, Math.min(1, sum * inv * 1.35));
        out[idx] = 0.5 - 0.5 * Math.cos(Math.PI * raw);
      } else {
        out[idx] = 0;
      }
      const top = Math.max(0, Math.min(height - 1, y - f));
      const bot = Math.max(0, Math.min(height - 1, y + f + 1));
      sum += horiz[bot * width + x] - horiz[top * width + x];
    }
  }

  return out;
}

/**
 * Estimates high-frequency luminance noise (grain) from a border ring right outside the mask.
 */
export function measureBoundaryNoiseStd(
  srcRgba: Uint8ClampedArray,
  mask: Uint8Array,
  width: number,
  height: number
): number {
  const outer = dilateBinaryMask(mask, width, height, 10);
  const inner = dilateBinaryMask(mask, width, height, 2);
  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      if (outer[i] > 127 && inner[i] === 0) {
        const p = i * 4;
        const pR = (i + 1) * 4;
        const pD = (i + width) * 4;
        const l0 = 0.299 * srcRgba[p] + 0.587 * srcRgba[p + 1] + 0.114 * srcRgba[p + 2];
        const l1 = 0.299 * srcRgba[pR] + 0.587 * srcRgba[pR + 1] + 0.114 * srcRgba[pR + 2];
        const l2 = 0.299 * srcRgba[pD] + 0.587 * srcRgba[pD + 1] + 0.114 * srcRgba[pD + 2];
        // Ignore strong structural edges while capturing realistic high-ISO grain
        const grad = Math.abs(l0 - l1) + Math.abs(l0 - l2);
        if (grad < 26) {
          const lap = l0 - 0.5 * (l1 + l2);
          sum += lap;
          sumSq += lap * lap;
          count++;
        }
      }
    }
  }

  if (count < 24) return 0;
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  return Math.min(8, Math.sqrt(variance) * 1.15);
}

/** Deterministic PRNG for reproducible grain matching */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Composites an inpainted patch onto the full image with feathered seams
 * and matched luminance grain so untouched pixels remain bit-for-bit identical.
 */
export function blendPatchWithGrainMatch(
  fullRgba: Uint8ClampedArray,
  patchRgba: Uint8ClampedArray,
  mask: Uint8Array,
  width: number,
  height: number,
  expandPx: number,
  featherPx: number,
  grainEnabled = true,
  seed = 1337
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(fullRgba.length);
  out.set(fullRgba);

  const weights = computeFeatheredBlendWeights(mask, width, height, expandPx, featherPx);
  const grainStd = grainEnabled ? measureBoundaryNoiseStd(fullRgba, mask, width, height) : 0;
  const rng = mulberry32(seed);

  for (let i = 0; i < weights.length; i++) {
    const w = weights[i];
    if (w <= 0) continue; // Bit-for-bit untouched pixel preservation
    const p = i * 4;
    const inv = 1 - w;
    let grain = 0;
    if (grainStd > 0.35 && w > 0.25) {
      // Triangular noise approximation to Gaussian
      grain = (rng() + rng() - 1) * grainStd * 1.65 * w;
    }
    out[p] = clampByte(Math.round(fullRgba[p] * inv + (patchRgba[p] + grain) * w));
    out[p + 1] = clampByte(Math.round(fullRgba[p + 1] * inv + (patchRgba[p + 1] + grain) * w));
    out[p + 2] = clampByte(Math.round(fullRgba[p + 2] * inv + (patchRgba[p + 2] + grain) * w));
    out[p + 3] = fullRgba[p + 3];
  }

  return out;
}

/**
 * Soft-edged clone-stamp / healing brush stroke.
 * When `healMode` is true, shifts copied patch luminance smoothly toward local neighborhood
 * mean so illumination mismatches blend invisibly.
 */
export function applyCloneStampDab(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  dstX: number,
  dstY: number,
  srcX: number,
  srcY: number,
  radius: number,
  hardness = 0.5,
  healMode = true
): void {
  const r = Math.max(2, Math.round(radius));
  const r2 = r * r;
  const inner = r * Math.max(0.1, Math.min(0.95, hardness));

  const minX = Math.max(0, Math.floor(dstX - r));
  const maxX = Math.min(width - 1, Math.ceil(dstX + r));
  const minY = Math.max(0, Math.floor(dstY - r));
  const maxY = Math.min(height - 1, Math.ceil(dstY + r));

  // Optional luminance/color offset for Heal mode measured on outer rim
  let offR = 0;
  let offG = 0;
  let offB = 0;
  if (healMode) {
    let sR = 0;
    let sG = 0;
    let sB = 0;
    let dR = 0;
    let dG = 0;
    let dB = 0;
    let count = 0;
    const samples = 16;
    for (let k = 0; k < samples; k++) {
      const ang = (Math.PI * 2 * k) / samples;
      const dx = Math.round(dstX + Math.cos(ang) * r);
      const dy = Math.round(dstY + Math.sin(ang) * r);
      const sx = Math.round(srcX + Math.cos(ang) * r);
      const sy = Math.round(srcY + Math.sin(ang) * r);
      if (dx >= 0 && dx < width && dy >= 0 && dy < height && sx >= 0 && sx < width && sy >= 0 && sy < height) {
        const di = (dy * width + dx) * 4;
        const si = (sy * width + sx) * 4;
        dR += rgba[di];
        dG += rgba[di + 1];
        dB += rgba[di + 2];
        sR += rgba[si];
        sG += rgba[si + 1];
        sB += rgba[si + 2];
        count++;
      }
    }
    if (count >= 4) {
      offR = (dR - sR) / count;
      offG = (dG - sG) / count;
      offB = (dB - sB) / count;
      // Gently clamp color shift to avoid blown highlights
      offR = Math.max(-55, Math.min(55, offR));
      offG = Math.max(-55, Math.min(55, offG));
      offB = Math.max(-55, Math.min(55, offB));
    }
  }

  for (let y = minY; y <= maxY; y++) {
    const dy = y - dstY;
    const sy = Math.round(srcY + dy);
    if (sy < 0 || sy >= height) continue;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - dstX;
      const dist2 = dx * dx + dy * dy;
      if (dist2 > r2) continue;
      const sx = Math.round(srcX + dx);
      if (sx < 0 || sx >= width) continue;

      const dist = Math.sqrt(dist2);
      let alpha = 1;
      if (dist > inner) {
        const t = Math.max(0, Math.min(1, (r - dist) / Math.max(0.5, r - inner)));
        alpha = t * t * (3 - 2 * t);
      }

      const di = (y * width + x) * 4;
      const si = (sy * width + sx) * 4;
      const inv = 1 - alpha;
      rgba[di] = clampByte(Math.round(rgba[di] * inv + (rgba[si] + offR) * alpha));
      rgba[di + 1] = clampByte(Math.round(rgba[di + 1] * inv + (rgba[si + 1] + offG) * alpha));
      rgba[di + 2] = clampByte(Math.round(rgba[di + 2] * inv + (rgba[si + 2] + offB) * alpha));
    }
  }
}

/**
 * Expands a detected face bounding box into a natural head + shoulders + upper-torso mask
 * so "Remove people in background" removes the person cleanly instead of just the face.
 */
export function buildPersonMaskFromFaceBox(
  box: { x: number; y: number; width: number; height: number },
  imgW: number,
  imgH: number
): Uint8Array {
  const mask = new Uint8Array(imgW * imgH);
  const fcx = box.x + box.width / 2;
  const fcy = box.y + box.height / 2;

  // Head ellipse (slightly padded around face box for hair)
  const headRx = box.width * 0.72;
  const headRy = box.height * 0.85;
  const headCy = fcy - box.height * 0.1;

  // Torso capsule descending below the face
  const torsoRx = box.width * 1.45;
  const torsoTop = box.y + box.height * 0.92;
  const torsoBot = Math.min(imgH - 1, box.y + box.height * 4.4);
  const torsoCy = (torsoTop + torsoBot) / 2;
  const torsoRy = Math.max(box.height, (torsoBot - torsoTop) * 0.56);

  const minX = Math.max(0, Math.floor(fcx - torsoRx));
  const maxX = Math.min(imgW - 1, Math.ceil(fcx + torsoRx));
  const minY = Math.max(0, Math.floor(headCy - headRy));
  const maxY = Math.min(imgH - 1, Math.ceil(torsoBot));

  for (let y = minY; y <= maxY; y++) {
    const row = y * imgW;
    const hDy = (y - headCy) / Math.max(1, headRy);
    const tDy = (y - torsoCy) / Math.max(1, torsoRy);
    for (let x = minX; x <= maxX; x++) {
      const hDx = (x - fcx) / Math.max(1, headRx);
      const tDx = (x - fcx) / Math.max(1, torsoRx);
      if (hDx * hDx + hDy * hDy <= 1 || (y >= torsoTop - box.height * 0.15 && tDx * tDx + tDy * tDy <= 1)) {
        mask[row + x] = 255;
      }
    }
  }

  return mask;
}

export function createCanvasThumbDataUrl(canvas: HTMLCanvasElement, maxEdge = 76): string {
  const scale = Math.min(1, maxEdge / Math.max(canvas.width || 1, canvas.height || 1));
  const w = Math.max(1, Math.round((canvas.width || 1) * scale));
  const h = Math.max(1, Math.round((canvas.height || 1) * scale));
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  if (ctx) ctx.drawImage(canvas, 0, 0, w, h);
  const url = tmp.toDataURL('image/jpeg', 0.72);
  tmp.width = 0;
  tmp.height = 0;
  return url;
}

export function createMaskThumbDataUrl(
  baseCanvas: HTMLCanvasElement,
  bbox: MaskBounds,
  maxEdge = 52
): string {
  const bw = Math.max(1, bbox.maxX - bbox.minX + 1);
  const bh = Math.max(1, bbox.maxY - bbox.minY + 1);
  const tmp = document.createElement('canvas');
  const scale = Math.min(1, maxEdge / Math.max(bw, bh));
  tmp.width = Math.max(16, Math.round(bw * scale));
  tmp.height = Math.max(16, Math.round(bh * scale));
  const ctx = tmp.getContext('2d');
  if (ctx) {
    ctx.drawImage(baseCanvas, bbox.minX, bbox.minY, bw, bh, 0, 0, tmp.width, tmp.height);
  }
  const url = tmp.toDataURL('image/jpeg', 0.72);
  tmp.width = 0;
  tmp.height = 0;
  return url;
}

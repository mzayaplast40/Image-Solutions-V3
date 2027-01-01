import type {
  ExportFormat,
  ExportScale,
  HairRefineOptions,
  RgbColor,
  StudioOutputOptions,
} from './types';

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

/**
 * Separable sliding-window morphological shift on alpha channel:
 * - shiftPx < 0 erodes (shrinks foreground mask inward to kill white/color halo)
 * - shiftPx > 0 dilates (expands foreground mask outward)
 */
export function shiftEdgeAlpha(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  shiftPx: number
): Uint8ClampedArray<ArrayBuffer> {
  const radius = Math.min(12, Math.abs(Math.round(shiftPx)));
  if (radius === 0 || width <= 0 || height <= 0) {
    return new Uint8ClampedArray(alpha);
  }
  const dilate = shiftPx > 0;
  const total = width * height;
  const temp = new Uint8ClampedArray(total);
  const out = new Uint8ClampedArray(total);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const start = Math.max(0, x - radius);
      const end = Math.min(width - 1, x + radius);
      let extreme = dilate ? 0 : 255;
      for (let k = start; k <= end; k++) {
        const val = alpha[rowOffset + k];
        if (dilate ? val > extreme : val < extreme) {
          extreme = val;
        }
      }
      temp[rowOffset + x] = extreme;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    const startY = Math.max(0, y - radius);
    const endY = Math.min(height - 1, y + radius);
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let extreme = dilate ? 0 : 255;
      for (let k = startY; k <= endY; k++) {
        const val = temp[k * width + x];
        if (dilate ? val > extreme : val < extreme) {
          extreme = val;
        }
      }
      out[rowOffset + x] = extreme;
    }
  }

  return out;
}

/**
 * Fast O(N) separable box filter over Float32Array using prefix sums.
 */
function boxFilterFloat(
  src: Float32Array,
  width: number,
  height: number,
  radius: number,
  dst?: Float32Array
): Float32Array {
  const total = width * height;
  const temp = new Float32Array(total);
  const out = dst ?? new Float32Array(total);
  const r = Math.max(1, Math.round(radius));

  // Horizontal
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    const initEnd = Math.min(width - 1, r);
    for (let x = 0; x <= initEnd; x++) sum += src[row + x];

    for (let x = 0; x < width; x++) {
      const left = x - r;
      const right = x + r;
      if (x > 0) {
        if (right < width) sum += src[row + right];
        if (left - 1 >= 0) sum -= src[row + left - 1];
      }
      const cStart = left < 0 ? 0 : left;
      const cEnd = right >= width ? width - 1 : right;
      temp[row + x] = sum / (cEnd - cStart + 1);
    }
  }

  // Vertical
  for (let x = 0; x < width; x++) {
    let sum = 0;
    const initEnd = Math.min(height - 1, r);
    for (let y = 0; y <= initEnd; y++) sum += temp[y * width + x];

    for (let y = 0; y < height; y++) {
      const top = y - r;
      const bot = y + r;
      if (y > 0) {
        if (bot < height) sum += temp[bot * width + x];
        if (top - 1 >= 0) sum -= temp[(top - 1) * width + x];
      }
      const cStart = top < 0 ? 0 : top;
      const cEnd = bot >= height ? height - 1 : bot;
      out[y * width + x] = sum / (cEnd - cStart + 1);
    }
  }

  return out;
}

/**
 * Derive a 3-state trimap from rough alpha:
 * 0 = definite background, 128 = unknown hair/edge band, 255 = definite foreground.
 */
export function computeTrimap(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  bandRadius = 4
): Uint8ClampedArray {
  const total = width * height;
  const trimap = new Uint8ClampedArray(total);
  const low = 18;
  const high = 238;

  const eroded = shiftEdgeAlpha(alpha, width, height, -Math.max(1, bandRadius));
  const dilated = shiftEdgeAlpha(alpha, width, height, Math.max(1, bandRadius));

  for (let i = 0; i < total; i++) {
    if (eroded[i] >= high) {
      trimap[i] = 255;
    } else if (dilated[i] <= low) {
      trimap[i] = 0;
    } else {
      trimap[i] = 128;
    }
  }
  return trimap;
}

/**
 * Trimap-aware fast guided filter for alpha matting at full resolution.
 * Preserves sharp hair/fur strands along the transition band while keeping
 * definite foreground/background clean and noise-free.
 */
export function refineAlphaGuidedFilter(
  srcRgba: Uint8ClampedArray,
  roughAlpha: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 3,
  eps = 0.0025
): Uint8ClampedArray<ArrayBuffer> {
  const total = width * height;
  if (total === 0) return new Uint8ClampedArray(0);

  const r = Math.max(1, Math.min(10, Math.round(radius)));
  const trimap = computeTrimap(roughAlpha, width, height, Math.max(2, r));

  // Normalize guidance luminance I and input matte p to [0, 1]
  const I = new Float32Array(total);
  const p = new Float32Array(total);
  const II = new Float32Array(total);
  const Ip = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const lum =
      (0.299 * srcRgba[idx] + 0.587 * srcRgba[idx + 1] + 0.114 * srcRgba[idx + 2]) / 255;
    const a = roughAlpha[i] / 255;
    I[i] = lum;
    p[i] = a;
    II[i] = lum * lum;
    Ip[i] = lum * a;
  }

  const meanI = boxFilterFloat(I, width, height, r);
  const meanP = boxFilterFloat(p, width, height, r);
  const meanII = boxFilterFloat(II, width, height, r);
  const meanIp = boxFilterFloat(Ip, width, height, r);

  const aBuf = new Float32Array(total);
  const bBuf = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const mI = meanI[i];
    const mP = meanP[i];
    const varI = Math.max(0, meanII[i] - mI * mI);
    const covIp = meanIp[i] - mI * mP;
    const ai = covIp / (varI + eps);
    aBuf[i] = ai;
    bBuf[i] = mP - ai * mI;
  }

  const meanA = boxFilterFloat(aBuf, width, height, r);
  const meanB = boxFilterFloat(bBuf, width, height, r);

  const out = new Uint8ClampedArray(total);
  for (let i = 0; i < total; i++) {
    const tri = trimap[i];
    if (tri === 0) {
      out[i] = roughAlpha[i] < 10 ? 0 : roughAlpha[i];
      continue;
    }
    if (tri === 255) {
      out[i] = roughAlpha[i] > 245 ? 255 : roughAlpha[i];
      continue;
    }
    const q = meanA[i] * I[i] + meanB[i];
    // Blend slightly with roughAlpha so ultra-thin strands remain stable
    const blended = q * 0.88 + p[i] * 0.12;
    out[i] = clampByte(Math.round(blended * 255));
  }

  return out;
}

/**
 * Separable feather blur applied purely to the alpha channel.
 */
export function featherAlphaBuffer(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  featherPx: number
): Uint8ClampedArray<ArrayBuffer> {
  const r = Math.round(featherPx);
  if (r <= 0 || width <= 0 || height <= 0) {
    return new Uint8ClampedArray(alpha);
  }
  const total = width * height;
  const f = new Float32Array(total);
  for (let i = 0; i < total; i++) f[i] = alpha[i];
  const blurred = boxFilterFloat(f, width, height, Math.min(10, r));
  const out = new Uint8ClampedArray(total);
  for (let i = 0; i < total; i++) {
    out[i] = clampByte(Math.round(blurred[i]));
  }
  return out;
}

/**
 * Color decontamination on semi-transparent edges to strip old background halo/spill.
 */
export function decontaminateEdgeColors(
  rgba: Uint8ClampedArray,
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  strengthPct: number
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgba);
  const strength = Math.max(0, Math.min(1, strengthPct / 100));
  if (strength <= 0.01) return out;

  // Estimate dominant removed-background color from confident background pixels
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const step = Math.max(1, Math.floor((width * height) / 12000));
  for (let i = 0; i < width * height; i += step) {
    if (alpha[i] <= 20) {
      const idx = i * 4;
      bgR += rgba[idx];
      bgG += rgba[idx + 1];
      bgB += rgba[idx + 2];
      bgCount++;
    }
  }
  if (bgCount < 8) return out;
  bgR /= bgCount;
  bgG /= bgCount;
  bgB /= bgCount;

  // Remove background bleed from partially transparent boundary pixels
  for (let i = 0; i < width * height; i++) {
    const aByte = alpha[i];
    if (aByte <= 8 || aByte >= 245) continue;
    const a = aByte / 255;
    const idx = i * 4;
    const invBg = 1 - a;
    const safeA = Math.max(0.18, a);
    const estR = (rgba[idx] - invBg * bgR) / safeA;
    const estG = (rgba[idx + 1] - invBg * bgG) / safeA;
    const estB = (rgba[idx + 2] - invBg * bgB) / safeA;
    const mix = strength * Math.min(1, (1 - a) * 1.45);
    out[idx] = clampByte(Math.round(rgba[idx] * (1 - mix) + estR * mix));
    out[idx + 1] = clampByte(Math.round(rgba[idx + 1] * (1 - mix) + estG * mix));
    out[idx + 2] = clampByte(Math.round(rgba[idx + 2] * (1 - mix) + estB * mix));
  }
  return out;
}

/**
 * Run the full Hair & Edge refinement pipeline on an alpha mask.
 */
export function runHairAndEdgePipeline(
  srcRgba: Uint8ClampedArray,
  baseAlpha: Uint8ClampedArray,
  width: number,
  height: number,
  options: HairRefineOptions
): { alpha: Uint8ClampedArray<ArrayBuffer>; rgba: Uint8ClampedArray<ArrayBuffer> } {
  let working: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(baseAlpha);

  if (options.alphaMatting) {
    working = refineAlphaGuidedFilter(
      srcRgba,
      working,
      width,
      height,
      options.mattingRadius,
      0.0022
    );
  }

  if (Math.round(options.shiftEdge) !== 0) {
    working = shiftEdgeAlpha(working, width, height, options.shiftEdge);
  }

  if (Math.round(options.feather) > 0) {
    working = featherAlphaBuffer(working, width, height, options.feather);
  }

  const dehaloed = decontaminateEdgeColors(srcRgba, working, width, height, options.dehalo);
  return { alpha: working, rgba: dehaloed };
}

/**
 * Sample average RGB color from a CSS hex string or linear gradient preset.
 */
export function parseHexColor(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 255,
      g: parseInt(clean[1] + clean[1], 16) || 255,
      b: parseInt(clean[2] + clean[2], 16) || 255,
    };
  }
  if (clean.length >= 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0,
    };
  }
  return { r: 245, g: 245, b: 245 };
}

export function sampleBackdropAverageColor(
  canvas: HTMLCanvasElement
): RgbColor {
  const w = Math.max(1, Math.min(32, canvas.width));
  const h = Math.max(1, Math.min(32, canvas.height));
  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { r: 240, g: 240, b: 245 };
  ctx.drawImage(canvas, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let r = 0;
  let g = 0;
  let b = 0;
  const count = w * h;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  return {
    r: Math.round(r / count),
    g: Math.round(g / count),
    b: Math.round(b / count),
  };
}

/**
 * Light-color harmonization: gently shifts foreground ambient temperature & edge rim
 * toward the replacement background color while keeping highlights and alpha intact.
 */
export function harmonizeForegroundRgba(
  rgba: Uint8ClampedArray,
  alpha: Uint8ClampedArray,
  targetRgb: RgbColor,
  strengthPct: number
): Uint8ClampedArray<ArrayBuffer> {
  const strength = Math.max(0, Math.min(1, strengthPct / 100));
  if (strength <= 0.01) return new Uint8ClampedArray(rgba);

  const out = new Uint8ClampedArray(rgba);
  const tLum = (0.299 * targetRgb.r + 0.587 * targetRgb.g + 0.114 * targetRgb.b) / 255;

  // Ambient gain ratio nudged toward background warmth/coolness
  const ambientWeight = strength * 0.28;
  const rimWeight = strength * 0.52;

  for (let i = 0; i < alpha.length; i++) {
    const aByte = alpha[i];
    if (aByte === 0) continue;
    const idx = i * 4;
    const a = aByte / 255;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    // Soft ambient tint matching backdrop color
    const tintR = r * (1 - ambientWeight) + (r * (targetRgb.r / 255) * 0.65 + targetRgb.r * 0.35) * ambientWeight;
    const tintG = g * (1 - ambientWeight) + (g * (targetRgb.g / 255) * 0.65 + targetRgb.g * 0.35) * ambientWeight;
    const tintB = b * (1 - ambientWeight) + (b * (targetRgb.b / 255) * 0.65 + targetRgb.b * 0.35) * ambientWeight;

    // Gentle exposure alignment (darker backdrops dim highlights slightly, bright lift mids)
    const expShift = 1 + (tLum - lum) * strength * 0.14;
    let nr = tintR * expShift;
    let ng = tintG * expShift;
    let nb = tintB * expShift;

    // Extra rim-light wrap on semi-transparent boundary pixels
    if (a < 0.94) {
      const edge = (1 - a) * rimWeight;
      nr = nr * (1 - edge) + targetRgb.r * edge;
      ng = ng * (1 - edge) + targetRgb.g * edge;
      nb = nb * (1 - edge) + targetRgb.b * edge;
    }

    out[idx] = clampByte(Math.round(nr));
    out[idx + 1] = clampByte(Math.round(ng));
    out[idx + 2] = clampByte(Math.round(nb));
    out[idx + 3] = aByte;
  }

  return out;
}

export interface SubjectBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  footCenterX: number;
  footWidth: number;
  found: boolean;
}

/**
 * Compute foreground bounding box and weighted foot/base contact zone for shadow placement.
 */
export function computeSubjectFootBounds(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 80
): SubjectBounds {
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (alpha[row + x] >= threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      minX: 0,
      maxX: width - 1,
      minY: 0,
      maxY: height - 1,
      footCenterX: width / 2,
      footWidth: width * 0.45,
      found: false,
    };
  }

  // Analyze bottom 14% of foreground box for grounded contact footprint
  const boxH = Math.max(1, maxY - minY);
  const footTop = Math.max(minY, Math.floor(maxY - boxH * 0.14));
  let fMinX = width;
  let fMaxX = -1;
  let sumX = 0;
  let count = 0;

  for (let y = footTop; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      if (alpha[row + x] >= threshold) {
        if (x < fMinX) fMinX = x;
        if (x > fMaxX) fMaxX = x;
        sumX += x;
        count++;
      }
    }
  }

  const footCenterX = count > 0 ? sumX / count : (minX + maxX) / 2;
  const rawFootWidth = fMaxX >= fMinX ? fMaxX - fMinX : (maxX - minX) * 0.6;
  const footWidth = Math.max(width * 0.12, Math.min(width * 0.92, rawFootWidth * 1.08));

  return { minX, maxX, minY, maxY, footCenterX, footWidth, found: true };
}

/**
 * Draw an automatic soft elliptical contact shadow under the subject base.
 */
export function drawAutoContactShadow(
  ctx: CanvasRenderingContext2D,
  bounds: SubjectBounds,
  width: number,
  height: number,
  opacityPct: number,
  blurPx: number
): void {
  if (!bounds.found || opacityPct <= 1) return;
  const alpha = Math.max(0.02, Math.min(0.85, opacityPct / 100));
  const rx = bounds.footWidth * 0.54;
  const ry = Math.max(height * 0.018, Math.min(height * 0.065, bounds.footWidth * 0.1));
  const cy = Math.min(height - ry * 0.35, bounds.maxY - ry * 0.18);
  const cx = bounds.footCenterX;

  ctx.save();
  ctx.filter = blurPx > 0 ? `blur(${Math.max(2, Math.round(blurPx * 0.6))}px)` : 'none';
  const grad = ctx.createRadialGradient(cx, cy, ry * 0.15, cx, cy, Math.max(rx, ry));
  grad.addColorStop(0, `rgba(10, 12, 18, ${alpha.toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(10, 12, 18, ${(alpha * 0.42).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(10, 12, 18, 0)');

  ctx.translate(cx, cy);
  ctx.scale(1, Math.max(0.14, ry / Math.max(1, rx)));
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Tight ambient occlusion crease right where the subject touches the surface
  ctx.save();
  ctx.filter = `blur(${Math.max(1, Math.round(blurPx * 0.22))}px)`;
  const coreAlpha = Math.min(0.75, alpha * 0.72);
  const coreRx = rx * 0.68;
  const coreRy = ry * 0.38;
  ctx.translate(cx, Math.min(height - 2, bounds.maxY - 1));
  ctx.scale(1, Math.max(0.12, coreRy / Math.max(1, coreRx)));
  ctx.beginPath();
  ctx.arc(0, 0, coreRx, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(6, 8, 12, ${coreAlpha.toFixed(3)})`;
  ctx.fill();
  ctx.restore();
}

/**
 * Convert alpha array to grayscale ImageData for mask-only PNG export.
 */
export function buildMaskOnlyImageData(
  alpha: Uint8ClampedArray,
  width: number,
  height: number
): ImageData {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < alpha.length; i++) {
    const v = alpha[i];
    const idx = i * 4;
    out[idx] = v;
    out[idx + 1] = v;
    out[idx + 2] = v;
    out[idx + 3] = 255;
  }
  return new ImageData(out, width, height);
}

/**
 * Draw CSS-style blurred original photo backdrop with cover scaling (portrait bokeh).
 */
export function drawBlurredOriginalBackdrop(
  ctx: CanvasRenderingContext2D,
  originalCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  blurPx: number
): void {
  const pad = Math.max(8, Math.round(blurPx * 1.4));
  ctx.save();
  ctx.filter = `blur(${Math.max(2, Math.round(blurPx))}px) saturate(1.08)`;
  ctx.drawImage(originalCanvas, -pad, -pad, width + pad * 2, height + pad * 2);
  ctx.restore();
}

export interface StudioExportRequest {
  sourceCanvas: HTMLCanvasElement;
  foregroundCanvas: HTMLCanvasElement;
  alpha: Uint8ClampedArray;
  width: number;
  height: number;
  bgCanvas: HTMLCanvasElement | null;
  format: ExportFormat;
  scale: ExportScale;
  studioOptions: StudioOutputOptions;
  dropShadow: {
    enabled: boolean;
    blur: number;
    offsetX: number;
    offsetY: number;
    opacity: number;
  };
  quality?: number;
  jpgFallbackColor?: string;
}

/**
 * Render and export the final cutout at 1x–4x resolution as PNG, WebP, JPG, or Mask-only PNG.
 */
export async function exportCutoutBlob(req: StudioExportRequest): Promise<Blob> {
  const {
    alpha,
    width,
    height,
    foregroundCanvas,
    bgCanvas,
    format,
    scale,
    studioOptions,
    dropShadow,
    quality = 0.94,
    jpgFallbackColor = '#ffffff',
  } = req;

  // Guard extreme browser canvas memory limits (~16M px soft cap per dimension <= 12288)
  const maxDim = Math.max(width, height);
  const safeScale =
    maxDim * scale > 10240 ? Math.max(1, 10240 / maxDim) : scale;
  const outW = Math.max(1, Math.round(width * safeScale));
  const outH = Math.max(1, Math.round(height * safeScale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for export.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (format === 'mask') {
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = width;
    maskCanvas.height = height;
    const mCtx = maskCanvas.getContext('2d');
    if (!mCtx) throw new Error('Could not create mask canvas.');
    mCtx.putImageData(buildMaskOnlyImageData(alpha, width, height), 0, 0);
    ctx.drawImage(maskCanvas, 0, 0, outW, outH);
  } else {
    if (bgCanvas) {
      ctx.drawImage(bgCanvas, 0, 0, outW, outH);
    } else if (format === 'jpg') {
      ctx.fillStyle = jpgFallbackColor;
      ctx.fillRect(0, 0, outW, outH);
    }

    if (studioOptions.contactShadow) {
      ctx.save();
      ctx.scale(outW / width, outH / height);
      const bounds = computeSubjectFootBounds(alpha, width, height);
      drawAutoContactShadow(
        ctx,
        bounds,
        width,
        height,
        studioOptions.contactShadowOpacity,
        studioOptions.contactShadowBlur
      );
      ctx.restore();
    }

    ctx.save();
    if (dropShadow.enabled) {
      const s = outW / width;
      ctx.shadowColor = `rgba(0, 0, 0, ${Math.max(0, Math.min(1, dropShadow.opacity / 100))})`;
      ctx.shadowBlur = Math.max(0, dropShadow.blur * s);
      ctx.shadowOffsetX = dropShadow.offsetX * s;
      ctx.shadowOffsetY = dropShadow.offsetY * s;
    }
    ctx.drawImage(foregroundCanvas, 0, 0, outW, outH);
    ctx.restore();
  }

  const mime =
    format === 'webp'
      ? 'image/webp'
      : format === 'jpg'
      ? 'image/jpeg'
      : 'image/png';

  const blob = await new Promise<Blob | null>((resolve) =>
    outCanvas.toBlob((b) => resolve(b), mime, mime === 'image/png' ? undefined : quality)
  );

  // Release canvas memory promptly
  outCanvas.width = 0;
  outCanvas.height = 0;

  if (!blob) {
    throw new Error(`Export failed for format ${format}.`);
  }
  return blob;
}

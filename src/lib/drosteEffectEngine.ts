/**
 * Exact Pixel Sampling Droste Effect (Picture-in-Picture) Engine.
 * 100% browser-local — directly inverse-samples the untouched original source
 * image for every recursive level (never shrinks the previous canvas),
 * keeping sharp detail down to the smallest nested frame.
 */

export type DrosteEffectBlendMode = 'above' | 'behind';
export type DrosteEffectAA = 1 | 2 | 3;

export interface DrosteEffectConfig {
  /** Nested copy scale percentage per level (10..90). */
  scalePct: number;
  /** Horizontal recursion anchor center X percentage (0..100). */
  centerX: number;
  /** Vertical recursion anchor center Y percentage (0..100). */
  centerY: number;
  /** Rotation per recursive level in degrees (-180..180). */
  rotationDeg: number;
  /** 'above' puts nested copies on top; 'behind' reveals them inside PNG alpha holes. */
  blendMode: DrosteEffectBlendMode;
  /** Supersampled anti-aliasing factor: 1x, 2x, or 3x. */
  antiAliasing: DrosteEffectAA;
  /** Preserve alpha transparency on uncovered areas (PNG output). */
  preserveTransparency: boolean;
  /** Background color used when preserveTransparency is false. */
  bgColor: string;
}

export const DEFAULT_DROSTE_EFFECT_CONFIG: DrosteEffectConfig = {
  scalePct: 62,
  centerX: 50,
  centerY: 50,
  rotationDeg: 0,
  blendMode: 'above',
  antiAliasing: 2,
  preserveTransparency: true,
  bgColor: '#0F172A',
};

export interface DrosteRenderStats {
  width: number;
  height: number;
  maxDepthUsed: number;
  renderMs: number;
  hasTransparency: boolean;
}

export function clampDrosteEffectConfig(config: DrosteEffectConfig): DrosteEffectConfig {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const aa: DrosteEffectAA =
    config.antiAliasing === 3 ? 3 : config.antiAliasing === 2 ? 2 : 1;
  return {
    scalePct: clamp(Math.round(config.scalePct), 10, 90),
    centerX: clamp(Math.round(config.centerX * 10) / 10, 0, 100),
    centerY: clamp(Math.round(config.centerY * 10) / 10, 0, 100),
    rotationDeg: clamp(Math.round(config.rotationDeg), -180, 180),
    blendMode: config.blendMode === 'behind' ? 'behind' : 'above',
    antiAliasing: aa,
    preserveTransparency: Boolean(config.preserveTransparency),
    bgColor: /^#[0-9a-fA-F]{6}$/.test(config.bgColor) ? config.bgColor : '#0F172A',
  };
}

/**
 * Pure helper computing max effective recursive depth until a nested copy
 * shrinks below ~1px on its shorter edge (hard-capped at 28 levels for safety).
 */
export function computeMaxDrosteDepth(width: number, height: number, scalePct: number): number {
  const s = Math.max(0.1, Math.min(0.9, scalePct / 100));
  const minDim = Math.max(1, Math.min(width, height));
  const theoretical = Math.ceil(Math.log(1 / minDim) / Math.log(s));
  return Math.max(1, Math.min(28, theoretical));
}

/**
 * Pure inverse transform helper: maps an output pixel (px, py) directly into
 * source pixel coordinates (sx, sy) for recursive level k >= 0.
 */
export function inverseMapDrosteLevel(
  px: number,
  py: number,
  cx: number,
  cy: number,
  scaleRatio: number,
  rotRad: number,
  level: number
): { sx: number; sy: number } {
  if (level === 0) return { sx: px, sy: py };
  const invScale = Math.pow(scaleRatio, -level);
  const angle = -level * rotRad;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const dx = px - cx;
  const dy = py - cy;
  return {
    sx: cx + invScale * (dx * cosA - dy * sinA),
    sy: cy + invScale * (dx * sinA + dy * cosA),
  };
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '0F172A';
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function detectImageTransparency(
  data: Uint8ClampedArray,
  width: number,
  height: number
): boolean {
  const total = width * height;
  if (total === 0) return false;
  const step = Math.max(1, Math.floor(total / 2500));
  let count = 0;
  for (let i = 0; i < total; i += step) {
    if (data[i * 4 + 3] < 245) {
      count++;
      if (count >= 6) return true;
    }
  }
  return false;
}

/**
 * Alpha-weighted bilinear interpolation directly on the untouched original
 * image buffer to eliminate dark fringes around transparent PNG cutouts.
 */
function sampleBilinearDirect(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sx: number,
  sy: number,
  out: Float64Array
): boolean {
  if (sx < 0 || sy < 0 || sx > width || sy > height) {
    return false;
  }

  // Convert continuous [0, width] pixel-box coord to discrete texel center coord [0, width-1]
  const tx = Math.max(0, Math.min(width - 1, sx - 0.5));
  const ty = Math.max(0, Math.min(height - 1, sy - 0.5));
  const x0 = Math.floor(tx);
  const y0 = Math.floor(ty);
  const x1 = x0 < width - 1 ? x0 + 1 : x0;
  const y1 = y0 < height - 1 ? y0 + 1 : y0;
  const fx = tx - x0;
  const fy = ty - y0;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const i00 = (y0 * width + x0) * 4;
  const i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4;
  const i11 = (y1 * width + x1) * 4;

  const a00 = data[i00 + 3] / 255;
  const a10 = data[i10 + 3] / 255;
  const a01 = data[i01 + 3] / 255;
  const a11 = data[i11 + 3] / 255;

  const aRaw = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
  const a = aRaw;
  out[3] = a;
  if (a < 1e-4) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    return true;
  }

  out[0] =
    (data[i00] * a00 * w00 +
      data[i10] * a10 * w10 +
      data[i01] * a01 * w01 +
      data[i11] * a11 * w11) /
    aRaw;
  out[1] =
    (data[i00 + 1] * a00 * w00 +
      data[i10 + 1] * a10 * w10 +
      data[i01 + 1] * a01 * w01 +
      data[i11 + 1] * a11 * w11) /
    aRaw;
  out[2] =
    (data[i00 + 2] * a00 * w00 +
      data[i10 + 2] * a10 * w10 +
      data[i01 + 2] * a01 * w01 +
      data[i11 + 2] * a11 * w11) /
    aRaw;
  return true;
}

/**
 * Pure RGBA buffer renderer (runs cleanly in both Browser and Node tests).
 */
export function renderDrosteEffectBuffer(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  config: DrosteEffectConfig,
  aaOverride?: DrosteEffectAA
): { pixels: Uint8ClampedArray<ArrayBuffer>; maxDepthUsed: number; hasTransparency: boolean } {
  const safe = clampDrosteEffectConfig(config);
  const aa: DrosteEffectAA = aaOverride ?? safe.antiAliasing;
  const dst = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  if (width <= 0 || height <= 0) {
    return { pixels: dst, maxDepthUsed: 0, hasTransparency: false };
  }

  const hasTransparency = detectImageTransparency(srcData, width, height);
  const scaleRatio = safe.scalePct / 100;
  const invScale = 1 / scaleRatio;
  const rotRad = (safe.rotationDeg * Math.PI) / 180;
  const cosNeg = Math.cos(-rotRad);
  const sinNeg = Math.sin(-rotRad);

  const cx = (safe.centerX / 100) * width;
  const cy = (safe.centerY / 100) * height;
  const maxDepth = computeMaxDrosteDepth(width, height, safe.scalePct);
  const isBehind = safe.blendMode === 'behind';

  const samples = aa * aa;
  const invAa = 1 / aa;
  const tmpSample = new Float64Array(4);

  // Per-sample scratch arrays for 'above' back-to-front compositing
  const hitR = new Float64Array(maxDepth + 1);
  const hitG = new Float64Array(maxDepth + 1);
  const hitB = new Float64Array(maxDepth + 1);
  const hitA = new Float64Array(maxDepth + 1);

  const [bgR, bgG, bgB] = hexToRgbTuple(safe.bgColor);
  const fillBg = !safe.preserveTransparency;

  // Quick check: maximum distance from center defines when inverse coord leaves canvas forever
  const maxHalfX = Math.max(cx, width - cx);
  const maxHalfY = Math.max(cy, height - cy);
  const maxBoundRadius = Math.hypot(maxHalfX, maxHalfY) + 2;

  let maxDepthUsed = 0;

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let syi = 0; syi < aa; syi++) {
        const subY = py + (syi + 0.5) * invAa;
        const baseDy = subY - cy;

        for (let sxi = 0; sxi < aa; sxi++) {
          const subX = px + (sxi + 0.5) * invAa;
          const baseDx = subX - cx;

          let pr = 0;
          let pg = 0;
          let pb = 0;
          let pa = 0;

          if (isBehind) {
            // BEHIND MODE: level 0 (original) stays on TOP; each smaller copy k=1,2,...
            // shines through transparent holes inside levels above it.
            let dx = baseDx;
            let dy = baseDy;
            for (let k = 0; k <= maxDepth; k++) {
              const sx = cx + dx;
              const sy = cy + dy;
              if (sampleBilinearDirect(srcData, width, height, sx, sy, tmpSample)) {
                const srcA = tmpSample[3];
                if (srcA > 0.001) {
                  const w = srcA * (1 - pa);
                  pr += tmpSample[0] * w;
                  pg += tmpSample[1] * w;
                  pb += tmpSample[2] * w;
                  pa += w;
                  if (k > maxDepthUsed) maxDepthUsed = k;
                  if (pa >= 0.996) break;
                }
              } else {
                // Once outside the outer bounding circle, further inverse scaling only goes further out
                if (dx * dx + dy * dy > maxBoundRadius * maxBoundRadius) break;
              }
              // Advance inverse transform directly from original space
              const ndx = invScale * (dx * cosNeg - dy * sinNeg);
              const ndy = invScale * (dx * sinNeg + dy * cosNeg);
              dx = ndx;
              dy = ndy;
            }
          } else {
            // ABOVE MODE: smallest nested copy (highest k) sits on TOP of larger copies beneath it.
            // Collect exact hits directly from original image, then blend top-down until opaque.
            let dx = baseDx;
            let dy = baseDy;
            let hitCount = 0;
            for (let k = 0; k <= maxDepth; k++) {
              const sx = cx + dx;
              const sy = cy + dy;
              if (sampleBilinearDirect(srcData, width, height, sx, sy, tmpSample)) {
                if (tmpSample[3] > 0.001) {
                  hitR[hitCount] = tmpSample[0];
                  hitG[hitCount] = tmpSample[1];
                  hitB[hitCount] = tmpSample[2];
                  hitA[hitCount] = tmpSample[3];
                  hitCount++;
                  if (k > maxDepthUsed) maxDepthUsed = k;
                }
              } else if (dx * dx + dy * dy > maxBoundRadius * maxBoundRadius) {
                break;
              }
              const ndx = invScale * (dx * cosNeg - dy * sinNeg);
              const ndy = invScale * (dx * sinNeg + dy * cosNeg);
              dx = ndx;
              dy = ndy;
            }

            // Composite top-down from smallest (last hit) down to largest (first hit)
            for (let h = hitCount - 1; h >= 0; h--) {
              const srcA = hitA[h];
              const w = srcA * (1 - pa);
              pr += hitR[h] * w;
              pg += hitG[h] * w;
              pb += hitB[h] * w;
              pa += w;
              if (pa >= 0.996) break;
            }
          }

          if (fillBg) {
            const wBg = 1 - pa;
            pr += bgR * wBg;
            pg += bgG * wBg;
            pb += bgB * wBg;
            pa = 1;
          }

          accR += pr;
          accG += pg;
          accB += pb;
          accA += pa;
        }
      }

      const idx = (py * width + px) * 4;
      const finalA = accA / samples;
      dst[idx + 3] = Math.round(Math.max(0, Math.min(255, finalA * 255)));
      if (accA > 1e-5) {
        dst[idx] = Math.round(Math.max(0, Math.min(255, accR / accA)));
        dst[idx + 1] = Math.round(Math.max(0, Math.min(255, accG / accA)));
        dst[idx + 2] = Math.round(Math.max(0, Math.min(255, accB / accA)));
      }
    }
  }

  return { pixels: dst, maxDepthUsed, hasTransparency };
}

/**
 * Browser canvas wrapper returning rendered output canvas + stats.
 */
export function renderDrosteEffectCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  config: DrosteEffectConfig,
  options?: { maxDim?: number; aaOverride?: DrosteEffectAA }
): { canvas: HTMLCanvasElement; stats: DrosteRenderStats } {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  let targetW = Math.max(1, srcW);
  let targetH = Math.max(1, srcH);
  const maxDim = options?.maxDim ?? 2400;
  if (Math.max(targetW, targetH) > maxDim) {
    const scale = maxDim / Math.max(targetW, targetH);
    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));
  }

  const work = document.createElement('canvas');
  work.width = targetW;
  work.height = targetH;
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) {
    return {
      canvas: work,
      stats: { width: targetW, height: targetH, maxDepthUsed: 0, renderMs: 0, hasTransparency: false },
    };
  }
  wCtx.drawImage(source, 0, 0, targetW, targetH);
  const srcImg = wCtx.getImageData(0, 0, targetW, targetH);

  const result = renderDrosteEffectBuffer(
    srcImg.data,
    targetW,
    targetH,
    config,
    options?.aaOverride
  );
  wCtx.putImageData(new ImageData(result.pixels, targetW, targetH), 0, 0);

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    canvas: work,
    stats: {
      width: targetW,
      height: targetH,
      maxDepthUsed: result.maxDepthUsed,
      renderMs: Math.max(1, Math.round(t1 - t0)),
      hasTransparency: result.hasTransparency,
    },
  };
}

/**
 * Generates a built-in PNG hollow frame demo canvas with a genuinely transparent
 * window cutout so users can test 'behind' mode in one click.
 */
export function generateHollowFrameDemoCanvas(size = 800): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.clearRect(0, 0, size, size);

  // Outer vibrant metallic frame
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#1E1B4B');
  grad.addColorStop(0.5, '#7E22CE');
  grad.addColorStop(1, '#EC4899');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle decorative inner bevel lines
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(4, size * 0.012);
  ctx.strokeRect(size * 0.04, size * 0.04, size * 0.92, size * 0.92);

  // Corner gold accents
  ctx.fillStyle = 'rgba(253,224,71,0.85)';
  const d = size * 0.045;
  for (const [x, y] of [
    [d, d],
    [size - d, d],
    [d, size - d],
    [size - d, size - d],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, size * 0.016, 0, Math.PI * 2);
    ctx.fill();
  }

  // Punch a crisp transparent rounded window right through the middle!
  const pad = size * 0.14;
  const r = size * 0.05;
  const wx = pad;
  const wy = pad;
  const ww = size - pad * 2;
  const wh = size - pad * 2;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(wx + r, wy);
  ctx.lineTo(wx + ww - r, wy);
  ctx.quadraticCurveTo(wx + ww, wy, wx + ww, wy + r);
  ctx.lineTo(wx + ww, wy + wh - r);
  ctx.quadraticCurveTo(wx + ww, wy + wh, wx + ww - r, wy + wh);
  ctx.lineTo(wx + r, wy + wh);
  ctx.quadraticCurveTo(wx, wy + wh, wx, wy + wh - r);
  ctx.lineTo(wx, wy + r);
  ctx.quadraticCurveTo(wx, wy, wx + r, wy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Thin crisp inner lip border around the transparent cutout
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(3, size * 0.008);
  ctx.beginPath();
  ctx.moveTo(wx + r, wy);
  ctx.lineTo(wx + ww - r, wy);
  ctx.quadraticCurveTo(wx + ww, wy, wx + ww, wy + r);
  ctx.lineTo(wx + ww, wy + wh - r);
  ctx.quadraticCurveTo(wx + ww, wy + wh, wx + ww - r, wy + wh);
  ctx.lineTo(wx + r, wy + wh);
  ctx.quadraticCurveTo(wx, wy + wh, wx, wy + wh - r);
  ctx.lineTo(wx, wy + r);
  ctx.quadraticCurveTo(wx, wy, wx + r, wy);
  ctx.closePath();
  ctx.stroke();

  return c;
}

/**
 * Generates a built-in geometric poster demo canvas ideal for testing 'above' mode.
 */
export function generateNestedPosterDemoCanvas(size = 800): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0EA5E9');
  grad.addColorStop(0.5, '#6366F1');
  grad.addColorStop(1, '#EC4899');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Crisp polaroid-style inner card
  const m = size * 0.08;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(m, m, size - m * 2, size - m * 2);

  // Vivid inner scene
  const inner = size * 0.14;
  const sg = ctx.createRadialGradient(
    size * 0.5,
    size * 0.42,
    size * 0.05,
    size * 0.5,
    size * 0.5,
    size * 0.45
  );
  sg.addColorStop(0, '#FDE047');
  sg.addColorStop(0.45, '#F97316');
  sg.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = sg;
  ctx.fillRect(inner, inner, size - inner * 2, size - inner * 2);

  // Minimal geometric mountain silhouettes
  ctx.fillStyle = 'rgba(15,23,42,0.75)';
  ctx.beginPath();
  ctx.moveTo(inner, size - inner);
  ctx.lineTo(size * 0.36, size * 0.52);
  ctx.lineTo(size * 0.58, size * 0.72);
  ctx.lineTo(size * 0.74, size * 0.58);
  ctx.lineTo(size - inner, size - inner);
  ctx.closePath();
  ctx.fill();

  return c;
}

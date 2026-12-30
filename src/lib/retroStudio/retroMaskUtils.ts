import {
  DEFAULT_BG_REMOVER_SETTINGS,
  segmentForegroundMask,
} from '../aiBgRemoverEngine.ts';
import type { RetroAspectPreset } from './retroTypes.ts';

/**
 * Reuses the app's existing AI foreground segmentation module read-only to compute
 * an effect mask targeting either the foreground subject or background.
 */
export function computeSubjectEffectMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  invertForBackground: boolean
): Uint8ClampedArray {
  const seg = segmentForegroundMask(rgba, width, height, {
    ...DEFAULT_BG_REMOVER_SETTINGS,
    sensitivity: 46,
    edgeSmoothness: 3,
  });
  const mask = new Uint8ClampedArray(width * height);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = invertForBackground ? 255 - seg.alpha[i] : seg.alpha[i];
  }
  return mask;
}

/**
 * Paints effect strength (255 = effect on, 0 = original photo) onto a brush layer mask.
 */
export function paintRetroBrushMask(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radiusPx: number,
  applyEffect: boolean
): void {
  const r = Math.max(2, Math.round(radiusPx));
  const rSq = r * r;
  const val = applyEffect ? 255 : 0;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(height - 1, Math.ceil(cy + r));

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const row = y * width;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= rSq) {
        mask[row + x] = val;
      }
    }
  }
}

export function resolveAspectCanvasDimensions(
  srcW: number,
  srcH: number,
  preset: RetroAspectPreset,
  maxSide = 1080
): { width: number; height: number } {
  const safeW = Math.max(64, srcW);
  const safeH = Math.max(64, srcH);

  if (preset === '1:1') {
    const s = Math.min(maxSide, Math.max(480, Math.min(safeW, safeH)));
    return { width: s, height: s };
  }
  if (preset === '4:5') {
    const h = Math.min(maxSide, Math.max(600, safeH));
    return { width: Math.round((h * 4) / 5), height: h };
  }
  if (preset === '9:16') {
    const h = Math.min(maxSide, Math.max(640, safeH));
    return { width: Math.round((h * 9) / 16), height: h };
  }

  const scale = Math.min(1, maxSide / Math.max(safeW, safeH));
  return {
    width: Math.max(64, Math.round(safeW * scale)),
    height: Math.max(64, Math.round(safeH * scale)),
  };
}

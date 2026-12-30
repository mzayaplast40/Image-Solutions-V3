import {
  DEFAULT_BG_REMOVER_SETTINGS,
  applyMatteAndDecontaminate,
  segmentForegroundMask,
  type BgRemoverSettings,
} from '../aiBgRemoverEngine.ts';

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Runs the app's existing AI foreground segmentation module read-only to compute a soft alpha matte.
 */
export function computeAiCutoutAlpha(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  overrides?: Partial<BgRemoverSettings>
): Uint8ClampedArray {
  const settings: BgRemoverSettings = {
    ...DEFAULT_BG_REMOVER_SETTINGS,
    ...overrides,
  };
  const result = segmentForegroundMask(rgba, width, height, settings);
  return result.alpha;
}

/**
 * Applies base alpha + manual Keep (+1) / Erase (-1) user mask + edge halo decontamination
 * using the existing exported matte module read-only.
 */
export function compositeCutoutWithUserMask(
  srcRgba: Uint8ClampedArray,
  baseAlpha: Uint8ClampedArray,
  userMask: Int8Array | null,
  width: number,
  height: number,
  dehaloPercent = 55
): Uint8ClampedArray<ArrayBuffer> {
  return applyMatteAndDecontaminate(srcRgba, baseAlpha, userMask, width, height, dehaloPercent);
}

/**
 * Magic-wand connected flood-fill from (startX, startY) that paints Keep (+1) or Erase (-1)
 * onto `userMask` for pixels within RGB Euclidean color tolerance.
 */
export function fillMagicWandMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  tolerance: number,
  userMask: Int8Array,
  action: 1 | -1
): number {
  const sx = Math.max(0, Math.min(width - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(startY)));
  if (width <= 0 || height <= 0) return 0;

  const seedIdx = (sy * width + sx) * 4;
  const sr = rgba[seedIdx];
  const sg = rgba[seedIdx + 1];
  const sb = rgba[seedIdx + 2];
  const sa = rgba[seedIdx + 3];

  const threshSq = Math.max(4, tolerance) * Math.max(4, tolerance) * 3.2;
  const visited = new Uint8Array(width * height);
  const stack: number[] = [sy * width + sx];
  visited[sy * width + sx] = 1;
  let updated = 0;

  while (stack.length > 0) {
    const p = stack.pop()!;
    userMask[p] = action;
    updated++;

    const x = p % width;
    const y = (p - x) / width;

    const neighbors = [
      x > 0 ? p - 1 : -1,
      x < width - 1 ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y < height - 1 ? p + width : -1,
    ];

    for (let k = 0; k < 4; k++) {
      const np = neighbors[k];
      if (np < 0 || visited[np]) continue;
      visited[np] = 1;
      const ni = np * 4;
      const dr = rgba[ni] - sr;
      const dg = rgba[ni + 1] - sg;
      const db = rgba[ni + 2] - sb;
      const da = (rgba[ni + 3] - sa) * 0.5;
      if (dr * dr + dg * dg + db * db + da * da <= threshSq) {
        stack.push(np);
      }
    }
  }

  return updated;
}

/**
 * Circular Keep (+1), Erase (-1), or Reset (0) brush dab onto `userMask`.
 */
export function paintBrushToMask(
  userMask: Int8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radiusPx: number,
  action: 1 | -1 | 0
): void {
  const r = Math.max(1, Math.round(radiusPx));
  const rSq = r * r;
  const xMin = Math.max(0, Math.floor(cx - r));
  const xMax = Math.min(width - 1, Math.ceil(cx + r));
  const yMin = Math.max(0, Math.floor(cy - r));
  const yMax = Math.min(height - 1, Math.ceil(cy + r));

  for (let y = yMin; y <= yMax; y++) {
    const dy = y - cy;
    const row = y * width;
    for (let x = xMin; x <= xMax; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= rSq) {
        userMask[row + x] = action;
      }
    }
  }
}

/**
 * Rasterizes a closed manual lasso polygon into `userMask` (+1 keep or -1 erase).
 */
export function applyLassoSelectionToMask(
  userMask: Int8Array,
  width: number,
  height: number,
  polygon: readonly Point2D[],
  action: 1 | -1
): number {
  if (polygon.length < 3 || width <= 0 || height <= 0) return 0;

  let minX = width - 1;
  let maxX = 0;
  let minY = height - 1;
  let maxY = 0;
  for (const pt of polygon) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(width - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(height - 1, Math.ceil(maxY));

  let changed = 0;
  const n = polygon.length;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const row = y * width;
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = polygon[i].x;
        const yi = polygon[i].y;
        const xj = polygon[j].x;
        const yj = polygon[j].y;
        const intersect =
          yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
        if (intersect) inside = !inside;
      }
      if (inside) {
        userMask[row + x] = action;
        changed++;
      }
    }
  }
  return changed;
}

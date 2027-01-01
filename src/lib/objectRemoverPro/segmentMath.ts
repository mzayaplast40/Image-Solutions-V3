import type { ClickPromptPoint } from './types';

function colorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Perceptually weighted RGB distance
  return 0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
}

interface ColorCluster {
  r: number;
  g: number;
  b: number;
}

function sampleSeedClusters(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  points: ClickPromptPoint[],
  radius = 6
): ColorCluster[] {
  const clusters: ColorCluster[] = [];
  for (const pt of points) {
    const cx = Math.max(0, Math.min(width - 1, Math.round(pt.x)));
    const cy = Math.max(0, Math.min(height - 1, Math.round(pt.y)));
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let count = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= height) continue;
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= width) continue;
        if (dx * dx + dy * dy > radius * radius) continue;
        const p = (y * width + x) * 4;
        sr += rgba[p];
        sg += rgba[p + 1];
        sb += rgba[p + 2];
        count++;
      }
    }
    if (count > 0) {
      clusters.push({ r: sr / count, g: sg / count, b: sb / count });
    }
  }
  return clusters;
}

function sampleBorderBackgroundClusters(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): ColorCluster[] {
  const out: ColorCluster[] = [];
  const stepX = Math.max(4, Math.floor(width / 16));
  const stepY = Math.max(4, Math.floor(height / 16));
  const add = (x: number, y: number) => {
    const p = (y * width + x) * 4;
    out.push({ r: rgba[p], g: rgba[p + 1], b: rgba[p + 2] });
  };
  for (let x = 0; x < width; x += stepX) {
    add(x, 0);
    add(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    add(0, y);
    add(width - 1, y);
  }
  return out;
}

function minDistSqToClusters(
  r: number,
  g: number,
  b: number,
  clusters: ColorCluster[]
): number {
  let best = Infinity;
  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    const d = colorDistSq(r, g, b, c.r, c.g, c.b);
    if (d < best) best = d;
  }
  return best;
}

/**
 * GrabCut-inspired edge-aware region growing segmentation from +/- click prompts.
 * Runs downscaled for instant responsiveness, then upscales crisply back to full resolution.
 */
export function segmentObjectFromPrompts(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  points: ClickPromptPoint[],
  tolerance = 36
): Uint8Array<ArrayBuffer> {
  const posPts = points.filter((p) => p.label === 1);
  const negPts = points.filter((p) => p.label === 0);
  const fullMask = new Uint8Array(srcW * srcH);
  if (posPts.length === 0) return fullMask;

  // Work at max 320px long edge for fast interactive feedback
  const maxWork = 320;
  const scale = Math.min(1, maxWork / Math.max(srcW, srcH));
  const w = Math.max(16, Math.round(srcW * scale));
  const h = Math.max(16, Math.round(srcH * scale));

  const work = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.round(y / scale));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.round(x / scale));
      const si = (sy * srcW + sx) * 4;
      const di = (y * w + x) * 4;
      work[di] = srcRgba[si];
      work[di + 1] = srcRgba[si + 1];
      work[di + 2] = srcRgba[si + 2];
      work[di + 3] = 255;
    }
  }

  const wPos: ClickPromptPoint[] = posPts.map((p) => ({
    x: p.x * scale,
    y: p.y * scale,
    label: 1,
  }));
  const wNeg: ClickPromptPoint[] = negPts.map((p) => ({
    x: p.x * scale,
    y: p.y * scale,
    label: 0,
  }));

  const fgClusters = sampleSeedClusters(work, w, h, wPos, 4);
  const bgClusters =
    wNeg.length > 0
      ? [...sampleSeedClusters(work, w, h, wNeg, 5), ...sampleBorderBackgroundClusters(work, w, h)]
      : sampleBorderBackgroundClusters(work, w, h);

  // Edge-aware flood fill starting from all positive prompt points
  const mask = new Uint8Array(w * h);
  const visited = new Uint8Array(w * h);
  const queueX = new Int32Array(w * h);
  const queueY = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  // Hard exclusion disks around negative prompt clicks
  const excluded = new Uint8Array(w * h);
  const negRad = Math.max(4, Math.round(Math.min(w, h) * 0.03));
  for (const n of wNeg) {
    const nx = Math.round(n.x);
    const ny = Math.round(n.y);
    for (let dy = -negRad; dy <= negRad; dy++) {
      const y = ny + dy;
      if (y < 0 || y >= h) continue;
      for (let dx = -negRad; dx <= negRad; dx++) {
        const x = nx + dx;
        if (x < 0 || x >= w) continue;
        if (dx * dx + dy * dy <= negRad * negRad) excluded[y * w + x] = 1;
      }
    }
  }

  for (const pt of wPos) {
    const x = Math.max(0, Math.min(w - 1, Math.round(pt.x)));
    const y = Math.max(0, Math.min(h - 1, Math.round(pt.y)));
    const idx = y * w + x;
    if (!visited[idx] && !excluded[idx]) {
      visited[idx] = 1;
      mask[idx] = 255;
      queueX[tail] = x;
      queueY[tail] = y;
      tail++;
    }
  }

  const tol = Math.max(12, Math.min(85, tolerance));
  const maxFgDistSq = tol * tol * 1.45;
  const maxStepDistSq = (tol * 0.85) * (tol * 0.85);
  const maxPixels = Math.round(w * h * 0.62);
  let accepted = tail;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  while (head < tail && accepted < maxPixels) {
    const x = queueX[head];
    const y = queueY[head];
    head++;
    const pIdx = (y * w + x) * 4;
    const pr = work[pIdx];
    const pg = work[pIdx + 1];
    const pb = work[pIdx + 2];

    for (let d = 0; d < 4; d++) {
      const nx = x + dirs[d][0];
      const ny = y + dirs[d][1];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nFlat = ny * w + nx;
      if (visited[nFlat] || excluded[nFlat]) continue;
      visited[nFlat] = 1;

      const nIdx = nFlat * 4;
      const nr = work[nIdx];
      const ng = work[nIdx + 1];
      const nb = work[nIdx + 2];

      // Local edge barrier prevents spilling across crisp object borders
      const stepDist = colorDistSq(pr, pg, pb, nr, ng, nb);
      if (stepDist > maxStepDistSq) continue;

      const dFg = minDistSqToClusters(nr, ng, nb, fgClusters);
      const dBg = minDistSqToClusters(nr, ng, nb, bgClusters);

      // Accept if closer to foreground seed colors than negative/border background priors
      const likesFg = dFg <= maxFgDistSq && (wNeg.length === 0 ? dFg <= dBg * 1.25 + 180 : dFg < dBg * 0.92);
      if (likesFg) {
        mask[nFlat] = 255;
        queueX[tail] = nx;
        queueY[tail] = ny;
        tail++;
        accepted++;
      }
    }
  }

  // Light morphological close to fill tiny specular pinholes inside the segmented object
  const dilated = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      if (
        mask[i] ||
        mask[i - 1] ||
        mask[i + 1] ||
        mask[i - w] ||
        mask[i + w]
      ) {
        dilated[i] = 255;
      }
    }
  }
  const closed = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      if (
        !excluded[i] &&
        dilated[i] &&
        dilated[i - 1] &&
        dilated[i + 1] &&
        dilated[i - w] &&
        dilated[i + w]
      ) {
        closed[i] = 255;
      }
    }
  }

  // Upscale nearest-neighbor cleanly back to full resolution
  for (let y = 0; y < srcH; y++) {
    const wy = Math.min(h - 1, Math.floor(y * scale));
    const sRow = y * srcW;
    const wRow = wy * w;
    for (let x = 0; x < srcW; x++) {
      const wx = Math.min(w - 1, Math.floor(x * scale));
      fullMask[sRow + x] = closed[wRow + wx];
    }
  }

  return fullMask;
}

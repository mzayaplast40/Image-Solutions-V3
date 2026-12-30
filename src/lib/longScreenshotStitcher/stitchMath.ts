import type {
  FixedBandDetection,
  FrameSizeMeta,
  GrayscaleStrip,
  PageSplitPreset,
  SeamMatchResult,
  StitchLayoutPlan,
  StitchLayoutSegment,
  StitchOrientation,
  StitchPartSlice,
} from './stitchTypes.ts';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export const DEFAULT_MAX_CANVAS_EDGE = 16000;
export const LOW_CONFIDENCE_THRESHOLD = 0.58;

/**
 * Computes mean absolute luminance difference and variance of a single row.
 */
function rowMeanDiff(
  a: Uint8Array,
  aw: number,
  ay: number,
  b: Uint8Array,
  bw: number,
  by: number
): number {
  const sampleCount = Math.min(aw, bw);
  if (sampleCount <= 0) return 255;
  let sum = 0;
  for (let x = 0; x < sampleCount; x++) {
    const ax = aw === sampleCount ? x : Math.floor((x * aw) / sampleCount);
    const bx = bw === sampleCount ? x : Math.floor((x * bw) / sampleCount);
    sum += Math.abs(a[ay * aw + ax] - b[by * bw + bx]);
  }
  return sum / sampleCount;
}

function rowVariance(luma: Uint8Array, w: number, y: number): number {
  let sum = 0;
  let sumSq = 0;
  const off = y * w;
  for (let x = 0; x < w; x++) {
    const v = luma[off + x];
    sum += v;
    sumSq += v * v;
  }
  const mean = sum / Math.max(1, w);
  return Math.max(0, sumSq / Math.max(1, w) - mean * mean);
}

/**
 * Detects repeating top (status bar / sticky header) and bottom (nav bar / composer / keyboard)
 * bands across all captured frames using row similarity.
 */
export function detectRepeatingBands(
  strips: readonly GrayscaleStrip[],
  chatReceiptMode: boolean
): FixedBandDetection {
  if (strips.length < 2) {
    return {
      topRatio: 0,
      bottomRatio: 0,
      topConfidence: 0,
      bottomConfidence: 0,
    };
  }

  const ref = strips[0];
  const minH = Math.min(...strips.map((s) => s.height));
  const maxTopRows = Math.floor(minH * (chatReceiptMode ? 0.2 : 0.14));
  const maxBottomRows = Math.floor(minH * (chatReceiptMode ? 0.34 : 0.14));
  const diffThreshold = chatReceiptMode ? 18 : 11;

  // Check top rows downward
  let topMatchedRows = 0;
  let topDiffSum = 0;
  let topAllowedGaps = chatReceiptMode ? 3 : 1;

  for (let y = 0; y < maxTopRows; y++) {
    let worst = 0;
    for (let i = 1; i < strips.length; i++) {
      const s = strips[i];
      const sy = Math.min(s.height - 1, Math.round((y * s.height) / ref.height));
      const d = rowMeanDiff(ref.luma, ref.width, y, s.luma, s.width, sy);
      if (d > worst) worst = d;
    }
    if (worst <= diffThreshold) {
      topMatchedRows = y + 1;
      topDiffSum += worst;
    } else if (topAllowedGaps > 0 && y > 1) {
      topAllowedGaps--;
    } else {
      break;
    }
  }

  // Require at least 2% of frame height or 4 rows to count as a header/status bar
  if (topMatchedRows < Math.max(4, Math.floor(minH * 0.02))) {
    topMatchedRows = 0;
  }

  // Check bottom rows upward
  let bottomMatchedRows = 0;
  let bottomDiffSum = 0;
  let bottomAllowedGaps = chatReceiptMode ? 4 : 1;

  for (let k = 0; k < maxBottomRows; k++) {
    const ry = ref.height - 1 - k;
    let worst = 0;
    for (let i = 1; i < strips.length; i++) {
      const s = strips[i];
      const sy = Math.max(0, s.height - 1 - k);
      const d = rowMeanDiff(ref.luma, ref.width, ry, s.luma, s.width, sy);
      if (d > worst) worst = d;
    }
    if (worst <= diffThreshold) {
      bottomMatchedRows = k + 1;
      bottomDiffSum += worst;
    } else if (bottomAllowedGaps > 0 && k > 1) {
      bottomAllowedGaps--;
    } else {
      break;
    }
  }

  if (bottomMatchedRows < Math.max(4, Math.floor(minH * 0.02))) {
    bottomMatchedRows = 0;
  }

  // Guard against trimming an entire mostly-solid image
  if (topMatchedRows + bottomMatchedRows > minH * 0.55) {
    topMatchedRows = Math.min(topMatchedRows, Math.floor(minH * 0.16));
    bottomMatchedRows = Math.min(bottomMatchedRows, Math.floor(minH * 0.24));
  }

  return {
    topRatio: topMatchedRows / ref.height,
    bottomRatio: bottomMatchedRows / ref.height,
    topConfidence:
      topMatchedRows > 0
        ? clamp(1 - topDiffSum / (topMatchedRows * 48), 0.35, 0.99)
        : 0,
    bottomConfidence:
      bottomMatchedRows > 0
        ? clamp(1 - bottomDiffSum / (bottomMatchedRows * 48), 0.35, 0.99)
        : 0,
  };
}

/**
 * Computes a compact 64-bit-like quantized row hash for fast pre-filtering.
 */
function buildRowSignatures(luma: Uint8Array, w: number, h: number): Float32Array {
  const sig = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    const off = y * w;
    for (let x = 0; x < w; x++) {
      // Weighted sum captures horizontal position, not just mean brightness
      acc += luma[off + x] * (1 + ((x * 7) % 13) * 0.08);
    }
    sig[y] = acc / Math.max(1, w);
  }
  return sig;
}

/**
 * Computes normalized patch correlation between the bottom region of `prev` and top region of `next`
 * after excluding fixed header/footer ratios.
 */
export function computeVerticalOverlap(
  prev: GrayscaleStrip,
  next: GrayscaleStrip,
  topRatio: number,
  bottomRatio: number
): SeamMatchResult {
  const prevTop = Math.floor(prev.height * topRatio);
  const prevBot = Math.max(prevTop + 16, Math.floor(prev.height * (1 - bottomRatio)));
  const nextTop = Math.floor(next.height * topRatio);
  const nextBot = Math.max(nextTop + 16, Math.floor(next.height * (1 - bottomRatio)));

  const usablePrev = prevBot - prevTop;
  const usableNext = nextBot - nextTop;
  const maxOverlap = Math.floor(Math.min(usablePrev, usableNext) * 0.78);
  const minOverlap = Math.max(6, Math.floor(Math.min(usablePrev, usableNext) * 0.03));

  if (maxOverlap <= minOverlap) {
    return {
      fromId: prev.id,
      toId: next.id,
      overlapPx: 0,
      shiftCrossPx: 0,
      confidence: 0,
      lowConfidence: true,
      autoOverlapPx: 0,
      manualOverride: false,
    };
  }

  const prevSig = buildRowSignatures(prev.luma, prev.width, prev.height);
  const nextSig = buildRowSignatures(next.luma, next.width, next.height);
  const prevVar = new Float32Array(prev.height);
  for (let y = prevTop; y < prevBot; y++) {
    prevVar[y] = rowVariance(prev.luma, prev.width, y);
  }

  const colW = Math.min(prev.width, next.width);
  let bestScore = -1;
  let bestOverlap = 0;

  for (let ov = minOverlap; ov <= maxOverlap; ov++) {
    // Compare evenly spaced sample rows inside the overlap band for O(ov * samples * width) speed
    const step = ov > 28 ? Math.floor(ov / 24) : 1;
    let sigDiffSum = 0;
    let sampleRows = 0;
    let texturedRows = 0;

    for (let r = 0; r < ov; r += step) {
      const py = prevBot - ov + r;
      const ny = nextTop + r;
      sigDiffSum += Math.abs(prevSig[py] - nextSig[ny]);
      if (prevVar[py] > 18) texturedRows++;
      sampleRows++;
    }

    // Quick row-signature reject
    if (sampleRows === 0 || texturedRows === 0) continue;
    const avgSigDiff = sigDiffSum / sampleRows;
    if (avgSigDiff > 38) continue;

    // Exact pixel MAD + zero-mean normalized cross-correlation (NCC)
    let sumA = 0;
    let sumB = 0;
    let sumAA = 0;
    let sumBB = 0;
    let sumAB = 0;
    let mad = 0;
    let n = 0;

    for (let r = 0; r < ov; r += step) {
      const py = prevBot - ov + r;
      const ny = nextTop + r;
      for (let x = 0; x < colW; x += 2) {
        const ax = prev.width === colW ? x : Math.floor((x * prev.width) / colW);
        const bx = next.width === colW ? x : Math.floor((x * next.width) / colW);
        const va = prev.luma[py * prev.width + ax];
        const vb = next.luma[ny * next.width + bx];
        sumA += va;
        sumB += vb;
        sumAA += va * va;
        sumBB += vb * vb;
        sumAB += va * vb;
        mad += Math.abs(va - vb);
        n++;
      }
    }

    if (n === 0) continue;
    const meanA = sumA / n;
    const meanB = sumB / n;
    const varA = sumAA / n - meanA * meanA;
    const varB = sumBB / n - meanB * meanB;
    const denom = Math.sqrt(Math.max(1e-6, varA * varB));
    const ncc = varA < 6 || varB < 6 ? 0 : (sumAB / n - meanA * meanB) / denom;
    const madSim = 1 - Math.min(1, mad / (n * 96));

    // Blend NCC and intensity match, slightly favoring genuinely textured overlaps
    const textureFactor = Math.min(1, texturedRows / Math.max(2, sampleRows * 0.35));
    const score = (Math.max(0, ncc) * 0.62 + madSim * 0.38) * (0.65 + 0.35 * textureFactor);

    if (score > bestScore) {
      bestScore = score;
      bestOverlap = ov;
    }
  }

  const confidence = bestScore > 0 ? clamp(bestScore, 0, 0.99) : 0;
  const acceptedOverlap =
    confidence >= 0.42
      ? Math.round((bestOverlap / prev.height) * prev.srcHeight)
      : 0;

  return {
    fromId: prev.id,
    toId: next.id,
    overlapPx: acceptedOverlap,
    shiftCrossPx: 0,
    confidence,
    lowConfidence: confidence < LOW_CONFIDENCE_THRESHOLD,
    autoOverlapPx: acceptedOverlap,
    manualOverride: false,
  };
}

/**
 * Computes horizontal overlap using column-profile normalized cross-correlation.
 */
export function computeHorizontalOverlap(
  prev: GrayscaleStrip,
  next: GrayscaleStrip
): SeamMatchResult {
  const minW = Math.min(prev.width, next.width);
  const maxOverlap = Math.floor(minW * 0.72);
  const minOverlap = Math.max(6, Math.floor(minW * 0.04));
  const rowH = Math.min(prev.height, next.height);

  let bestScore = -1;
  let bestOverlap = 0;

  for (let ov = minOverlap; ov <= maxOverlap; ov++) {
    const stepX = ov > 28 ? Math.floor(ov / 20) : 1;
    let sumA = 0;
    let sumB = 0;
    let sumAA = 0;
    let sumBB = 0;
    let sumAB = 0;
    let mad = 0;
    let n = 0;

    for (let cx = 0; cx < ov; cx += stepX) {
      const px = prev.width - ov + cx;
      const nx = cx;
      for (let y = 0; y < rowH; y += 2) {
        const ay = prev.height === rowH ? y : Math.floor((y * prev.height) / rowH);
        const by = next.height === rowH ? y : Math.floor((y * next.height) / rowH);
        const va = prev.luma[ay * prev.width + px];
        const vb = next.luma[by * next.width + nx];
        sumA += va;
        sumB += vb;
        sumAA += va * va;
        sumBB += vb * vb;
        sumAB += va * vb;
        mad += Math.abs(va - vb);
        n++;
      }
    }

    if (n === 0) continue;
    const meanA = sumA / n;
    const meanB = sumB / n;
    const varA = sumAA / n - meanA * meanA;
    const varB = sumBB / n - meanB * meanB;
    if (varA < 6 || varB < 6) continue;
    const ncc = (sumAB / n - meanA * meanB) / Math.sqrt(varA * varB);
    const madSim = 1 - Math.min(1, mad / (n * 96));
    const score = Math.max(0, ncc) * 0.65 + madSim * 0.35;
    if (score > bestScore) {
      bestScore = score;
      bestOverlap = ov;
    }
  }

  const confidence = bestScore > 0 ? clamp(bestScore, 0, 0.99) : 0;
  const acceptedOverlap =
    confidence >= 0.38 ? Math.round((bestOverlap / prev.width) * prev.srcWidth) : 0;

  return {
    fromId: prev.id,
    toId: next.id,
    overlapPx: acceptedOverlap,
    shiftCrossPx: 0,
    confidence,
    lowConfidence: confidence < LOW_CONFIDENCE_THRESHOLD,
    autoOverlapPx: acceptedOverlap,
    manualOverride: false,
  };
}

/**
 * Feature-based panorama shift estimator:
 * selects high-gradient corner-like patches in the right half of `prev`,
 * finds best SSD match in the left region of `next`, and returns median consensus (overlapX, shiftY).
 */
export function computePanoramaShift(
  prev: GrayscaleStrip,
  next: GrayscaleStrip
): SeamMatchResult {
  const pw = prev.width;
  const ph = prev.height;
  const nw = next.width;
  const nh = next.height;
  const radius = 3;

  interface FeaturePt {
    x: number;
    y: number;
    score: number;
  }

  // Pick salient high-gradient points inside the right 60% of prev
  const candidates: FeaturePt[] = [];
  const xStart = Math.max(radius + 2, Math.floor(pw * 0.4));
  const xEnd = pw - radius - 2;
  const yStart = radius + 2;
  const yEnd = ph - radius - 2;

  for (let y = yStart; y < yEnd; y += 7) {
    for (let x = xStart; x < xEnd; x += 7) {
      const gx = Math.abs(prev.luma[y * pw + (x + 1)] - prev.luma[y * pw + (x - 1)]);
      const gy = Math.abs(prev.luma[(y + 1) * pw + x] - prev.luma[(y - 1) * pw + x]);
      const score = Math.min(gx, gy) * 1.4 + Math.max(gx, gy) * 0.3;
      if (score > 20) {
        candidates.push({ x, y, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  // Select spatially spread keypoints so they do not cluster on one UI button
  const keypoints: FeaturePt[] = [];
  for (const c of candidates) {
    if (keypoints.every((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) >= 12)) {
      keypoints.push(c);
      if (keypoints.length >= 22) break;
    }
  }

  if (keypoints.length < 3) {
    return computeHorizontalOverlap(prev, next);
  }

  const maxDy = Math.max(8, Math.floor(Math.min(ph, nh) * 0.14));
  const searchMaxX = Math.floor(nw * 0.72);
  const overlaps: number[] = [];
  const dys: number[] = [];
  const patchPixels = (radius * 2 + 1) * (radius * 2 + 1);

  for (const kp of keypoints) {
    let bestSsd = Infinity;
    let bestX = -1;
    let bestY = -1;

    const ty0 = Math.max(radius + 1, kp.y - maxDy);
    const ty1 = Math.min(nh - radius - 2, kp.y + maxDy);
    const tx1 = Math.min(nw - radius - 2, searchMaxX);

    for (let ny = ty0; ny <= ty1; ny++) {
      for (let nx = radius + 1; nx <= tx1; nx++) {
        // Fast center-row pre-check skips clearly bad candidates
        const centerDiff = Math.abs(prev.luma[kp.y * pw + kp.x] - next.luma[ny * nw + nx]);
        if (centerDiff > 42) continue;

        let ssd = 0;
        let bail = false;
        for (let py = -radius; py <= radius; py++) {
          const pOff = (kp.y + py) * pw + kp.x;
          const nOff = (ny + py) * nw + nx;
          for (let px = -radius; px <= radius; px++) {
            const d = prev.luma[pOff + px] - next.luma[nOff + px];
            ssd += d * d;
          }
          if (ssd >= bestSsd) {
            bail = true;
            break;
          }
        }
        if (!bail && ssd < bestSsd) {
          bestSsd = ssd;
          bestX = nx;
          bestY = ny;
        }
      }
    }

    if (bestX >= 0 && bestSsd / patchPixels < 900) {
      const ov = pw - kp.x + bestX;
      if (ov >= Math.floor(nw * 0.05) && ov <= Math.floor(Math.min(pw, nw) * 0.85)) {
        overlaps.push(ov);
        dys.push(kp.y - bestY);
      }
    }
  }

  if (overlaps.length < 3) {
    return computeHorizontalOverlap(prev, next);
  }

  const sortedOv = [...overlaps].sort((a, b) => a - b);
  const sortedDy = [...dys].sort((a, b) => a - b);
  const medOv = sortedOv[Math.floor(sortedOv.length / 2)];
  const medDy = sortedDy[Math.floor(sortedDy.length / 2)];

  // Count consensus inliers around median overlap & shift
  let inliers = 0;
  for (let i = 0; i < overlaps.length; i++) {
    if (Math.abs(overlaps[i] - medOv) <= 6 && Math.abs(dys[i] - medDy) <= 5) {
      inliers++;
    }
  }

  const confidence = clamp((inliers / keypoints.length) * 1.15, 0.2, 0.98);
  const overlapPx = Math.round((medOv / prev.width) * prev.srcWidth);
  const shiftCrossPx = Math.round((medDy / prev.height) * prev.srcHeight);

  return {
    fromId: prev.id,
    toId: next.id,
    overlapPx,
    shiftCrossPx,
    confidence,
    lowConfidence: confidence < LOW_CONFIDENCE_THRESHOLD,
    autoOverlapPx: overlapPx,
    manualOverride: false,
  };
}

/**
 * Builds deterministic pixel layout segments for vertical, horizontal, or panorama stitching.
 */
export function buildStitchLayoutPlan(
  frames: readonly FrameSizeMeta[],
  seams: readonly SeamMatchResult[],
  fixedBands: FixedBandDetection,
  options: {
    orientation: StitchOrientation;
    trimHeaders: boolean;
    trimFooters: boolean;
  }
): StitchLayoutPlan {
  if (frames.length === 0) {
    return {
      orientation: options.orientation,
      totalWidth: 0,
      totalHeight: 0,
      segments: [],
    };
  }

  const segments: StitchLayoutSegment[] = [];

  if (options.orientation === 'vertical') {
    const maxW = Math.max(...frames.map((f) => f.width));
    let cursorY = 0;

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const topTrim =
        options.trimHeaders && i > 0 ? Math.round(f.height * fixedBands.topRatio) : 0;
      const bottomTrim =
        options.trimFooters && i < frames.length - 1
          ? Math.round(f.height * fixedBands.bottomRatio)
          : 0;
      const overlap = i > 0 ? Math.max(0, seams[i - 1]?.overlapPx ?? 0) : 0;

      // Trim fixed header + overlap from top of subsequent frame
      const srcY = clamp(topTrim + overlap, 0, Math.max(0, f.height - 8));
      const srcBottom = clamp(f.height - bottomTrim, srcY + 8, f.height);
      const srcH = Math.max(1, srcBottom - srcY);

      segments.push({
        frameIndex: i,
        frameId: f.id,
        srcX: 0,
        srcY,
        srcW: f.width,
        srcH,
        dstX: Math.round((maxW - f.width) / 2),
        dstY: cursorY,
      });

      cursorY += srcH;
    }

    return {
      orientation: options.orientation,
      totalWidth: maxW,
      totalHeight: Math.max(1, cursorY),
      segments,
    };
  }

  // Horizontal or Panorama
  let cursorX = 0;
  let minY = 0;
  let maxY = 0;

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const seam = i > 0 ? seams[i - 1] : undefined;
    const overlap = Math.max(0, Math.min(f.width - 8, seam?.overlapPx ?? 0));
    const shiftY = options.orientation === 'panorama' ? seam?.shiftCrossPx ?? 0 : 0;

    const srcX = i > 0 ? overlap : 0;
    const srcW = Math.max(1, f.width - srcX);
    const dstY = i > 0 ? segments[i - 1].dstY + shiftY : 0;

    segments.push({
      frameIndex: i,
      frameId: f.id,
      srcX,
      srcY: 0,
      srcW,
      srcH: f.height,
      dstX: cursorX,
      dstY,
    });

    cursorX += srcW;
    if (i === 0) {
      minY = dstY;
      maxY = dstY + f.height;
    } else {
      minY = Math.min(minY, dstY);
      maxY = Math.max(maxY, dstY + f.height);
    }
  }

  // Normalize vertical offset so minimum Y starts at 0
  if (minY !== 0) {
    for (const seg of segments) {
      seg.dstY -= minY;
    }
  }

  return {
    orientation: options.orientation,
    totalWidth: Math.max(1, cursorX),
    totalHeight: Math.max(1, maxY - minY),
    segments,
  };
}

/**
 * Splits a tall/wide canvas into browser-safe parts respecting canvas edge limits (~16k px)
 * or social/document pagination presets (A4 or 1080×1920).
 */
export function computeOutputParts(
  totalWidth: number,
  totalHeight: number,
  orientation: StitchOrientation,
  pageSplit: PageSplitPreset,
  maxCanvasEdge = DEFAULT_MAX_CANVAS_EDGE
): StitchPartSlice[] {
  const safeMax = Math.max(1024, Math.min(16384, Math.floor(maxCanvasEdge)));
  const isVert = orientation === 'vertical';

  if (pageSplit === 'a4') {
    const pageH = Math.max(256, Math.min(safeMax, Math.round(totalWidth * 1.4142)));
    const parts: StitchPartSlice[] = [];
    for (let y = 0, idx = 1; y < totalHeight; y += pageH, idx++) {
      parts.push({
        index: idx,
        startX: 0,
        startY: y,
        width: totalWidth,
        height: Math.min(pageH, totalHeight - y),
        label: `A4-${idx}`,
      });
    }
    return parts;
  }

  if (pageSplit === 'story-1080x1920') {
    const pageH = Math.max(256, Math.min(safeMax, Math.round(totalWidth * (1920 / 1080))));
    const parts: StitchPartSlice[] = [];
    for (let y = 0, idx = 1; y < totalHeight; y += pageH, idx++) {
      parts.push({
        index: idx,
        startX: 0,
        startY: y,
        width: totalWidth,
        height: Math.min(pageH, totalHeight - y),
        label: `1080x1920-${idx}`,
      });
    }
    return parts;
  }

  if (isVert && totalHeight > safeMax) {
    const parts: StitchPartSlice[] = [];
    for (let y = 0, idx = 1; y < totalHeight; y += safeMax, idx++) {
      parts.push({
        index: idx,
        startX: 0,
        startY: y,
        width: totalWidth,
        height: Math.min(safeMax, totalHeight - y),
        label: `Part-${idx}`,
      });
    }
    return parts;
  }

  if (!isVert && totalWidth > safeMax) {
    const parts: StitchPartSlice[] = [];
    for (let x = 0, idx = 1; x < totalWidth; x += safeMax, idx++) {
      parts.push({
        index: idx,
        startX: x,
        startY: 0,
        width: Math.min(safeMax, totalWidth - x),
        height: totalHeight,
        label: `Part-${idx}`,
      });
    }
    return parts;
  }

  return [
    {
      index: 1,
      startX: 0,
      startY: 0,
      width: totalWidth,
      height: totalHeight,
      label: 'Full',
    },
  ];
}

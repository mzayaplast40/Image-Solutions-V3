import type {
  CubicBezierSegment,
  FidelityMetrics,
  Point2D,
  VectorContour,
  VectorLayer,
  VectorizerOptions,
  VectorizerResult,
} from './vectorizerTypes.ts';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundTo(v: number, digits: number): string {
  const factor = Math.pow(10, digits);
  const rounded = Math.round(v * factor) / factor;
  if (Object.is(rounded, -0)) return '0';
  return digits === 0 ? String(rounded) : String(rounded);
}

// ---------------------------------------------------------------------------
// Color Space Helpers (sRGB <-> OKLab)
// ---------------------------------------------------------------------------

function srgbToLinear(c: number): number {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

export function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bCh = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, a, bCh];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

// ---------------------------------------------------------------------------
// Preprocessing & Otsu Thresholding
// ---------------------------------------------------------------------------

export function preprocessRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  denoise: number,
  contrast: number
): Uint8ClampedArray {
  const count = width * height;
  const flattened = new Uint8ClampedArray(count * 4);

  // Composite alpha against crisp white (#ffffff) first
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const a = rgba[p + 3] / 255;
    flattened[p] = Math.round(rgba[p] * a + 255 * (1 - a));
    flattened[p + 1] = Math.round(rgba[p + 1] * a + 255 * (1 - a));
    flattened[p + 2] = Math.round(rgba[p + 2] * a + 255 * (1 - a));
    flattened[p + 3] = 255;
  }

  let cur = flattened;
  const passes = clamp(Math.round(denoise), 0, 3);
  for (let pass = 0; pass < passes; pass++) {
    const next = new Uint8ClampedArray(count * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let n = 0;
        const y0 = Math.max(0, y - 1);
        const y1 = Math.min(height - 1, y + 1);
        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(width - 1, x + 1);
        for (let ky = y0; ky <= y1; ky++) {
          for (let kx = x0; kx <= x1; kx++) {
            const np = (ky * width + kx) * 4;
            const w = kx === x && ky === y ? 2 : 1;
            sr += cur[np] * w;
            sg += cur[np + 1] * w;
            sb += cur[np + 2] * w;
            n += w;
          }
        }
        const dp = (y * width + x) * 4;
        next[dp] = Math.round(sr / n);
        next[dp + 1] = Math.round(sg / n);
        next[dp + 2] = Math.round(sb / n);
        next[dp + 3] = 255;
      }
    }
    cur = next;
  }

  if (Math.abs(contrast - 1) > 0.01) {
    for (let i = 0; i < count; i++) {
      const p = i * 4;
      cur[p] = clamp(Math.round((cur[p] - 128) * contrast + 128), 0, 255);
      cur[p + 1] = clamp(Math.round((cur[p + 1] - 128) * contrast + 128), 0, 255);
      cur[p + 2] = clamp(Math.round((cur[p + 2] - 128) * contrast + 128), 0, 255);
    }
  }

  return cur;
}

export function computeOtsuThreshold(luma: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < luma.length; i++) {
    hist[luma[i]]++;
  }
  const total = luma.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumBg = 0;
  let weightBg = 0;
  let maxVar = -1;
  let best = 128;

  for (let t = 0; t < 256; t++) {
    weightBg += hist[t];
    if (weightBg === 0) continue;
    const weightFg = total - weightBg;
    if (weightFg === 0) break;
    sumBg += t * hist[t];
    const meanBg = sumBg / weightBg;
    const meanFg = (sumAll - sumBg) / weightFg;
    const diff = meanBg - meanFg;
    const between = weightBg * weightFg * diff * diff;
    if (between > maxVar) {
      maxVar = between;
      best = t;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Deterministic OKLab K-Means Quantization (2..32 colors)
// ---------------------------------------------------------------------------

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

export interface QuantizedPaletteResult {
  labels: Uint8Array;
  paletteRgb: Array<[number, number, number]>;
  paletteHex: string[];
  counts: number[];
}

export function quantizeOklabKMeans(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  requestedK: number
): QuantizedPaletteResult {
  const k = clamp(Math.round(requestedK), 2, 32);
  const pixelCount = width * height;
  const stride = pixelCount > 24000 ? Math.ceil(pixelCount / 16000) : 1;

  const samplesL: number[] = [];
  const samplesA: number[] = [];
  const samplesB: number[] = [];
  const samplesRgb: Array<[number, number, number]> = [];

  for (let i = 0; i < pixelCount; i += stride) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const [L, a, bb] = rgbToOklab(r, g, b);
    samplesL.push(L);
    samplesA.push(a);
    samplesB.push(bb);
    samplesRgb.push([r, g, b]);
  }

  const rand = mulberry32(20261230);
  const centersL: number[] = [samplesL[0] ?? 0.5];
  const centersA: number[] = [samplesA[0] ?? 0];
  const centersB: number[] = [samplesB[0] ?? 0];

  // k-means++ deterministic farthest-weighted seeding
  const distSq = new Float64Array(samplesL.length);
  while (centersL.length < k && centersL.length < samplesL.length) {
    let totalDist = 0;
    const lastIdx = centersL.length - 1;
    const cL = centersL[lastIdx];
    const cA = centersA[lastIdx];
    const cB = centersB[lastIdx];

    for (let i = 0; i < samplesL.length; i++) {
      const dL = samplesL[i] - cL;
      const dA = samplesA[i] - cA;
      const dB = samplesB[i] - cB;
      const d = dL * dL + dA * dA + dB * dB;
      if (lastIdx === 0 || d < distSq[i]) distSq[i] = d;
      totalDist += distSq[i];
    }

    if (totalDist <= 1e-10) break;
    let pick = rand() * totalDist;
    let chosen = 0;
    for (let i = 0; i < distSq.length; i++) {
      pick -= distSq[i];
      if (pick <= 0) {
        chosen = i;
        break;
      }
    }
    centersL.push(samplesL[chosen]);
    centersA.push(samplesA[chosen]);
    centersB.push(samplesB[chosen]);
  }

  const actualK = centersL.length;
  const assign = new Uint8Array(samplesL.length);

  for (let iter = 0; iter < 12; iter++) {
    let moved = 0;
    const sumL = new Float64Array(actualK);
    const sumA = new Float64Array(actualK);
    const sumB = new Float64Array(actualK);
    const cnt = new Uint32Array(actualK);

    for (let i = 0; i < samplesL.length; i++) {
      let bestC = 0;
      let bestD = Infinity;
      const sL = samplesL[i];
      const sA = samplesA[i];
      const sB = samplesB[i];
      for (let c = 0; c < actualK; c++) {
        const dL = sL - centersL[c];
        const dA = sA - centersA[c];
        const dB = sB - centersB[c];
        const d = dL * dL + dA * dA + dB * dB;
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      if (assign[i] !== bestC) {
        assign[i] = bestC;
        moved++;
      }
      sumL[bestC] += sL;
      sumA[bestC] += sA;
      sumB[bestC] += sB;
      cnt[bestC]++;
    }

    for (let c = 0; c < actualK; c++) {
      if (cnt[c] > 0) {
        centersL[c] = sumL[c] / cnt[c];
        centersA[c] = sumA[c] / cnt[c];
        centersB[c] = sumB[c] / cnt[c];
      }
    }
    if (moved === 0 && iter >= 2) break;
  }

  // Map every pixel to nearest cluster & compute exact mean sRGB per cluster
  const labels = new Uint8Array(pixelCount);
  const sumR = new Float64Array(actualK);
  const sumG = new Float64Array(actualK);
  const sumB = new Float64Array(actualK);
  const counts = new Array<number>(actualK).fill(0);

  for (let i = 0; i < pixelCount; i++) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const [L, a, bb] = rgbToOklab(r, g, b);
    let bestC = 0;
    let bestD = Infinity;
    for (let c = 0; c < actualK; c++) {
      const dL = L - centersL[c];
      const dA = a - centersA[c];
      const dB = bb - centersB[c];
      const d = dL * dL + dA * dA + dB * dB;
      if (d < bestD) {
        bestD = d;
        bestC = c;
      }
    }
    labels[i] = bestC;
    sumR[bestC] += r;
    sumG[bestC] += g;
    sumB[bestC] += b;
    counts[bestC]++;
  }

  const paletteRgb: Array<[number, number, number]> = [];
  const paletteHex: string[] = [];
  for (let c = 0; c < actualK; c++) {
    if (counts[c] > 0) {
      const rgb: [number, number, number] = [
        Math.round(sumR[c] / counts[c]),
        Math.round(sumG[c] / counts[c]),
        Math.round(sumB[c] / counts[c]),
      ];
      paletteRgb.push(rgb);
      paletteHex.push(rgbToHex(rgb[0], rgb[1], rgb[2]));
    } else {
      paletteRgb.push([0, 0, 0]);
      paletteHex.push('#000000');
    }
  }

  return { labels, paletteRgb, paletteHex, counts };
}

// ---------------------------------------------------------------------------
// Morphological 1px Dilation (gap-free multi-color overlap)
// ---------------------------------------------------------------------------

function dilateBinaryMask(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (
        mask[idx] ||
        (x > 0 && mask[idx - 1]) ||
        (x < w - 1 && mask[idx + 1]) ||
        (y > 0 && mask[idx - w]) ||
        (y < h - 1 && mask[idx + w])
      ) {
        out[idx] = 1;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Potrace-Style Boundary Contour Decomposition + Polygon + Bezier Optimization
// ---------------------------------------------------------------------------

function signedPolygonArea(pts: readonly Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function pointToSegmentDistSq(p: Point2D, a: Point2D, b: Point2D): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = p.x - a.x;
  const wy = p.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-9) return wx * wx + wy * wy;
  const t = clamp((wx * vx + wy * vy) / lenSq, 0, 1);
  const dx = a.x + t * vx - p.x;
  const dy = a.y + t * vy - p.y;
  return dx * dx + dy * dy;
}

function simplifyRdpClosed(pts: readonly Point2D[], tolerance: number): Point2D[] {
  if (pts.length <= 4 || tolerance <= 0) return [...pts];

  const rdpOpen = (arr: readonly Point2D[], tolSq: number): Point2D[] => {
    if (arr.length <= 2) return [...arr];
    let maxD = -1;
    let maxI = 0;
    const first = arr[0];
    const last = arr[arr.length - 1];
    for (let i = 1; i < arr.length - 1; i++) {
      const d = pointToSegmentDistSq(arr[i], first, last);
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxD > tolSq) {
      const left = rdpOpen(arr.slice(0, maxI + 1), tolSq);
      const right = rdpOpen(arr.slice(maxI), tolSq);
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  };

  // Split closed ring at farthest opposite pair for stable simplification
  let farIdx = Math.floor(pts.length / 2);
  let farDist = -1;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[0].x;
    const dy = pts[i].y - pts[0].y;
    const d = dx * dx + dy * dy;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }

  const tolSq = tolerance * tolerance;
  const a = rdpOpen(pts.slice(0, farIdx + 1), tolSq);
  const b = rdpOpen([...pts.slice(farIdx), pts[0]], tolSq);
  const merged = [...a.slice(0, -1), ...b.slice(0, -1)];
  return merged.length >= 3 ? merged : [...pts.slice(0, 3)];
}

/**
 * Logo-Clean Auto-Snap: snaps near-horizontal and near-vertical polygon segments orthogonally
 * (±4°) and collapses redundant collinear vertices for crisp geometric brand logos.
 */
function snapLogoPolygon(pts: readonly Point2D[]): Point2D[] {
  if (pts.length < 3) return [...pts];
  const out = pts.map((p) => ({ x: p.x, y: p.y }));
  const sinSnap = Math.sin((5 * Math.PI) / 180);

  for (let i = 0; i < out.length; i++) {
    const cur = out[i];
    const next = out[(i + 1) % out.length];
    const dx = next.x - cur.x;
    const dy = next.y - cur.y;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;

    if (Math.abs(dy) / len < sinSnap) {
      const midY = Math.round(((cur.y + next.y) * 0.5) * 2) / 2;
      cur.y = midY;
      next.y = midY;
    } else if (Math.abs(dx) / len < sinSnap) {
      const midX = Math.round(((cur.x + next.x) * 0.5) * 2) / 2;
      cur.x = midX;
      next.x = midX;
    }
  }

  // Collapse nearly collinear vertices
  const cleaned: Point2D[] = [];
  for (let i = 0; i < out.length; i++) {
    const prev = out[(i - 1 + out.length) % out.length];
    const cur = out[i];
    const next = out[(i + 1) % out.length];
    const ax = cur.x - prev.x;
    const ay = cur.y - prev.y;
    const bx = next.x - cur.x;
    const by = next.y - cur.y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 0.25) continue;
    const cross = Math.abs(ax * by - ay * bx) / Math.max(1e-6, la * lb);
    if (cross < 0.03 && lb > 0.25) continue;
    cleaned.push(cur);
  }
  return cleaned.length >= 3 ? cleaned : out;
}

/**
 * Potrace-inspired curve optimizer: classifies vertices as sharp corners (L) or smooth
 * curves (C) using turning angle vs `alphaMax`, generating smooth cubic Bezier segments.
 */
function fitCubicBezierContour(
  pts: readonly Point2D[],
  alphaMax: number,
  logoSnap: boolean,
  precision: number
): { segments: CubicBezierSegment[]; pathD: string } {
  const n = pts.length;
  if (n < 3) {
    return { segments: [], pathD: '' };
  }

  // Turning angle threshold in radians derived from Potrace-like alphaMax (0.2..1.5)
  const cornerAngleRad = clamp(1.35 - alphaMax * 0.55, 0.35, 1.35);
  const isCorner = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = cur.x - prev.x;
    const v1y = cur.y - prev.y;
    const v2x = next.x - cur.x;
    const v2y = next.y - cur.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 1e-4 || l2 < 1e-4) {
      isCorner[i] = 1;
      continue;
    }
    const cosT = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1);
    const turn = Math.acos(cosT);
    const isOrtho =
      logoSnap && (Math.abs(v1x) < 0.1 || Math.abs(v1y) < 0.1 || Math.abs(v2x) < 0.1 || Math.abs(v2y) < 0.1);
    if (turn >= cornerAngleRad || (isOrtho && turn >= 0.48)) {
      isCorner[i] = 1;
    }
  }

  const segments: CubicBezierSegment[] = [];
  const dParts: string[] = [`M ${roundTo(pts[0].x, precision)} ${roundTo(pts[0].y, precision)}`];

  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p3 = pts[(i + 1) % n];
    const c0 = isCorner[i] === 1;
    const c1 = isCorner[(i + 1) % n] === 1;

    if (c0 && c1) {
      segments.push({ kind: 'line', p0, p1: p0, p2: p3, p3 });
      if (i === n - 1) {
        dParts.push('Z');
      } else {
        dParts.push(`L ${roundTo(p3.x, precision)} ${roundTo(p3.y, precision)}`);
      }
      continue;
    }

    const pPrev = pts[(i - 1 + n) % n];
    const pNext = pts[(i + 2) % n];
    const tension = clamp(0.16 + alphaMax * 0.14, 0.14, 0.34);

    const t0x = c0 ? p3.x - p0.x : p3.x - pPrev.x;
    const t0y = c0 ? p3.y - p0.y : p3.y - pPrev.y;
    const t1x = c1 ? p3.x - p0.x : pNext.x - p0.x;
    const t1y = c1 ? p3.y - p0.y : pNext.y - p0.y;

    const p1: Point2D = { x: p0.x + t0x * tension, y: p0.y + t0y * tension };
    const p2: Point2D = { x: p3.x - t1x * tension, y: p3.y - t1y * tension };

    segments.push({ kind: 'cubic', p0, p1, p2, p3 });
    dParts.push(
      `C ${roundTo(p1.x, precision)} ${roundTo(p1.y, precision)} ${roundTo(p2.x, precision)} ${roundTo(p2.y, precision)} ${roundTo(p3.x, precision)} ${roundTo(p3.y, precision)}`
    );
    if (i === n - 1) {
      dParts.push('Z');
    }
  }

  return { segments, pathD: dParts.join(' ') };
}

/**
 * Extracts exact closed boundary edge loops (outer contours & holes) from a binary pixel mask.
 */
export function traceBinaryMaskPotrace(
  mask: Uint8Array,
  width: number,
  height: number,
  options: Pick<VectorizerOptions, 'turdSize' | 'alphaMax' | 'optTolerance' | 'logoCleanSnap' | 'precision'>
): VectorContour[] {
  const isOn = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    return mask[y * width + x] === 1;
  };

  // Directed unit boundary edges keeping foreground on the RIGHT side in screen coords (Y down)
  interface DirEdge {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    key: string;
  }

  const outMap = new Map<string, DirEdge[]>();
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const startKey = `${x0},${y0}`;
    const edge: DirEdge = { x0, y0, x1, y1, key: `${x0},${y0}->${x1},${y1}` };
    const list = outMap.get(startKey);
    if (list) list.push(edge);
    else outMap.set(startKey, [edge]);
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isOn(x, y)) continue;
      if (!isOn(x, y - 1)) addEdge(x, y, x + 1, y); // top edge (→)
      if (!isOn(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1); // right edge (↓)
      if (!isOn(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1); // bottom edge (←)
      if (!isOn(x - 1, y)) addEdge(x, y + 1, x, y); // left edge (↑)
    }
  }

  const visited = new Set<string>();
  const contours: VectorContour[] = [];

  for (const edges of outMap.values()) {
    for (const startEdge of edges) {
      if (visited.has(startEdge.key)) continue;

      const rawLoop: Point2D[] = [];
      let cur: DirEdge | undefined = startEdge;
      let guard = width * height * 4 + 16;

      while (cur && guard-- > 0) {
        visited.add(cur.key);
        rawLoop.push({ x: cur.x0, y: cur.y0 });

        if (cur.x1 === startEdge.x0 && cur.y1 === startEdge.y0) {
          break;
        }

        const nextCandidates = outMap.get(`${cur.x1},${cur.y1}`);
        if (!nextCandidates || nextCandidates.length === 0) break;

        // Prefer unused right-turn / straight edges to prevent figure-8 crossings
        const unused = nextCandidates.filter((e) => !visited.has(e.key));
        if (unused.length === 0) break;

        if (unused.length === 1) {
          cur = unused[0];
        } else {
          const dx: number = cur.x1 - cur.x0;
          const dy: number = cur.y1 - cur.y0;
          // Screen-space right turn vector (-dy, dx)
          const right: DirEdge | undefined = unused.find(
            (e) => e.x1 - e.x0 === -dy && e.y1 - e.y0 === dx
          );
          const straight: DirEdge | undefined = unused.find(
            (e) => e.x1 - e.x0 === dx && e.y1 - e.y0 === dy
          );
          cur = right ?? straight ?? unused[0];
        }
      }

      if (rawLoop.length < 4) continue;

      const rawArea = signedPolygonArea(rawLoop);
      const absArea = Math.abs(rawArea);
      if (absArea < Math.max(0, options.turdSize)) continue;

      // Collapse collinear axis-aligned pixel steps before RDP
      const compact: Point2D[] = [];
      for (let i = 0; i < rawLoop.length; i++) {
        const prev = rawLoop[(i - 1 + rawLoop.length) % rawLoop.length];
        const pt = rawLoop[i];
        const next = rawLoop[(i + 1) % rawLoop.length];
        if ((prev.x === pt.x && pt.x === next.x) || (prev.y === pt.y && pt.y === next.y)) {
          continue;
        }
        compact.push(pt);
      }

      const simplified = simplifyRdpClosed(
        compact.length >= 3 ? compact : rawLoop,
        Math.max(0.2, options.optTolerance)
      );
      const finalPts = options.logoCleanSnap ? snapLogoPolygon(simplified) : simplified;
      const fitted = fitCubicBezierContour(
        finalPts,
        options.alphaMax,
        options.logoCleanSnap,
        options.precision
      );

      if (fitted.pathD) {
        contours.push({
          closed: true,
          isHole: rawArea < 0,
          area: absArea,
          points: finalPts,
          segments: fitted.segments,
          pathD: fitted.pathD,
        });
      }
    }
  }

  return contours;
}

// ---------------------------------------------------------------------------
// Full Vectorizer Pipeline & SVG Builder
// ---------------------------------------------------------------------------

export function buildSvgMarkup(
  layers: readonly VectorLayer[],
  width: number,
  height: number,
  options: Pick<VectorizerOptions, 'strokeCutMode' | 'cutPreset'>
): string {
  const isCut = options.strokeCutMode || options.cutPreset === 'laser-cut';
  const layerLines: string[] = [];

  for (const layer of layers) {
    if (layer.pathsD.length === 0) continue;
    const joined = layer.pathsD.join(' ');
    if (isCut) {
      layerLines.push(
        `  <path d="${joined}" fill="none" stroke="${layer.colorHex === '#ffffff' ? '#0f172a' : layer.colorHex}" stroke-width="0.6" stroke-linejoin="round" stroke-linecap="round" />`
      );
    } else {
      layerLines.push(
        `  <path d="${joined}" fill="${layer.colorHex}" fill-rule="evenodd" />`
      );
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    ...layerLines,
    `</svg>`,
  ].join('\n');
}

export function vectorizeRgbaBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: VectorizerOptions
): VectorizerResult {
  const processed = preprocessRgba(rgba, width, height, options.denoise, options.contrast);
  const pixelCount = width * height;
  const layers: VectorLayer[] = [];
  let usedThreshold = options.threshold;
  let paletteHex: string[] = [];

  if (options.mode === 'monochrome') {
    const luma = new Uint8Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      const p = i * 4;
      luma[i] = Math.round(
        0.2126 * processed[p] + 0.7152 * processed[p + 1] + 0.0722 * processed[p + 2]
      );
    }

    usedThreshold =
      options.thresholdMethod === 'otsu' ? computeOtsuThreshold(luma) : clamp(options.threshold, 1, 254);

    const mask = new Uint8Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      const isDark = luma[i] <= usedThreshold;
      mask[i] = options.invert ? (isDark ? 0 : 1) : isDark ? 1 : 0;
    }

    const contours = traceBinaryMaskPotrace(mask, width, height, options);
    const totalArea = contours.reduce((acc, c) => acc + c.area, 0);
    if (contours.length > 0) {
      layers.push({
        colorHex: options.invert ? '#f8fafc' : '#0f172a',
        rgb: options.invert ? [248, 250, 252] : [15, 23, 42],
        area: totalArea,
        contours,
        pathsD: contours.map((c) => c.pathD),
      });
    }
    paletteHex = layers.map((l) => l.colorHex);
  } else {
    const quant = quantizeOklabKMeans(processed, width, height, options.colorCount);
    paletteHex = quant.paletteHex;

    // Sort clusters largest-first so background layers sit cleanly behind foreground detail
    const order = quant.paletteRgb
      .map((rgb, idx) => ({ idx, rgb, hex: quant.paletteHex[idx], count: quant.counts[idx] }))
      .filter((entry) => entry.count > Math.max(4, options.turdSize * 0.5))
      .sort((a, b) => b.count - a.count);

    for (let layerIdx = 0; layerIdx < order.length; layerIdx++) {
      const entry = order[layerIdx];
      let mask: Uint8Array = new Uint8Array(pixelCount);
      for (let i = 0; i < pixelCount; i++) {
        if (quant.labels[i] === entry.idx) mask[i] = 1;
      }

      // Gap-free stacking overlap on non-top layers prevents white hairline cracks
      if (options.stackOverlap && layerIdx < order.length - 1) {
        mask = dilateBinaryMask(mask, width, height);
      }

      const contours = traceBinaryMaskPotrace(mask, width, height, options);
      if (contours.length > 0) {
        layers.push({
          colorHex: entry.hex,
          rgb: entry.rgb,
          area: entry.count,
          contours,
          pathsD: contours.map((c) => c.pathD),
        });
      }
    }
  }

  const svgMarkup = buildSvgMarkup(layers, width, height, options);
  let pathCount = 0;
  let nodeCount = 0;
  for (const layer of layers) {
    pathCount += layer.contours.length;
    for (const c of layer.contours) {
      nodeCount += c.points.length;
    }
  }

  return {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    svgMarkup,
    layers,
    pathCount,
    nodeCount,
    byteSize: new TextEncoder().encode(svgMarkup).byteLength,
    usedThreshold,
    paletteHex,
  };
}

// ---------------------------------------------------------------------------
// Fidelity Scoring (Original Raster vs Rasterized SVG)
// ---------------------------------------------------------------------------

export function computeFidelityMetrics(
  originalRgba: Uint8ClampedArray,
  vectorRgba: Uint8ClampedArray
): FidelityMetrics {
  const n = Math.min(originalRgba.length, vectorRgba.length) / 4;
  if (n <= 0) return { scorePercent: 0, mae: 255, psnrDb: 0 };

  let absErr = 0;
  let sqErr = 0;

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const dr = Math.abs(originalRgba[p] - vectorRgba[p]);
    const dg = Math.abs(originalRgba[p + 1] - vectorRgba[p + 1]);
    const db = Math.abs(originalRgba[p + 2] - vectorRgba[p + 2]);
    absErr += (dr + dg + db) / 3;
    sqErr += (dr * dr + dg * dg + db * db) / 3;
  }

  const mae = absErr / n;
  const mse = sqErr / n;
  const psnrDb = mse <= 1e-6 ? 99 : 10 * Math.log10((255 * 255) / mse);
  const scorePercent = clamp(100 - (mae / 255) * 100 * 1.45, 0, 100);

  return {
    scorePercent: Math.round(scorePercent * 10) / 10,
    mae: Math.round(mae * 100) / 100,
    psnrDb: Math.round(psnrDb * 10) / 10,
  };
}

// ---------------------------------------------------------------------------
// AutoCAD DXF R12 Cutting Exporter (Cricut / Silhouette / LightBurn / Laser)
// ---------------------------------------------------------------------------

function flattenContourPoints(contour: VectorContour, stepsPerCurve = 6): Point2D[] {
  const out: Point2D[] = [];
  for (const seg of contour.segments) {
    if (seg.kind === 'line') {
      out.push(seg.p0);
      continue;
    }
    for (let s = 0; s < stepsPerCurve; s++) {
      const t = s / stepsPerCurve;
      const mt = 1 - t;
      const x =
        mt * mt * mt * seg.p0.x +
        3 * mt * mt * t * seg.p1.x +
        3 * mt * t * t * seg.p2.x +
        t * t * t * seg.p3.x;
      const y =
        mt * mt * mt * seg.p0.y +
        3 * mt * mt * t * seg.p1.y +
        3 * mt * t * t * seg.p2.y +
        t * t * t * seg.p3.y;
      out.push({ x, y });
    }
  }
  return out;
}

/**
 * Generates a clean AutoCAD DXF R12 ASCII file with flipped Y axis (CAD bottom-left origin)
 * and one named layer per color, compatible with Cricut Design Space & laser cutters.
 */
export function buildDxfFromVectorResult(result: VectorizerResult, scaleMm = 0.264583): string {
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4', // millimeters
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  result.layers.forEach((layer, layerIdx) => {
    const layerName = `LAYER_${layerIdx + 1}_${layer.colorHex.replace('#', '').toUpperCase()}`;
    const aciColor = (layerIdx % 7) + 1;

    for (const contour of layer.contours) {
      const pts = flattenContourPoints(contour, 6);
      if (pts.length < 2) continue;

      lines.push(
        '0',
        'POLYLINE',
        '8',
        layerName,
        '62',
        String(aciColor),
        '66',
        '1',
        '70',
        contour.closed ? '1' : '0'
      );

      for (const pt of pts) {
        const cadX = (pt.x * scaleMm).toFixed(3);
        const cadY = ((result.height - pt.y) * scaleMm).toFixed(3);
        lines.push('0', 'VERTEX', '8', layerName, '10', cadX, '20', cadY, '30', '0.0');
      }
      lines.push('0', 'SEQEND', '8', layerName);
    }
  });

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

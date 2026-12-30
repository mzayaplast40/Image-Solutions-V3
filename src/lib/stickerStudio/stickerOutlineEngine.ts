import type { StickerStylePreset } from './stickerTypes.ts';

const INF_DIST = 1e9;

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [255, 255, 255];
}

function edt1D(f: Float32Array, d: Float32Array, v: Int32Array, z: Float32Array, n: number): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF_DIST;
  z[1] = INF_DIST;

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (k > 0 && s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF_DIST;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const diff = q - v[k];
    d[q] = diff * diff + f[v[k]];
  }
}

/**
 * Computes exact squared & linear Euclidean Distance Transform (O(W*H)) from foreground alpha >= threshold.
 */
export function computeEuclideanDistanceMap(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 96
): Float32Array {
  const size = width * height;
  const distSq = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    distSq[i] = rgba[i * 4 + 3] >= alphaThreshold ? 0 : INF_DIST;
  }

  const maxDim = Math.max(width, height);
  const fCol = new Float32Array(maxDim);
  const dCol = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);

  // Transform columns first
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      fCol[y] = distSq[y * width + x];
    }
    edt1D(fCol, dCol, v, z, height);
    for (let y = 0; y < height; y++) {
      distSq[y * width + x] = dCol[y];
    }
  }

  // Transform rows next
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      fCol[x] = distSq[rowOffset + x];
    }
    edt1D(fCol, dCol, v, z, width);
    for (let x = 0; x < width; x++) {
      distSq[rowOffset + x] = Math.sqrt(dCol[x]);
    }
  }

  return distSq;
}

function hsvToRgb(hDeg: number, s: number, v: number): [number, number, number] {
  const h = ((hDeg % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

export interface OutlineRenderParams {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  outlineWidthPx: number;
  outlineColor: string;
  stylePreset: StickerStylePreset;
  shadowEnabled: boolean;
}

export interface OutlineRenderBuffers {
  outlineRgba: Uint8ClampedArray<ArrayBuffer>;
  glossRgba: Uint8ClampedArray<ArrayBuffer>;
}

/**
 * Generates die-cut stylized outline RGBA layer + optional Y2K glossy highlight overlay RGBA layer
 * via O(W*H) Euclidean distance transform. Safe for both Web Worker and direct unit testing.
 */
export function buildStylizedStickerBuffers(params: OutlineRenderParams): OutlineRenderBuffers {
  const { width, height, rgba, outlineWidthPx, outlineColor, stylePreset, shadowEnabled } = params;
  const total = width * height;
  const outlineRgba = new Uint8ClampedArray(new ArrayBuffer(total * 4));
  const glossRgba = new Uint8ClampedArray(new ArrayBuffer(total * 4));

  const dist = computeEuclideanDistanceMap(rgba, width, height, 96);
  const radius = Math.max(0, Math.min(34, outlineWidthPx));
  const [solidR, solidG, solidB] = parseHexRgb(outlineColor);

  const comicOffsetX = 6;
  const comicOffsetY = 7;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const p = rowOffset + x;
      const i = p * 4;
      const d = dist[p];

      // Check contour band
      if (radius > 0 && d <= radius + 1.15) {
        const edgeAlpha = d <= radius ? 1 : Math.max(0, 1 - (d - radius) / 1.15);
        let r = solidR;
        let g = solidG;
        let b = solidB;

        if (stylePreset === 'white-die-cut') {
          r = 255;
          g = 255;
          b = 255;
        } else if (stylePreset === 'holo-gradient') {
          const hue = (x * 0.48 + y * 0.62 + d * 8) % 360;
          [r, g, b] = hsvToRgb(hue, 0.72, 0.99);
          // Iridescent specular ridge near outer edge
          if (d > radius * 0.65 && d < radius * 0.9) {
            r = Math.min(255, Math.round(r * 0.6 + 102));
            g = Math.min(255, Math.round(g * 0.6 + 102));
            b = Math.min(255, Math.round(b * 0.6 + 102));
          }
        } else if (stylePreset === 'comic-halftone') {
          if (d > radius - 3) {
            // Bold comic ink rim
            r = 15;
            g = 23;
            b = 42;
          } else {
            // Warm comic cream/yellow sticker paper rim
            r = 254;
            g = 249;
            b = 195;
          }
        } else if (stylePreset === 'y2k-glossy') {
          const t = (x + y) / Math.max(1, width + height);
          r = Math.round(244 * (1 - t) + 56 * t);
          g = Math.round(114 * (1 - t) + 189 * t);
          b = Math.round(182 * (1 - t) + 248 * t);
          if (d > radius - 2.2) {
            r = 255;
            g = 255;
            b = 255;
          }
        }

        outlineRgba[i] = r;
        outlineRgba[i + 1] = g;
        outlineRgba[i + 2] = b;
        outlineRgba[i + 3] = Math.round(edgeAlpha * 255);
      } else if (stylePreset === 'comic-halftone') {
        // Offset Ben-Day halftone dot shadow behind contour
        const sx = x - comicOffsetX;
        const sy = y - comicOffsetY;
        if (sx >= 0 && sy >= 0 && sx < width && sy < height) {
          const sd = dist[sy * width + sx];
          if (sd <= radius + 4) {
            const cellX = (x % 8) - 3.5;
            const cellY = (y % 8) - 3.5;
            if (cellX * cellX + cellY * cellY <= 4.4) {
              outlineRgba[i] = 15;
              outlineRgba[i + 1] = 23;
              outlineRgba[i + 2] = 42;
              outlineRgba[i + 3] = 185;
            }
          }
        }
      } else if (shadowEnabled && d <= radius + 9) {
        // Soft drop shadow halo when outline doesn't reach
        const t = 1 - (d - radius) / 9;
        outlineRgba[i] = 15;
        outlineRgba[i + 1] = 23;
        outlineRgba[i + 2] = 42;
        outlineRgba[i + 3] = Math.max(0, Math.round(t * t * 52));
      }

      // Optional Y2K glossy curved top specular highlight overlay over opaque subject
      if (stylePreset === 'y2k-glossy' && rgba[i + 3] > 140) {
        const ny = y / Math.max(1, height);
        const nx = x / Math.max(1, width);
        const arc = 0.24 + 0.14 * Math.sin(nx * Math.PI);
        if (ny < arc && ny > 0.08) {
          const sheen = Math.max(0, (1 - ny / arc) * 0.42);
          glossRgba[i] = 255;
          glossRgba[i + 1] = 255;
          glossRgba[i + 2] = 255;
          glossRgba[i + 3] = Math.round(sheen * (rgba[i + 3] / 255) * 255);
        }
      }
    }
  }

  return { outlineRgba, glossRgba };
}

// Pure-JS GIF89a encoder (gifenc-style Median-Cut, Floyd-Steinberg dithering with strength,
// transparency-based frame differencing, LZW compression) plus 64px Loop Finder & Speed Ramps.

import type { LoopSuggestion, SpeedRampMode } from './gifStudioTypes.ts';

export interface CoreGifFrame {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  delayMs: number;
}

export interface CoreGifEncodeOptions {
  width: number;
  height: number;
  loopCount: number; // 0 = infinite
  maxColors: number; // 8..256
  localPalettes: boolean;
  dither: boolean;
  ditherStrength: number; // 0..1
  transparentBg: boolean;
  frameDiffTransparency: boolean;
  onProgress?: (fraction: number) => void;
  shouldAbort?: () => boolean;
}

export interface CoreGifEncodeResult {
  bytes: Uint8Array;
  paletteHex: string[];
  bandingWarning: boolean;
}

interface ColorBox {
  samples: Uint32Array; // packed 0xRRGGBB
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
}

function makeColorBox(samples: Uint32Array): ColorBox {
  let rMin = 255;
  let rMax = 0;
  let gMin = 255;
  let gMax = 0;
  let bMin = 255;
  let bMax = 0;
  for (let i = 0; i < samples.length; i++) {
    const c = samples[i];
    const r = (c >>> 16) & 0xff;
    const g = (c >>> 8) & 0xff;
    const b = c & 0xff;
    if (r < rMin) rMin = r;
    if (r > rMax) rMax = r;
    if (g < gMin) gMin = g;
    if (g > gMax) gMax = g;
    if (b < bMin) bMin = b;
    if (b > bMax) bMax = b;
  }
  return { samples, rMin, rMax, gMin, gMax, bMin, bMax };
}

export function buildMedianCutPaletteFromRgba(
  frames: readonly CoreGifFrame[],
  maxColors: number,
  reserveTransparent: boolean
): { palette: Uint8Array; usedColors: number; hexSwatches: string[] } {
  const usableCap = reserveTransparent ? 255 : 256;
  const target = Math.max(2, Math.min(usableCap, Math.floor(maxColors)));
  const totalPixels = frames.reduce((acc, f) => acc + f.width * f.height, 0);
  const stride = Math.max(1, Math.floor(totalPixels / 28000));

  const packedList: number[] = [];
  for (let fi = 0; fi < frames.length; fi++) {
    const rgba = frames[fi].rgba;
    const count = Math.floor(rgba.length / 4);
    for (let p = 0; p < count; p += stride) {
      const idx = p * 4;
      if (rgba[idx + 3] < 128) continue;
      packedList.push((rgba[idx] << 16) | (rgba[idx + 1] << 8) | rgba[idx + 2]);
    }
  }

  const palette = new Uint8Array(256 * 3);
  if (packedList.length === 0) {
    palette[0] = 255;
    palette[1] = 255;
    palette[2] = 255;
    return { palette, usedColors: 1, hexSwatches: ['#FFFFFF'] };
  }

  const boxes: ColorBox[] = [makeColorBox(new Uint32Array(packedList))];
  while (boxes.length < target) {
    let bestIdx = -1;
    let bestRange = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.samples.length < 2) continue;
      const range = Math.max(b.rMax - b.rMin, b.gMax - b.gMin, b.bMax - b.bMin);
      if (range > bestRange) {
        bestRange = range;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const chosen = boxes.splice(bestIdx, 1)[0];
    const rr = chosen.rMax - chosen.rMin;
    const gr = chosen.gMax - chosen.gMin;
    const br = chosen.bMax - chosen.bMin;

    const arr = Array.from(chosen.samples);
    if (rr >= gr && rr >= br) {
      arr.sort((a, b) => ((a >>> 16) & 0xff) - ((b >>> 16) & 0xff));
    } else if (gr >= rr && gr >= br) {
      arr.sort((a, b) => ((a >>> 8) & 0xff) - ((b >>> 8) & 0xff));
    } else {
      arr.sort((a, b) => (a & 0xff) - (b & 0xff));
    }

    const mid = Math.floor(arr.length / 2);
    boxes.push(makeColorBox(new Uint32Array(arr.slice(0, mid))));
    boxes.push(makeColorBox(new Uint32Array(arr.slice(mid))));
  }

  const hexSwatches: string[] = [];
  const usedColors = Math.min(usableCap, boxes.length);
  for (let i = 0; i < usedColors; i++) {
    const s = boxes[i].samples;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      rSum += (c >>> 16) & 0xff;
      gSum += (c >>> 8) & 0xff;
      bSum += c & 0xff;
    }
    const len = Math.max(1, s.length);
    const r = Math.round(rSum / len);
    const g = Math.round(gSum / len);
    const b = Math.round(bSum / len);
    palette[i * 3] = r;
    palette[i * 3 + 1] = g;
    palette[i * 3 + 2] = b;
    hexSwatches.push(
      `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase()
    );
  }

  return { palette, usedColors, hexSwatches };
}

function quantizeFrameIndices(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  palette: Uint8Array,
  usedColors: number,
  transparentIndex: number,
  dither: boolean,
  ditherStrength: number,
  prevRgba: Uint8ClampedArray | null,
  useDiffTransparency: boolean
): {
  indices: Uint8Array;
  left: number;
  top: number;
  subW: number;
  subH: number;
  maxQuantError: number;
  hasAnyTransparent: boolean;
} {
  const pixelCount = width * height;
  const fullIndices = new Uint8Array(pixelCount);

  // Fast 15-bit RGB nearest-color lookup cache
  const cache = new Int16Array(32768);
  cache.fill(-1);

  const findNearest = (r: number, g: number, b: number): number => {
    const cr = r < 0 ? 0 : r > 255 ? 255 : r | 0;
    const cg = g < 0 ? 0 : g > 255 ? 255 : g | 0;
    const cb = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    const key = ((cr >> 3) << 10) | ((cg >> 3) << 5) | (cb >> 3);
    const hit = cache[key];
    if (hit !== -1) return hit;

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let c = 0; c < usedColors; c++) {
      const pr = palette[c * 3];
      const pg = palette[c * 3 + 1];
      const pb = palette[c * 3 + 2];
      const dr = cr - pr;
      const dg = cg - pg;
      const db = cb - pb;
      // Perceptually weighted Euclidean distance
      const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = c;
        if (dist === 0) break;
      }
    }
    cache[key] = bestIdx;
    return bestIdx;
  };

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let hasAnyTransparent = false;
  let totalSqErr = 0;
  let errSamples = 0;

  // Working float RGB buffer if dithering enabled
  const work = dither && ditherStrength > 0.01 ? new Float32Array(pixelCount * 3) : null;
  if (work) {
    for (let p = 0; p < pixelCount; p++) {
      work[p * 3] = rgba[p * 4];
      work[p * 3 + 1] = rgba[p * 4 + 1];
      work[p * 3 + 2] = rgba[p * 4 + 2];
    }
  }

  const strength = Math.max(0, Math.min(1, ditherStrength));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const i = p * 4;
      const alpha = rgba[i + 3];

      if (transparentIndex >= 0 && alpha < 128) {
        fullIndices[p] = transparentIndex;
        hasAnyTransparent = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        continue;
      }

      if (useDiffTransparency && transparentIndex >= 0 && prevRgba) {
        const drPrev = Math.abs(rgba[i] - prevRgba[i]);
        const dgPrev = Math.abs(rgba[i + 1] - prevRgba[i + 1]);
        const dbPrev = Math.abs(rgba[i + 2] - prevRgba[i + 2]);
        const daPrev = Math.abs(alpha - prevRgba[i + 3]);
        if (drPrev <= 2 && dgPrev <= 2 && dbPrev <= 2 && daPrev <= 4) {
          fullIndices[p] = transparentIndex;
          hasAnyTransparent = true;
          continue;
        }
      }

      const r = work ? work[p * 3] : rgba[i];
      const g = work ? work[p * 3 + 1] : rgba[i + 1];
      const b = work ? work[p * 3 + 2] : rgba[i + 2];

      const palIdx = findNearest(r, g, b);
      fullIndices[p] = palIdx;

      const pr = palette[palIdx * 3];
      const pg = palette[palIdx * 3 + 1];
      const pb = palette[palIdx * 3 + 2];
      const errR = r - pr;
      const errG = g - pg;
      const errB = b - pb;

      if ((p & 7) === 0) {
        totalSqErr += errR * errR + errG * errG + errB * errB;
        errSamples++;
      }

      if (work) {
        const spread = (np: number, weight: number) => {
          work[np * 3] += errR * weight * strength;
          work[np * 3 + 1] += errG * weight * strength;
          work[np * 3 + 2] += errB * weight * strength;
        };
        if (x + 1 < width) spread(p + 1, 7 / 16);
        if (y + 1 < height) {
          if (x > 0) spread(p + width - 1, 3 / 16);
          spread(p + width, 5 / 16);
          if (x + 1 < width) spread(p + width + 1, 1 / 16);
        }
      }

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  // If entire frame was identical to previous, keep a tiny 1x1 pixel sub-frame
  if (maxX < minX || maxY < minY) {
    return {
      indices: new Uint8Array([fullIndices[0]]),
      left: 0,
      top: 0,
      subW: 1,
      subH: 1,
      maxQuantError: 0,
      hasAnyTransparent: true,
    };
  }

  const subW = maxX - minX + 1;
  const subH = maxY - minY + 1;
  if (minX === 0 && minY === 0 && subW === width && subH === height) {
    return {
      indices: fullIndices,
      left: 0,
      top: 0,
      subW: width,
      subH: height,
      maxQuantError: errSamples > 0 ? Math.sqrt(totalSqErr / (errSamples * 3)) : 0,
      hasAnyTransparent,
    };
  }

  const cropped = new Uint8Array(subW * subH);
  for (let row = 0; row < subH; row++) {
    const srcStart = (minY + row) * width + minX;
    cropped.set(fullIndices.subarray(srcStart, srcStart + subW), row * subW);
  }

  return {
    indices: cropped,
    left: minX,
    top: minY,
    subW,
    subH,
    maxQuantError: errSamples > 0 ? Math.sqrt(totalSqErr / (errSamples * 3)) : 0,
    hasAnyTransparent,
  };
}

function lzwCompressIndices(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const outBytes: number[] = [];

  let curByte = 0;
  let curBits = 0;
  const writeBits = (code: number, bitLen: number) => {
    curByte |= code << curBits;
    curBits += bitLen;
    while (curBits >= 8) {
      outBytes.push(curByte & 0xff);
      curByte >>>= 8;
      curBits -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let table = new Map<number, number>();
  const reset = () => {
    table = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  writeBits(clearCode, codeSize);
  let prefix = indices.length > 0 ? indices[0] : 0;

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = table.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        table.set(key, nextCode);
        nextCode++;
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeBits(clearCode, codeSize);
        reset();
      }
      prefix = k;
    }
  }

  writeBits(prefix, codeSize);
  writeBits(eoiCode, codeSize);
  if (curBits > 0) {
    outBytes.push(curByte & 0xff);
  }

  // Pack GIF sub-blocks (max 255 bytes each)
  const blocks: number[] = [minCodeSize];
  for (let i = 0; i < outBytes.length; i += 255) {
    const chunk = outBytes.slice(i, i + 255);
    blocks.push(chunk.length, ...chunk);
  }
  blocks.push(0x00);
  return new Uint8Array(blocks);
}

export function encodeGif89aWithFeatures(
  frames: readonly CoreGifFrame[],
  options: CoreGifEncodeOptions
): CoreGifEncodeResult {
  if (frames.length === 0) {
    throw new Error('No frames provided for GIF encoding.');
  }

  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(options.height));
  const transparentIndex = options.transparentBg || options.frameDiffTransparency ? 255 : -1;

  const globalPal = buildMedianCutPaletteFromRgba(
    frames,
    options.maxColors,
    transparentIndex === 255
  );

  const chunks: number[] = [];
  const pushAscii = (s: string) => {
    for (let i = 0; i < s.length; i++) chunks.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    chunks.push(v & 0xff, (v >>> 8) & 0xff);
  };

  // Header + Logical Screen Descriptor
  pushAscii('GIF89a');
  pushU16(width);
  pushU16(height);
  chunks.push(0xf7, 0x00, 0x00); // GCT present (256 colors), 8-bit color resolution
  for (let i = 0; i < 256 * 3; i++) {
    chunks.push(globalPal.palette[i]);
  }

  // NETSCAPE2.0 loop extension
  chunks.push(0x21, 0xff, 0x0b);
  pushAscii('NETSCAPE2.0');
  chunks.push(0x03, 0x01);
  pushU16(Math.max(0, Math.min(65535, options.loopCount)));
  chunks.push(0x00);

  let prevRgba: Uint8ClampedArray | null = null;
  let maxErrObserved = 0;

  for (let idx = 0; idx < frames.length; idx++) {
    if (options.shouldAbort?.()) {
      throw new Error('Aborted');
    }

    const frame = frames[idx];
    const delayCs = Math.max(2, Math.min(6000, Math.round(frame.delayMs / 10)));

    let framePalette = globalPal.palette;
    let frameUsedColors = globalPal.usedColors;
    let useLocalPalette = false;

    if (options.localPalettes && frames.length > 1) {
      const local = buildMedianCutPaletteFromRgba([frame], options.maxColors, transparentIndex === 255);
      framePalette = local.palette;
      frameUsedColors = local.usedColors;
      useLocalPalette = true;
    }

    const canDiff =
      options.frameDiffTransparency &&
      !options.transparentBg &&
      idx > 0 &&
      prevRgba !== null &&
      !useLocalPalette;

    const quantized = quantizeFrameIndices(
      frame.rgba,
      width,
      height,
      framePalette,
      frameUsedColors,
      transparentIndex,
      options.dither,
      options.ditherStrength,
      prevRgba,
      canDiff
    );

    if (quantized.maxQuantError > maxErrObserved) {
      maxErrObserved = quantized.maxQuantError;
    }

    // Graphics Control Extension
    // Disposal: 2 (restore background) if transparentBg, 1 (do not dispose / leave in place) otherwise
    const disposalBits = options.transparentBg ? 0x08 : 0x04;
    const gcePacked = disposalBits | (transparentIndex >= 0 && quantized.hasAnyTransparent ? 0x01 : 0x00);
    chunks.push(0x21, 0xf9, 0x04, gcePacked);
    pushU16(delayCs);
    chunks.push(transparentIndex >= 0 ? transparentIndex : 0x00, 0x00);

    // Image Descriptor
    chunks.push(0x2c);
    pushU16(quantized.left);
    pushU16(quantized.top);
    pushU16(quantized.subW);
    pushU16(quantized.subH);
    chunks.push(useLocalPalette ? 0x87 : 0x00);

    if (useLocalPalette) {
      for (let i = 0; i < 256 * 3; i++) {
        chunks.push(framePalette[i]);
      }
    }

    const lzw = lzwCompressIndices(quantized.indices, 8);
    for (let i = 0; i < lzw.length; i++) {
      chunks.push(lzw[i]);
    }

    prevRgba = frame.rgba;
    options.onProgress?.((idx + 1) / frames.length);
  }

  chunks.push(0x3b);
  return {
    bytes: new Uint8Array(chunks),
    paletteHex: globalPal.hexSwatches.slice(0, 64),
    bandingWarning: maxErrObserved > 15 || options.maxColors <= 32,
  };
}

/**
 * Generates a split comparison bitmap (Dither OFF on left vs Dither ON on right) for Palette Inspector.
 */
export function renderDitherComparisonRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxColors: number,
  ditherStrength: number
): Uint8ClampedArray {
  const { palette, usedColors } = buildMedianCutPaletteFromRgba(
    [{ rgba, width, height, delayMs: 100 }],
    maxColors,
    false
  );
  const noDither = quantizeFrameIndices(rgba, width, height, palette, usedColors, -1, false, 0, null, false);
  const withDither = quantizeFrameIndices(rgba, width, height, palette, usedColors, -1, true, ditherStrength, null, false);

  const out = new Uint8ClampedArray(width * height * 4);
  const splitX = Math.floor(width / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const idx = x < splitX ? noDither.indices[p] : withDither.indices[p];
      out[p * 4] = palette[idx * 3];
      out[p * 4 + 1] = palette[idx * 3 + 1];
      out[p * 4 + 2] = palette[idx * 3 + 2];
      out[p * 4 + 3] = rgba[p * 4 + 3];
    }
  }
  return out;
}

// ==========================================
// 64px Seamless Loop Finder & Sequence Helpers
// ==========================================
export function downsampleRgbaTo64(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): Uint8Array {
  const tw = 64;
  const th = 64;
  const out = new Uint8Array(tw * th * 3);
  for (let y = 0; y < th; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / th) * srcH));
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / tw) * srcW));
      const si = (sy * srcW + sx) * 4;
      const di = (y * tw + x) * 3;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
    }
  }
  return out;
}

export function findBestSeamlessLoop(
  thumbs64: readonly Uint8Array[],
  minSpanRatio = 0.35
): LoopSuggestion | null {
  const n = thumbs64.length;
  if (n < 4) return null;

  const minGap = Math.max(2, Math.floor(n * minSpanRatio));
  let bestStart = 0;
  let bestEnd = n - 1;
  let bestDiff = Infinity;

  for (let i = 0; i < n - minGap; i++) {
    const a = thumbs64[i];
    for (let j = i + minGap; j < n; j++) {
      const b = thumbs64[j];
      let sum = 0;
      const step = 12; // sample pixels quickly
      for (let k = 0; k < a.length; k += step) {
        sum += Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]);
      }
      const norm = sum / (a.length / step);
      if (norm < bestDiff) {
        bestDiff = norm;
        bestStart = i;
        bestEnd = j;
      }
    }
  }

  const maxPossibleDiff = 255 * 3;
  const similarityScore = Math.max(0, Math.min(100, Math.round((1 - bestDiff / maxPossibleDiff) * 100)));
  return { startIdx: bestStart, endIdx: bestEnd, similarityScore };
}

export function computeSpeedRampDelay(
  frameIdx: number,
  totalFrames: number,
  baseDelayMs: number,
  mode: SpeedRampMode
): number {
  if (mode === 'normal' || totalFrames <= 2) return baseDelayMs;
  const t = frameIdx / Math.max(1, totalFrames - 1);
  // bell curve centered at t=0.5 (0 at ends, 1 at center)
  const centerWeight = Math.sin(t * Math.PI);
  if (mode === 'slow-middle') {
    return Math.round(baseDelayMs * (0.7 + centerWeight * 1.15));
  }
  if (mode === 'fast-middle') {
    return Math.round(baseDelayMs * (1.35 - centerWeight * 0.75));
  }
  // ease-in-out (slower ends, faster middle)
  return Math.round(baseDelayMs * (1.4 - centerWeight * 0.7));
}

export function blendRgbaFrames(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  t: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(a.length);
  const inv = 1 - t;
  for (let i = 0; i < a.length; i++) {
    out[i] = Math.round(a[i] * inv + b[i] * t);
  }
  return out;
}

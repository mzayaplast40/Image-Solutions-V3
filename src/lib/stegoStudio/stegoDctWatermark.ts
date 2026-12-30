import { computeCrc16, createStegoPrng } from './stegoCrypto.ts';
import type { DctWatermarkResult } from './stegoTypes.ts';

const CANON_SIZE = 512; // 64 x 64 = 4,096 blocks of 8x8
const BLOCK_COUNT = (CANON_SIZE / 8) * (CANON_SIZE / 8); // 4096
const MAX_OWNER_BYTES = 16;
const PAYLOAD_BYTES = 2 + MAX_OWNER_BYTES + 2; // Sync (2) + OwnerId (16) + CRC16 (2) = 20 bytes
const PAYLOAD_BITS = PAYLOAD_BYTES * 8; // 160 bits (~25.6x repetition across 4096 blocks)

const SYNC_B0 = 0xa5;
const SYNC_B1 = 0x5a;

// Precomputed 8x8 Orthonormal 1D DCT-II cosine matrix
const COS8: Float64Array[] = Array.from({ length: 8 }, (_, k) => {
  const row = new Float64Array(8);
  const scale = k === 0 ? Math.sqrt(1 / 8) : Math.sqrt(2 / 8);
  for (let n = 0; n < 8; n++) {
    row[n] = scale * Math.cos(((2 * n + 1) * k * Math.PI) / 16);
  }
  return row;
});

function dct8x8(block: Float64Array, out: Float64Array): void {
  const tmp = new Float64Array(64);
  for (let y = 0; y < 8; y++) {
    for (let u = 0; u < 8; u++) {
      let s = 0;
      const cu = COS8[u];
      const base = y * 8;
      for (let x = 0; x < 8; x++) s += block[base + x] * cu[x];
      tmp[base + u] = s;
    }
  }
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      let s = 0;
      const cv = COS8[v];
      for (let y = 0; y < 8; y++) s += tmp[y * 8 + u] * cv[y];
      out[v * 8 + u] = s;
    }
  }
}

function idct8x8(coeffs: Float64Array, out: Float64Array): void {
  const tmp = new Float64Array(64);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let s = 0;
      for (let u = 0; u < 8; u++) {
        s += coeffs[y * 8 + u] * COS8[u][x];
      }
      tmp[y * 8 + x] = s;
    }
  }
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      let s = 0;
      for (let v = 0; v < 8; v++) {
        s += tmp[v * 8 + x] * COS8[v][y];
      }
      out[y * 8 + x] = s;
    }
  }
}

function getFixedBlockPermutation(): Uint16Array {
  const perm = new Uint16Array(BLOCK_COUNT);
  for (let i = 0; i < BLOCK_COUNT; i++) perm[i] = i;
  const rng = createStegoPrng('DCT_SPREAD_CANON_V1_2026');
  for (let i = BLOCK_COUNT - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = perm[i];
    perm[i] = perm[j];
    perm[j] = t;
  }
  return perm;
}
const BLOCK_PERM = getFixedBlockPermutation();

function encodeOwnerPayloadBits(ownerId: string): Uint8Array {
  const bytes = new Uint8Array(PAYLOAD_BYTES);
  bytes[0] = SYNC_B0;
  bytes[1] = SYNC_B1;
  const encoded = new TextEncoder().encode(ownerId.trim().slice(0, MAX_OWNER_BYTES));
  for (let i = 0; i < MAX_OWNER_BYTES; i++) {
    bytes[2 + i] = i < encoded.length ? encoded[i] : 0;
  }
  const crc = computeCrc16(bytes.subarray(0, 2 + MAX_OWNER_BYTES));
  bytes[PAYLOAD_BYTES - 2] = (crc >>> 8) & 0xff;
  bytes[PAYLOAD_BYTES - 1] = crc & 0xff;

  const bits = new Uint8Array(PAYLOAD_BITS);
  for (let b = 0; b < PAYLOAD_BITS; b++) {
    bits[b] = (bytes[b >>> 3] >>> (7 - (b & 7))) & 1;
  }
  return bits;
}

function extractBilinearLuminance512(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Float64Array {
  const yPlane = new Float64Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    yPlane[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }

  const out = new Float64Array(CANON_SIZE * CANON_SIZE);
  for (let cy = 0; cy < CANON_SIZE; cy++) {
    const sy = ((cy + 0.5) * height) / CANON_SIZE - 0.5;
    const y0 = Math.max(0, Math.min(height - 1, Math.floor(sy)));
    const y1 = Math.max(0, Math.min(height - 1, y0 + 1));
    const fy = Math.max(0, sy - y0);
    for (let cx = 0; cx < CANON_SIZE; cx++) {
      const sx = ((cx + 0.5) * width) / CANON_SIZE - 0.5;
      const x0 = Math.max(0, Math.min(width - 1, Math.floor(sx)));
      const x1 = Math.max(0, Math.min(width - 1, x0 + 1));
      const fx = Math.max(0, sx - x0);
      const v00 = yPlane[y0 * width + x0];
      const v10 = yPlane[y0 * width + x1];
      const v01 = yPlane[y1 * width + x0];
      const v11 = yPlane[y1 * width + x1];
      const top = v00 + (v10 - v00) * fx;
      const bot = v01 + (v11 - v01) * fx;
      out[cy * CANON_SIZE + cx] = top + (bot - top) * fy;
    }
  }
  return out;
}

/**
 * Embeds a robust frequency-domain DCT mid-band spread-spectrum ownership ID
 * resilient to mild JPEG recompression and moderate resizing while keeping native dimensions.
 */
export function embedDctWatermark(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  ownerId: string,
  strength = 28
): {
  watermarkedRgba: Uint8ClampedArray<ArrayBuffer>;
  psnrDb: number;
} {
  const canonOrig = extractBilinearLuminance512(rgba, width, height);
  const canonWm = new Float64Array(canonOrig);
  const bits = encodeOwnerPayloadBits(ownerId);

  const blockIn = new Float64Array(64);
  const coeffs = new Float64Array(64);
  const blockOut = new Float64Array(64);

  // Mid-band DCT indices: (2,3)=26, (3,2)=19, (1,4)=33, (4,1)=12
  const idxA = 2 * 8 + 3;
  const idxB = 3 * 8 + 2;
  const idxC = 1 * 8 + 4;
  const idxD = 4 * 8 + 1;
  const step = Math.max(6, Math.min(48, strength)) * 0.22;

  for (let slot = 0; slot < BLOCK_COUNT; slot++) {
    const blkIdx = BLOCK_PERM[slot];
    const bx = (blkIdx % 64) * 8;
    const by = Math.floor(blkIdx / 64) * 8;

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        blockIn[y * 8 + x] = canonOrig[(by + y) * CANON_SIZE + (bx + x)];
      }
    }

    dct8x8(blockIn, coeffs);
    const bit = bits[slot % PAYLOAD_BITS];
    const diff = coeffs[idxA] - coeffs[idxB] + (coeffs[idxC] - coeffs[idxD]);
    const targetGap = step * 2.4;

    // Gentle mid-band spread-spectrum push (spread over ~25 blocks/bit yields high SNR + >=38dB PSNR)
    let push = 0;
    if (bit === 1) {
      push = diff < targetGap ? Math.min(step * 1.4, (targetGap - diff) * 0.25 + step * 0.25) : step * 0.14;
    } else {
      push = diff > -targetGap ? Math.max(-step * 1.4, (-targetGap - diff) * 0.25 - step * 0.25) : -step * 0.14;
    }

    coeffs[idxA] += push;
    coeffs[idxB] -= push;
    coeffs[idxC] += push;
    coeffs[idxD] -= push;

    idct8x8(coeffs, blockOut);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        canonWm[(by + y) * CANON_SIZE + (bx + x)] = blockOut[y * 8 + x];
      }
    }
  }

  // Project smooth luminance delta back onto original high-res pixels cleanly
  const out = new Uint8ClampedArray(new ArrayBuffer(rgba.length));
  let sumSq = 0;
  for (let y = 0; y < height; y++) {
    const cy = ((y + 0.5) * CANON_SIZE) / height - 0.5;
    const y0 = Math.max(0, Math.min(CANON_SIZE - 1, Math.floor(cy)));
    const y1 = Math.max(0, Math.min(CANON_SIZE - 1, y0 + 1));
    const fy = Math.max(0, cy - y0);

    for (let x = 0; x < width; x++) {
      const cx = ((x + 0.5) * CANON_SIZE) / width - 0.5;
      const x0 = Math.max(0, Math.min(CANON_SIZE - 1, Math.floor(cx)));
      const x1 = Math.max(0, Math.min(CANON_SIZE - 1, x0 + 1));
      const fx = Math.max(0, cx - x0);

      const d00 = canonWm[y0 * CANON_SIZE + x0] - canonOrig[y0 * CANON_SIZE + x0];
      const d10 = canonWm[y0 * CANON_SIZE + x1] - canonOrig[y0 * CANON_SIZE + x1];
      const d01 = canonWm[y1 * CANON_SIZE + x0] - canonOrig[y1 * CANON_SIZE + x0];
      const d11 = canonWm[y1 * CANON_SIZE + x1] - canonOrig[y1 * CANON_SIZE + x1];
      const dY =
        d00 + (d10 - d00) * fx + (d01 + (d11 - d01) * fx - (d00 + (d10 - d00) * fx)) * fy;

      const idx = (y * width + x) * 4;
      const r = Math.max(0, Math.min(255, Math.round(rgba[idx] + dY)));
      const g = Math.max(0, Math.min(255, Math.round(rgba[idx + 1] + dY)));
      const b = Math.max(0, Math.min(255, Math.round(rgba[idx + 2] + dY)));

      out[idx] = r;
      out[idx + 1] = g;
      out[idx + 2] = b;
      out[idx + 3] = rgba[idx + 3];

      const dr = r - rgba[idx];
      const dg = g - rgba[idx + 1];
      const db = b - rgba[idx + 2];
      sumSq += dr * dr + dg * dg + db * db;
    }
  }

  const mse = sumSq / Math.max(1, width * height * 3);
  const psnrDb = mse <= 1e-9 ? 99.9 : Number((10 * Math.log10((255 * 255) / mse)).toFixed(2));
  return { watermarkedRgba: out, psnrDb };
}

/**
 * Extracts and verifies the spread-spectrum DCT ownership watermark + match confidence score.
 */
export function verifyDctWatermark(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  expectedOwnerId = ''
): DctWatermarkResult {
  const canon = extractBilinearLuminance512(rgba, width, height);
  const blockIn = new Float64Array(64);
  const coeffs = new Float64Array(64);

  const idxA = 2 * 8 + 3;
  const idxB = 3 * 8 + 2;
  const idxC = 1 * 8 + 4;
  const idxD = 4 * 8 + 1;

  const votes = new Float64Array(PAYLOAD_BITS);
  const counts = new Uint16Array(PAYLOAD_BITS);

  for (let slot = 0; slot < BLOCK_COUNT; slot++) {
    const blkIdx = BLOCK_PERM[slot];
    const bx = (blkIdx % 64) * 8;
    const by = Math.floor(blkIdx / 64) * 8;

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        blockIn[y * 8 + x] = canon[(by + y) * CANON_SIZE + (bx + x)];
      }
    }
    dct8x8(blockIn, coeffs);
    const diff = coeffs[idxA] - coeffs[idxB] + (coeffs[idxC] - coeffs[idxD]);
    const bIdx = slot % PAYLOAD_BITS;
    votes[bIdx] += diff;
    counts[bIdx]++;
  }

  const decodedBytes = new Uint8Array(PAYLOAD_BYTES);
  let meanAbsMargin = 0;
  for (let b = 0; b < PAYLOAD_BITS; b++) {
    const bit = votes[b] >= 0 ? 1 : 0;
    meanAbsMargin += Math.abs(votes[b]) / Math.max(1, counts[b]);
    if (bit === 1) {
      decodedBytes[b >>> 3] |= 1 << (7 - (b & 7));
    }
  }
  meanAbsMargin /= PAYLOAD_BITS;

  const syncMatchBits = (() => {
    let matches = 0;
    const d0 = decodedBytes[0] ^ SYNC_B0;
    const d1 = decodedBytes[1] ^ SYNC_B1;
    for (let i = 0; i < 8; i++) {
      if (((d0 >>> i) & 1) === 0) matches++;
      if (((d1 >>> i) & 1) === 0) matches++;
    }
    return matches;
  })();

  const syncRatio = syncMatchBits / 16;
  const expectedCrc = computeCrc16(decodedBytes.subarray(0, 2 + MAX_OWNER_BYTES));
  const actualCrc = ((decodedBytes[PAYLOAD_BYTES - 2] << 8) | decodedBytes[PAYLOAD_BYTES - 1]) & 0xffff;
  const crcOk = expectedCrc === actualCrc && syncMatchBits >= 14;

  // Clean decoded Owner ID string
  let zeroPos = MAX_OWNER_BYTES;
  for (let i = 0; i < MAX_OWNER_BYTES; i++) {
    if (decodedBytes[2 + i] === 0) {
      zeroPos = i;
      break;
    }
  }
  const rawSlice = decodedBytes.subarray(2, 2 + zeroPos);
  const extractedOwnerId = crcOk ? new TextDecoder().decode(rawSlice).trim() : '';

  const expectedTrimmed = expectedOwnerId.trim();
  let bitAgreementPct = Math.round(syncRatio * 100);
  if (expectedTrimmed) {
    const targetBits = encodeOwnerPayloadBits(expectedTrimmed);
    let agreed = 0;
    for (let b = 0; b < PAYLOAD_BITS; b++) {
      const gotBit = votes[b] >= 0 ? 1 : 0;
      if (gotBit === targetBits[b]) agreed++;
    }
    bitAgreementPct = Math.round((agreed / PAYLOAD_BITS) * 100);
  }

  const marginBonus = Math.min(20, Math.round(meanAbsMargin * 0.8));
  const confidencePct = crcOk
    ? Math.min(100, Math.max(78, bitAgreementPct + (expectedTrimmed ? 0 : marginBonus)))
    : Math.max(0, Math.min(62, Math.round(syncRatio * 45 + (bitAgreementPct - 50) * 0.8)));

  const detected = crcOk || (Boolean(expectedTrimmed) && bitAgreementPct >= 82);
  const expectedMatch = expectedTrimmed
    ? detected && extractedOwnerId.toLowerCase() === expectedTrimmed.toLowerCase()
    : null;

  return {
    detected,
    confidencePct,
    extractedOwnerId: detected ? extractedOwnerId || expectedTrimmed : '',
    expectedMatch,
    bitAgreementPct,
  };
}
